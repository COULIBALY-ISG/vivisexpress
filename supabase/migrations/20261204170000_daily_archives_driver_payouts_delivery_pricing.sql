BEGIN;

ALTER TABLE public.orders
  ADD COLUMN IF NOT EXISTS archived_at timestamptz;
CREATE INDEX IF NOT EXISTS orders_archived_at_idx
  ON public.orders (archived_at DESC) WHERE archived_at IS NOT NULL;

ALTER TABLE public.access_codes
  ADD COLUMN IF NOT EXISTS driver_affiliation text NOT NULL DEFAULT 'independant',
  ADD COLUMN IF NOT EXISTS driver_payment_method text NOT NULL DEFAULT 'wave',
  ADD COLUMN IF NOT EXISTS driver_payment_frequency text NOT NULL DEFAULT 'semaine',
  ADD COLUMN IF NOT EXISTS driver_payment_other_label text;

UPDATE public.access_codes
SET driver_vehicle_type = CASE lower(trim(driver_vehicle_type))
  WHEN 'moto' THEN 'moto'
  WHEN 'motorcycle' THEN 'moto'
  WHEN 'tricycle' THEN 'tricycle'
  WHEN 'auto' THEN 'auto'
  WHEN 'voiture' THEN 'auto'
  ELSE NULL
END
WHERE driver_vehicle_type IS NOT NULL;

ALTER TABLE public.access_codes
  DROP CONSTRAINT IF EXISTS access_codes_driver_affiliation_check,
  ADD CONSTRAINT access_codes_driver_affiliation_check
    CHECK (driver_affiliation IN ('independant', 'vivis')),
  DROP CONSTRAINT IF EXISTS access_codes_driver_payment_method_check,
  ADD CONSTRAINT access_codes_driver_payment_method_check
    CHECK (driver_payment_method IN ('wave', 'especes')),
  DROP CONSTRAINT IF EXISTS access_codes_driver_payment_frequency_check,
  ADD CONSTRAINT access_codes_driver_payment_frequency_check
    CHECK (driver_payment_frequency IN ('jour', 'semaine', 'mois', 'autre')),
  DROP CONSTRAINT IF EXISTS access_codes_driver_vehicle_type_check,
  ADD CONSTRAINT access_codes_driver_vehicle_type_check
    CHECK (driver_vehicle_type IS NULL OR driver_vehicle_type IN ('moto', 'tricycle', 'auto'));

CREATE TABLE IF NOT EXISTS public.delivery_zone_rates (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  quartier text NOT NULL UNIQUE CHECK (length(trim(quartier)) BETWEEN 1 AND 100),
  zone text NOT NULL CHECK (length(trim(zone)) BETWEEN 1 AND 100),
  base_fee integer NOT NULL DEFAULT 0 CHECK (base_fee >= 0),
  included_distance_km numeric(7,2) NOT NULL DEFAULT 0 CHECK (included_distance_km >= 0),
  per_km_fee integer NOT NULL DEFAULT 0 CHECK (per_km_fee >= 0),
  night_surcharge integer NOT NULL DEFAULT 0 CHECK (night_surcharge >= 0),
  accessibility_surcharge integer NOT NULL DEFAULT 0 CHECK (accessibility_surcharge >= 0),
  active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.delivery_zone_rates ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.delivery_zone_rates FROM PUBLIC, anon, authenticated;
GRANT ALL ON TABLE public.delivery_zone_rates TO service_role;
DROP POLICY IF EXISTS "Service manages delivery zone rates" ON public.delivery_zone_rates;
CREATE POLICY "Service manages delivery zone rates" ON public.delivery_zone_rates
  FOR ALL TO service_role USING (true) WITH CHECK (true);

CREATE TABLE IF NOT EXISTS public.driver_payouts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  driver_code text NOT NULL REFERENCES public.access_codes(code) ON DELETE RESTRICT,
  amount bigint NOT NULL CHECK (amount > 0),
  payment_method text NOT NULL CHECK (payment_method IN ('wave', 'especes')),
  frequency text NOT NULL CHECK (frequency IN ('jour', 'semaine', 'mois', 'autre')),
  period_label text,
  period_start date NOT NULL,
  period_end date NOT NULL,
  reference text,
  note text,
  wallet_adjustment_id uuid NOT NULL UNIQUE REFERENCES public.wallet_adjustments(id) ON DELETE RESTRICT,
  paid_at timestamptz NOT NULL DEFAULT now(),
  paid_by text NOT NULL DEFAULT 'ADMIN',
  CHECK (period_end >= period_start),
  CHECK (frequency <> 'autre' OR length(trim(COALESCE(period_label, ''))) BETWEEN 1 AND 80)
);
CREATE INDEX IF NOT EXISTS driver_payouts_driver_paid_idx
  ON public.driver_payouts (driver_code, paid_at DESC);
ALTER TABLE public.driver_payouts ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.driver_payouts FROM PUBLIC, anon, authenticated;
GRANT ALL ON TABLE public.driver_payouts TO service_role;
DROP POLICY IF EXISTS "Service manages driver payouts" ON public.driver_payouts;
CREATE POLICY "Service manages driver payouts" ON public.driver_payouts
  FOR ALL TO service_role USING (true) WITH CHECK (true);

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
  IF _payment_method NOT IN ('wave', 'especes') THEN RAISE EXCEPTION 'Mode de paiement invalide'; END IF;
  IF _frequency NOT IN ('jour', 'semaine', 'mois', 'autre') THEN RAISE EXCEPTION 'Période de paiement invalide'; END IF;
  IF _period_start IS NULL OR _period_end IS NULL OR _period_end < _period_start THEN RAISE EXCEPTION 'Période de paiement invalide'; END IF;
  IF _frequency = 'autre' AND length(trim(COALESCE(_period_label, ''))) NOT BETWEEN 1 AND 80 THEN RAISE EXCEPTION 'Précisez la période personnalisée'; END IF;
  IF length(trim(COALESCE(_reference, ''))) > 120 OR length(trim(COALESCE(_note, ''))) > 200 THEN RAISE EXCEPTION 'Référence ou note trop longue'; END IF;

  SELECT name INTO selected_name
  FROM public.access_codes
  WHERE code = selected_code AND role = 'livreur';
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

CREATE OR REPLACE FUNCTION public.archive_daily_orders()
RETURNS integer
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  abidjan_midnight timestamptz;
  archived_count integer;
BEGIN
  abidjan_midnight := date_trunc('day', timezone('Africa/Abidjan', clock_timestamp())) AT TIME ZONE 'Africa/Abidjan';
  UPDATE public.orders
  SET archived_at = abidjan_midnight
  WHERE archived_at IS NULL AND created_at < abidjan_midnight;
  GET DIAGNOSTICS archived_count = ROW_COUNT;
  RETURN archived_count;
END;
$$;
REVOKE ALL ON FUNCTION public.archive_daily_orders() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.archive_daily_orders() TO service_role;

SELECT public.archive_daily_orders();
CREATE EXTENSION IF NOT EXISTS pg_cron WITH SCHEMA pg_catalog;
GRANT USAGE ON SCHEMA cron TO postgres;
GRANT ALL PRIVILEGES ON ALL TABLES IN SCHEMA cron TO postgres;
SELECT cron.unschedule(jobid) FROM cron.job WHERE jobname = 'vivis-daily-order-archive';
SELECT cron.schedule('vivis-daily-order-archive', '0 0 * * *', 'SELECT public.archive_daily_orders();');

NOTIFY pgrst, 'reload schema';
COMMIT;
