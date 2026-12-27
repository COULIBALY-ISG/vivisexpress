BEGIN;

ALTER TABLE public.access_codes
  DROP CONSTRAINT IF EXISTS access_codes_role_check,
  ADD CONSTRAINT access_codes_role_check CHECK (role IN (
    'ceo', 'distributeur', 'fournisseur', 'livreur', 'client', 'restaurant',
    'restaurateur', 'restaurateur_equipe', 'particulier'
  ));

CREATE OR REPLACE FUNCTION public.create_access_code(
  _role text,
  _name text,
  _initials text,
  _restaurant_id uuid DEFAULT NULL
)
RETURNS text
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_now timestamptz := clock_timestamp();
  v_year integer;
  v_month integer;
  v_month_code text;
  v_role_prefix text;
  v_number integer;
  v_code text;
BEGIN
  v_role_prefix := CASE _role
    WHEN 'ceo' THEN 'CE'
    WHEN 'livreur' THEN 'LV'
    WHEN 'distributeur' THEN 'DI'
    WHEN 'fournisseur' THEN 'FO'
    WHEN 'client' THEN 'CL'
    WHEN 'restaurant' THEN 'RE'
    WHEN 'restaurateur' THEN 'RS'
    WHEN 'particulier' THEN 'PA'
    ELSE NULL
  END;
  IF v_role_prefix IS NULL THEN RAISE EXCEPTION 'Unsupported access-code role'; END IF;
  IF _initials !~ '^[A-Z0-9]{2}$' THEN RAISE EXCEPTION 'Access-code initials must contain two uppercase letters or digits'; END IF;
  IF length(trim(_name)) NOT BETWEEN 2 AND 80 THEN RAISE EXCEPTION 'Access-code name must contain between 2 and 80 characters'; END IF;
  IF (_role = 'restaurateur') IS DISTINCT FROM (_restaurant_id IS NOT NULL) THEN
    RAISE EXCEPTION 'Only restaurateur access codes may be linked to a restaurant';
  END IF;

  v_year := extract(year FROM (v_now AT TIME ZONE 'UTC'))::integer;
  v_month := extract(month FROM (v_now AT TIME ZONE 'UTC'))::integer;
  v_month_code := CASE v_month
    WHEN 1 THEN 'JA' WHEN 2 THEN 'FE' WHEN 3 THEN 'MA' WHEN 4 THEN 'AV'
    WHEN 5 THEN 'MA' WHEN 6 THEN 'JU' WHEN 7 THEN 'JU' WHEN 8 THEN 'AO'
    WHEN 9 THEN 'SE' WHEN 10 THEN 'OC' WHEN 11 THEN 'NO' WHEN 12 THEN 'DE'
  END;
  LOOP
    INSERT INTO public.access_code_counters(code_year, last_number)
    VALUES (v_year, 1)
    ON CONFLICT (code_year) DO UPDATE
      SET last_number = public.access_code_counters.last_number + 1
    RETURNING last_number INTO v_number;
    v_code := format('VV-%s%s%s%s%s', v_role_prefix, _initials,
      lpad((v_year % 100)::text, 2, '0'), v_month_code, lpad(v_number::text, 2, '0'));
    INSERT INTO public.access_codes(code, role, name, restaurant_id)
    VALUES (v_code, _role, trim(_name), _restaurant_id)
    ON CONFLICT (code) DO NOTHING;
    IF FOUND THEN RETURN v_code; END IF;
  END LOOP;
END;
$$;
REVOKE ALL ON FUNCTION public.create_access_code(text, text, text, uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.create_access_code(text, text, text, uuid) TO service_role;

ALTER TABLE public.access_codes
  DROP CONSTRAINT IF EXISTS access_codes_driver_payment_method_check,
  ADD CONSTRAINT access_codes_driver_payment_method_check
    CHECK (driver_payment_method IN ('wave', 'orange_money', 'especes'));
ALTER TABLE public.access_codes
  ADD COLUMN IF NOT EXISTS driver_vehicle_color text;
ALTER TABLE public.driver_payouts
  DROP CONSTRAINT IF EXISTS driver_payouts_payment_method_check,
  ADD CONSTRAINT driver_payouts_payment_method_check
    CHECK (payment_method IN ('wave', 'orange_money', 'especes'));

CREATE OR REPLACE FUNCTION public.admin_record_driver_payout(
  _driver_code text,
  _amount bigint,
  _payment_method text,
  _frequency text,
  _period_label text,
  _period_start date,
  _period_end date,
  _reference text DEFAULT NULL,
  _note text DEFAULT NULL
)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  selected_code text := upper(trim(_driver_code));
  selected_name text;
  current_balance bigint;
  adjustment_id uuid;
  payout_id uuid;
  reason_text text;
BEGIN
  IF _amount IS NULL OR _amount <= 0 THEN RAISE EXCEPTION 'Le montant doit être positif'; END IF;
  IF _payment_method NOT IN ('wave', 'orange_money', 'especes') THEN RAISE EXCEPTION 'Mode de paiement invalide'; END IF;
  IF _frequency NOT IN ('jour', 'semaine', 'mois', 'autre') THEN RAISE EXCEPTION 'Période de paiement invalide'; END IF;
  IF _period_start IS NULL OR _period_end IS NULL OR _period_end < _period_start THEN RAISE EXCEPTION 'Période de paiement invalide'; END IF;
  IF _frequency = 'autre' AND length(trim(COALESCE(_period_label, ''))) NOT BETWEEN 1 AND 80 THEN RAISE EXCEPTION 'Précisez la période personnalisée'; END IF;
  IF length(trim(COALESCE(_reference, ''))) > 120 OR length(trim(COALESCE(_note, ''))) > 200 THEN RAISE EXCEPTION 'Référence ou note trop longue'; END IF;

  SELECT name INTO selected_name FROM public.access_codes WHERE code = selected_code AND role = 'livreur';
  IF NOT FOUND THEN RAISE EXCEPTION 'Livreur introuvable'; END IF;

  INSERT INTO public.wallet_accounts(owner_code, owner_role, owner_name)
  VALUES (selected_code, 'livreur', selected_name)
  ON CONFLICT (owner_code) DO UPDATE SET owner_name = EXCLUDED.owner_name, owner_role = EXCLUDED.owner_role;
  PERFORM 1 FROM public.wallet_accounts WHERE owner_code = selected_code FOR UPDATE;

  SELECT (
    COALESCE((SELECT SUM(delivery_driver_amount) FROM public.orders WHERE driver_code = selected_code AND status = 'payee'), 0)
    + COALESCE((SELECT SUM(amount) FROM public.wallet_adjustments WHERE owner_code = selected_code), 0)
  )::bigint INTO current_balance;
  IF _amount > current_balance THEN RAISE EXCEPTION 'Le paiement dépasse le solde disponible'; END IF;

  reason_text := 'Paiement livreur · ' || _payment_method || ' · ' || COALESCE(NULLIF(trim(_period_label), ''), _frequency);
  IF NULLIF(trim(_note), '') IS NOT NULL THEN reason_text := left(reason_text || ' · ' || trim(_note), 200); END IF;
  INSERT INTO public.wallet_adjustments(owner_code, actor_code, action, amount, reason)
  VALUES (selected_code, 'ADMIN', 'debit', -_amount, reason_text)
  RETURNING id INTO adjustment_id;
  INSERT INTO public.driver_payouts(
    driver_code, amount, payment_method, frequency, period_label, period_start,
    period_end, reference, note, wallet_adjustment_id
  ) VALUES (
    selected_code, _amount, _payment_method, _frequency, NULLIF(trim(_period_label), ''),
    _period_start, _period_end, NULLIF(trim(_reference), ''), NULLIF(trim(_note), ''), adjustment_id
  ) RETURNING id INTO payout_id;
  RETURN payout_id;
END;
$$;
REVOKE ALL ON FUNCTION public.admin_record_driver_payout(text, bigint, text, text, text, date, date, text, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.admin_record_driver_payout(text, bigint, text, text, text, date, date, text, text) TO service_role;

CREATE TABLE IF NOT EXISTS public.ceo_prospects (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  establishment_name text NOT NULL CHECK (length(trim(establishment_name)) BETWEEN 2 AND 120),
  category text NOT NULL DEFAULT '',
  specialty text NOT NULL DEFAULT '',
  quartier text NOT NULL DEFAULT '',
  postal_address text NOT NULL DEFAULT '',
  decision_maker text NOT NULL DEFAULT '',
  phone text NOT NULL DEFAULT '',
  estimated_orders_per_day integer CHECK (estimated_orders_per_day IS NULL OR estimated_orders_per_day >= 0),
  visited_by text NOT NULL DEFAULT '',
  visit_date date,
  notes text NOT NULL DEFAULT '',
  status text NOT NULL DEFAULT 'a_demarcher'
    CHECK (status IN ('a_demarcher', 'visite_demo', 'reflexion', 'valide', 'converti')),
  converted_restaurant_id uuid REFERENCES public.restaurants(id) ON DELETE SET NULL,
  created_by text NOT NULL,
  last_contact_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS ceo_prospects_status_name_idx ON public.ceo_prospects(status, establishment_name);

CREATE TABLE IF NOT EXISTS public.ceo_driver_notes (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  driver_code text NOT NULL REFERENCES public.access_codes(code) ON DELETE CASCADE,
  note text NOT NULL CHECK (length(trim(note)) BETWEEN 1 AND 1200),
  created_by text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS ceo_driver_notes_driver_idx ON public.ceo_driver_notes(driver_code, created_at DESC);

CREATE TABLE IF NOT EXISTS public.ceo_operating_expenses (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  category text NOT NULL CHECK (category IN ('carburant', 'communication', 'materiel', 'autre')),
  description text NOT NULL CHECK (length(trim(description)) BETWEEN 2 AND 180),
  amount bigint NOT NULL CHECK (amount > 0),
  incurred_on date NOT NULL,
  reference text,
  created_by text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS ceo_expenses_date_idx ON public.ceo_operating_expenses(incurred_on DESC);

CREATE TABLE IF NOT EXISTS public.ceo_contact_interactions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  contact_type text NOT NULL CHECK (contact_type IN ('commerce', 'prospect', 'livreur', 'client', 'admin')),
  contact_id text NOT NULL,
  contact_name text NOT NULL,
  template_key text NOT NULL DEFAULT 'libre',
  contacted_at timestamptz NOT NULL DEFAULT now(),
  created_by text NOT NULL
);
CREATE INDEX IF NOT EXISTS ceo_contact_interactions_latest_idx
  ON public.ceo_contact_interactions(contact_type, contact_id, contacted_at DESC);

DO $$
DECLARE table_name text;
BEGIN
  FOREACH table_name IN ARRAY ARRAY[
    'ceo_prospects', 'ceo_driver_notes', 'ceo_operating_expenses', 'ceo_contact_interactions'
  ] LOOP
    EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY', table_name);
    EXECUTE format('REVOKE ALL ON TABLE public.%I FROM PUBLIC, anon, authenticated', table_name);
    EXECUTE format('GRANT ALL ON TABLE public.%I TO service_role', table_name);
  END LOOP;
END $$;

NOTIFY pgrst, 'reload schema';
COMMIT;
