BEGIN;

ALTER TABLE public.restaurants
  ADD COLUMN IF NOT EXISTS api_integration_enabled boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS api_key_hash text,
  ADD COLUMN IF NOT EXISTS api_key_prefix text,
  ADD COLUMN IF NOT EXISTS api_dispatch_mode text NOT NULL DEFAULT 'auto',
  ADD COLUMN IF NOT EXISTS api_webhook_url text,
  DROP CONSTRAINT IF EXISTS restaurants_api_dispatch_mode_check,
  ADD CONSTRAINT restaurants_api_dispatch_mode_check
    CHECK (api_dispatch_mode IN ('auto', 'manual')),
  DROP CONSTRAINT IF EXISTS restaurants_api_webhook_url_check,
  ADD CONSTRAINT restaurants_api_webhook_url_check
    CHECK (api_webhook_url IS NULL OR (length(api_webhook_url) <= 500 AND lower(api_webhook_url) LIKE 'https://%'));

CREATE UNIQUE INDEX IF NOT EXISTS restaurants_api_key_hash_unique
  ON public.restaurants (api_key_hash)
  WHERE api_key_hash IS NOT NULL;

ALTER TABLE public.orders
  ADD COLUMN IF NOT EXISTS source_type text NOT NULL DEFAULT 'app',
  ADD COLUMN IF NOT EXISTS external_order_ref text,
  ADD COLUMN IF NOT EXISTS driver_dispatch_enabled boolean NOT NULL DEFAULT true,
  DROP CONSTRAINT IF EXISTS orders_source_type_check,
  ADD CONSTRAINT orders_source_type_check
    CHECK (source_type IN ('app', 'external_api'));

CREATE UNIQUE INDEX IF NOT EXISTS orders_external_restaurant_ref_unique
  ON public.orders (restaurant_id, external_order_ref)
  WHERE source_type = 'external_api' AND external_order_ref IS NOT NULL;

CREATE INDEX IF NOT EXISTS orders_external_source_created_idx
  ON public.orders (source_type, created_at DESC)
  WHERE source_type = 'external_api';

CREATE TABLE IF NOT EXISTS public.external_order_lines (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  order_id uuid NOT NULL REFERENCES public.orders(id) ON DELETE CASCADE,
  name text NOT NULL CHECK (length(trim(name)) BETWEEN 1 AND 160),
  quantity integer NOT NULL CHECK (quantity BETWEEN 1 AND 100),
  unit_price integer NOT NULL CHECK (unit_price >= 0),
  line_total bigint NOT NULL CHECK (line_total >= 0),
  created_at timestamptz NOT NULL DEFAULT clock_timestamp()
);

CREATE INDEX IF NOT EXISTS external_order_lines_order_idx
  ON public.external_order_lines (order_id, created_at, id);

ALTER TABLE public.external_order_lines ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.external_order_lines FROM PUBLIC, anon, authenticated;
GRANT ALL ON TABLE public.external_order_lines TO service_role;
DROP POLICY IF EXISTS "Service manages external order lines" ON public.external_order_lines;
CREATE POLICY "Service manages external order lines" ON public.external_order_lines
  FOR ALL TO service_role USING (true) WITH CHECK (true);

CREATE TABLE IF NOT EXISTS public.external_api_rate_limits (
  api_key_hash text NOT NULL,
  window_started_at timestamptz NOT NULL,
  request_count integer NOT NULL DEFAULT 0 CHECK (request_count >= 0),
  PRIMARY KEY (api_key_hash, window_started_at)
);

CREATE INDEX IF NOT EXISTS external_api_rate_limits_window_idx
  ON public.external_api_rate_limits (window_started_at);

ALTER TABLE public.external_api_rate_limits ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.external_api_rate_limits FROM PUBLIC, anon, authenticated;
GRANT ALL ON TABLE public.external_api_rate_limits TO service_role;

CREATE OR REPLACE FUNCTION public.consume_external_api_rate_limit(
  _api_key_hash text,
  _limit integer DEFAULT 60
)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  current_window timestamptz := date_trunc('minute', clock_timestamp());
  current_count integer;
BEGIN
  IF length(COALESCE(_api_key_hash, '')) <> 64 OR _limit NOT BETWEEN 1 AND 600 THEN
    RETURN false;
  END IF;

  INSERT INTO public.external_api_rate_limits (api_key_hash, window_started_at, request_count)
  VALUES (_api_key_hash, current_window, 1)
  ON CONFLICT (api_key_hash, window_started_at) DO UPDATE
    SET request_count = public.external_api_rate_limits.request_count + 1
  RETURNING request_count INTO current_count;

  IF random() < 0.01 THEN
    DELETE FROM public.external_api_rate_limits
    WHERE window_started_at < current_window - interval '2 days';
  END IF;

  RETURN current_count <= _limit;
END;
$$;

REVOKE ALL ON FUNCTION public.consume_external_api_rate_limit(text, integer) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.consume_external_api_rate_limit(text, integer) TO service_role;

CREATE OR REPLACE FUNCTION public.enqueue_driver_push()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
BEGIN
  IF NEW.status = 'nouvelle'
    AND COALESCE(NEW.driver_dispatch_enabled, true)
    AND (TG_OP = 'INSERT' OR OLD.status IS DISTINCT FROM NEW.status) THEN
    INSERT INTO public.driver_push_queue(order_id, token, ref, client_name, fee)
    SELECT NEW.id, p.token, NEW.ref, NEW.client_name, NEW.fee
    FROM public.push_tokens p
    JOIN public.access_codes c ON c.code = p.owner
    WHERE c.role = 'livreur'
      AND c.active = true
      AND c.available = true
    ON CONFLICT (order_id, token) DO NOTHING;
  ELSIF TG_OP = 'UPDATE'
    AND NEW.admin_assigned_at IS DISTINCT FROM OLD.admin_assigned_at
    AND NEW.status IN ('acceptee', 'chauffeur_assigne')
    AND NEW.driver_code IS NOT NULL THEN
    DELETE FROM public.driver_push_queue WHERE order_id = NEW.id;

    INSERT INTO public.driver_push_queue(order_id, token, ref, client_name, fee, target_driver_code)
    SELECT NEW.id, p.token, NEW.ref, NEW.client_name, NEW.fee, NEW.driver_code
    FROM public.push_tokens p
    JOIN public.access_codes c ON c.code = p.owner
    WHERE c.code = NEW.driver_code
      AND c.role = 'livreur'
      AND c.active = true
      AND c.available = true
    ON CONFLICT (order_id, token) DO UPDATE
      SET ref = EXCLUDED.ref,
          client_name = EXCLUDED.client_name,
          fee = EXCLUDED.fee,
          target_driver_code = EXCLUDED.target_driver_code,
          attempts = 0,
          next_attempt_at = now(),
          delivered_at = NULL;
  END IF;
  RETURN NEW;
END;
$$;

REVOKE ALL ON FUNCTION public.enqueue_driver_push() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.enqueue_driver_push() TO service_role;

CREATE OR REPLACE FUNCTION public.create_external_restaurant_order(
  _api_key_hash text,
  _restaurant_id uuid,
  _external_order_ref text,
  _customer_name text,
  _customer_phone text,
  _delivery_neighborhood text,
  _delivery_address_details text,
  _items jsonb,
  _items_total_fcfa integer,
  _payment_status text,
  _payment_method text
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  restaurant_row public.restaurants%ROWTYPE;
  rate_row public.delivery_zone_rates%ROWTYPE;
  order_id uuid := gen_random_uuid();
  order_ref text;
  guest_code text;
  item jsonb;
  item_name text;
  item_quantity integer;
  item_price integer;
  calculated_goods bigint := 0;
  calculated_fee integer;
  night_surcharge integer;
  access_surcharge integer;
  charge_mode text;
  charge_status text;
  payment_method_value text;
  description_text text;
  invoice_year integer;
  invoice_sequence bigint;
  clean_restaurant_code text;
  invoice_items jsonb;
  inserted_id uuid;
  duplicate_order public.orders%ROWTYPE;
BEGIN
  IF length(COALESCE(_api_key_hash, '')) <> 64
    OR length(trim(COALESCE(_external_order_ref, ''))) NOT BETWEEN 1 AND 120
    OR length(trim(COALESCE(_customer_name, ''))) NOT BETWEEN 1 AND 120
    OR length(trim(COALESCE(_customer_phone, ''))) NOT BETWEEN 8 AND 24
    OR length(trim(COALESCE(_delivery_neighborhood, ''))) NOT BETWEEN 1 AND 100
    OR length(trim(COALESCE(_delivery_address_details, ''))) NOT BETWEEN 1 AND 300
    OR jsonb_typeof(_items) <> 'array'
    OR jsonb_array_length(_items) NOT BETWEEN 1 AND 50
    OR _payment_status NOT IN ('paid_mobile_money', 'paid_cash', 'unpaid', 'pending') THEN
    RAISE EXCEPTION 'Données de commande externe invalides';
  END IF;

  SELECT * INTO restaurant_row
  FROM public.restaurants
  WHERE id = _restaurant_id
  FOR UPDATE;
  IF NOT FOUND OR NOT restaurant_row.api_integration_enabled
    OR restaurant_row.api_key_hash IS DISTINCT FROM _api_key_hash THEN
    RAISE EXCEPTION 'Intégration API invalide ou désactivée';
  END IF;
  IF restaurant_row.statut <> 'actif' OR NOT restaurant_row.ouvert THEN
    RAISE EXCEPTION 'Ce restaurant est fermé ou inactif';
  END IF;

  SELECT * INTO duplicate_order
  FROM public.orders
  WHERE restaurant_id = _restaurant_id
    AND source_type = 'external_api'
    AND external_order_ref = trim(_external_order_ref);
  IF FOUND THEN
    RETURN jsonb_build_object(
      'duplicate', true,
      'order_id', duplicate_order.id,
      'reference', duplicate_order.ref,
      'status', duplicate_order.status,
      'delivery_fee_fcfa', duplicate_order.fee,
      'items_total_fcfa', duplicate_order.goods
    );
  END IF;

  SELECT * INTO rate_row
  FROM public.delivery_zone_rates
  WHERE active = true AND lower(trim(quartier)) = lower(trim(_delivery_neighborhood))
  LIMIT 1;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Aucun tarif actif pour ce quartier de Korhogo';
  END IF;

  FOR item IN SELECT value FROM jsonb_array_elements(_items)
  LOOP
    IF jsonb_typeof(item) <> 'object'
      OR length(trim(COALESCE(item->>'name', ''))) NOT BETWEEN 1 AND 160
      OR COALESCE(item->>'quantity', '') !~ '^\d{1,3}$'
      OR COALESCE(item->>'unit_price', '') !~ '^\d{1,9}$' THEN
      RAISE EXCEPTION 'Une ligne de commande externe est invalide';
    END IF;
    item_name := trim(item->>'name');
    item_quantity := (item->>'quantity')::integer;
    item_price := (item->>'unit_price')::integer;
    IF item_quantity NOT BETWEEN 1 AND 100 OR item_price NOT BETWEEN 0 AND 10000000 THEN
      RAISE EXCEPTION 'Quantité ou prix invalide dans une ligne externe';
    END IF;
    calculated_goods := calculated_goods + (item_quantity::bigint * item_price::bigint);
  END LOOP;

  IF calculated_goods NOT BETWEEN 0 AND 100000000 OR calculated_goods <> _items_total_fcfa THEN
    RAISE EXCEPTION 'Le total des articles ne correspond pas aux lignes';
  END IF;

  night_surcharge := CASE
    WHEN extract(hour FROM timezone('Africa/Abidjan', clock_timestamp())) >= 21
      OR extract(hour FROM timezone('Africa/Abidjan', clock_timestamp())) < 6
    THEN rate_row.night_surcharge ELSE 0 END;
  access_surcharge := CASE WHEN rate_row.accessibility_surcharge > 0
    THEN rate_row.accessibility_surcharge ELSE 0 END;
  calculated_fee := rate_row.base_fee + greatest(night_surcharge, access_surcharge);
  IF calculated_fee NOT BETWEEN 0 AND 100000 THEN
    RAISE EXCEPTION 'Le tarif de livraison calculé est invalide';
  END IF;

  payment_method_value := lower(trim(COALESCE(_payment_method, 'especes')));
  IF payment_method_value NOT IN ('especes', 'wave', 'orange_money', 'mtn_momo', 'moov_money') THEN
    RAISE EXCEPTION 'Moyen de paiement externe invalide';
  END IF;
  IF _payment_status = 'paid_mobile_money' THEN
    IF payment_method_value NOT IN ('wave', 'orange_money', 'mtn_momo', 'moov_money') THEN
      RAISE EXCEPTION 'Un paiement mobile doit préciser un opérateur mobile money';
    END IF;
    charge_mode := 'prepayes';
    charge_status := 'payes';
  ELSIF _payment_status = 'paid_cash' THEN
    IF payment_method_value <> 'especes' THEN
      RAISE EXCEPTION 'Un paiement en espèces doit utiliser le mode espèces';
    END IF;
    charge_mode := 'livraison';
    charge_status := 'payes';
  ELSE
    IF payment_method_value NOT IN ('especes', 'wave') THEN
      RAISE EXCEPTION 'À la livraison, choisissez espèces ou Wave';
    END IF;
    charge_mode := 'livraison';
    charge_status := 'en_attente';
  END IF;

  description_text := (
    SELECT string_agg((value->>'quantity') || ' × ' || trim(value->>'name'), ' · ' ORDER BY ordinality)
    FROM jsonb_array_elements(_items) WITH ORDINALITY AS item(value, ordinality)
  );
  guest_code := 'EXT-' || upper(replace(order_id::text, '-', ''));
  order_ref := 'REST-' || upper(substr(replace(order_id::text, '-', ''), 1, 8));

  INSERT INTO public.orders (
    id, ref, client_code, client_name, kind, type_commande, restaurant_id,
    status, statut_preparation, mode, description, lines, goods, fee,
    address, delivery_quartier, delivery_zone, pickup_address, pickup_contact,
    delivery_contact, paiement_mode, paiement_statut, payment_method, paid_at,
    commission_vivis, part_restaurant, accepted_at, heure_acceptation, heure_prete,
    source_type, external_order_ref, driver_dispatch_enabled
  ) VALUES (
    order_id, order_ref, guest_code, trim(_customer_name), 'restaurant', 'restaurant', _restaurant_id,
    'restaurant_recue', 'recue', 'bloquee', description_text, '[]'::jsonb,
    calculated_goods::integer, calculated_fee,
    trim(_delivery_neighborhood) || ' · ' || trim(_delivery_address_details),
    rate_row.quartier, rate_row.zone,
    COALESCE(NULLIF(trim(restaurant_row.repere), ''), NULLIF(trim(restaurant_row.adresse), '')),
    restaurant_row.telephone, trim(_customer_phone), charge_mode, charge_status,
    payment_method_value, CASE WHEN charge_status = 'payes' THEN clock_timestamp() ELSE NULL END,
    round(calculated_goods * restaurant_row.taux_commission_bps / 10000.0)::integer,
    calculated_goods::integer - round(calculated_goods * restaurant_row.taux_commission_bps / 10000.0)::integer,
    NULL, NULL, NULL, 'external_api',
    trim(_external_order_ref), restaurant_row.api_dispatch_mode = 'auto'
  )
  ON CONFLICT (restaurant_id, external_order_ref)
    WHERE source_type = 'external_api' AND external_order_ref IS NOT NULL
    DO NOTHING
  RETURNING id INTO inserted_id;

  IF inserted_id IS NULL THEN
    SELECT * INTO duplicate_order
    FROM public.orders
    WHERE restaurant_id = _restaurant_id
      AND source_type = 'external_api'
      AND external_order_ref = trim(_external_order_ref);
    RETURN jsonb_build_object(
      'duplicate', true,
      'order_id', duplicate_order.id,
      'reference', duplicate_order.ref,
      'status', duplicate_order.status,
      'delivery_fee_fcfa', duplicate_order.fee,
      'items_total_fcfa', duplicate_order.goods
    );
  END IF;

  INSERT INTO public.external_order_lines (order_id, name, quantity, unit_price, line_total)
  SELECT inserted_id, trim(value->>'name'), (value->>'quantity')::integer,
    (value->>'unit_price')::integer,
    ((value->>'quantity')::bigint * (value->>'unit_price')::bigint)
  FROM jsonb_array_elements(_items) AS value;

  RETURN jsonb_build_object(
    'duplicate', false,
    'order_id', inserted_id,
    'reference', order_ref,
    'status', 'restaurant_recue',
    'delivery_fee_fcfa', calculated_fee,
    'items_total_fcfa', calculated_goods
  );
END;
$$;

REVOKE ALL ON FUNCTION public.create_external_restaurant_order(
  text, uuid, text, text, text, text, text, jsonb, integer, text, text
) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.create_external_restaurant_order(
  text, uuid, text, text, text, text, text, jsonb, integer, text, text
) TO service_role;

CREATE TABLE IF NOT EXISTS public.external_webhook_outbox (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  order_id uuid NOT NULL REFERENCES public.orders(id) ON DELETE CASCADE,
  restaurant_id uuid NOT NULL REFERENCES public.restaurants(id) ON DELETE CASCADE,
  event_type text NOT NULL CHECK (event_type IN ('accepted', 'driver_assigned', 'picked_up', 'delivered', 'cancelled')),
  external_order_ref text NOT NULL,
  status text NOT NULL,
  driver_name text,
  driver_phone text,
  attempts integer NOT NULL DEFAULT 0 CHECK (attempts >= 0),
  next_attempt_at timestamptz NOT NULL DEFAULT clock_timestamp(),
  lease_until timestamptz,
  delivered_at timestamptz,
  dead_letter_at timestamptz,
  last_error text,
  created_at timestamptz NOT NULL DEFAULT clock_timestamp()
);

CREATE INDEX IF NOT EXISTS external_webhook_outbox_due_idx
  ON public.external_webhook_outbox (next_attempt_at, created_at)
  WHERE delivered_at IS NULL AND dead_letter_at IS NULL;

ALTER TABLE public.external_webhook_outbox ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.external_webhook_outbox FROM PUBLIC, anon, authenticated;
GRANT ALL ON TABLE public.external_webhook_outbox TO service_role;
DROP POLICY IF EXISTS "Service manages external webhook outbox" ON public.external_webhook_outbox;
CREATE POLICY "Service manages external webhook outbox" ON public.external_webhook_outbox
  FOR ALL TO service_role USING (true) WITH CHECK (true);

CREATE OR REPLACE FUNCTION public.enqueue_external_order_status_webhook()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  event_name text;
  callback_status text;
  callback_driver_name text;
  callback_driver_phone text;
BEGIN
  IF NEW.source_type IS DISTINCT FROM 'external_api' OR NEW.external_order_ref IS NULL THEN
    RETURN NEW;
  END IF;

  IF NEW.statut_preparation = 'acceptee' AND OLD.statut_preparation IS DISTINCT FROM NEW.statut_preparation THEN
    event_name := 'accepted';
    callback_status := 'accepted';
  ELSIF NEW.status = 'annulee' AND OLD.status IS DISTINCT FROM NEW.status THEN
    event_name := 'cancelled';
    callback_status := 'cancelled';
  ELSIF (NEW.statut_preparation = 'livree' OR NEW.status IN ('livree', 'payee'))
    AND (OLD.statut_preparation IS DISTINCT FROM NEW.statut_preparation OR OLD.status IS DISTINCT FROM NEW.status) THEN
    event_name := 'delivered';
    callback_status := 'delivered';
  ELSIF (NEW.statut_preparation IN ('retiree') OR NEW.status IN ('retiree', 'en_livraison'))
    AND (OLD.statut_preparation IS DISTINCT FROM NEW.statut_preparation OR OLD.status IS DISTINCT FROM NEW.status) THEN
    event_name := 'picked_up';
    callback_status := 'picked_up';
  ELSIF NEW.driver_code IS NOT NULL AND OLD.driver_code IS DISTINCT FROM NEW.driver_code THEN
    event_name := 'driver_assigned';
    callback_status := 'driver_assigned';
    callback_driver_name := NEW.driver_name;
    SELECT driver_phone INTO callback_driver_phone
    FROM public.access_codes WHERE code = NEW.driver_code;
  END IF;

  IF event_name IS NOT NULL THEN
    INSERT INTO public.external_webhook_outbox (
      order_id, restaurant_id, event_type, external_order_ref, status,
      driver_name, driver_phone
    ) VALUES (
      NEW.id, NEW.restaurant_id, event_name, NEW.external_order_ref, callback_status,
      callback_driver_name, callback_driver_phone
    );
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS orders_enqueue_external_status_webhook ON public.orders;
CREATE TRIGGER orders_enqueue_external_status_webhook
AFTER UPDATE OF status, statut_preparation, driver_code ON public.orders
FOR EACH ROW EXECUTE FUNCTION public.enqueue_external_order_status_webhook();

REVOKE ALL ON FUNCTION public.enqueue_external_order_status_webhook() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.enqueue_external_order_status_webhook() TO service_role;

CREATE OR REPLACE FUNCTION public.claim_external_webhook_events(
  _limit integer DEFAULT 20,
  _lease_seconds integer DEFAULT 60
)
RETURNS SETOF public.external_webhook_outbox
LANGUAGE sql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
  WITH due AS (
    SELECT id
    FROM public.external_webhook_outbox
    WHERE delivered_at IS NULL
      AND dead_letter_at IS NULL
      AND attempts < 12
      AND next_attempt_at <= clock_timestamp()
      AND (lease_until IS NULL OR lease_until <= clock_timestamp())
    ORDER BY created_at
    FOR UPDATE SKIP LOCKED
    LIMIT LEAST(GREATEST(_limit, 1), 100)
  )
  UPDATE public.external_webhook_outbox AS event
  SET lease_until = clock_timestamp() + make_interval(secs => LEAST(GREATEST(_lease_seconds, 10), 300)),
      attempts = event.attempts + 1
  FROM due
  WHERE event.id = due.id
  RETURNING event.*;
$$;

REVOKE ALL ON FUNCTION public.claim_external_webhook_events(integer, integer) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.claim_external_webhook_events(integer, integer) TO service_role;

CREATE OR REPLACE FUNCTION public.issue_external_order_invoices()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  restaurant_row public.restaurants%ROWTYPE;
  sequence_year integer;
  sequence_value bigint;
  clean_restaurant_code text;
  invoice_number text;
  invoice_id uuid;
  invoice_items jsonb;
  issue_customer boolean;
  issue_vivis boolean;
BEGIN
  IF NEW.source_type IS DISTINCT FROM 'external_api' OR NEW.type_commande <> 'restaurant'
    OR NEW.restaurant_id IS NULL THEN
    RETURN NEW;
  END IF;

  issue_customer := NEW.statut_preparation = 'acceptee'
    AND (TG_OP = 'INSERT' OR OLD.statut_preparation IS DISTINCT FROM NEW.statut_preparation)
    AND NOT EXISTS (SELECT 1 FROM public.restaurant_order_invoices
      WHERE order_id = NEW.id AND invoice_type = 'restaurant_customer');
  issue_vivis := (
      NEW.statut_preparation = 'livree'
      AND (TG_OP = 'INSERT' OR OLD.statut_preparation IS DISTINCT FROM NEW.statut_preparation)
    ) OR (
      NEW.status = 'livree'
      AND (TG_OP = 'INSERT' OR OLD.status IS DISTINCT FROM NEW.status)
    );
  IF NOT issue_customer AND NOT issue_vivis THEN RETURN NEW; END IF;

  SELECT * INTO restaurant_row FROM public.restaurants WHERE id = NEW.restaurant_id;
  IF NOT FOUND THEN RAISE EXCEPTION 'Restaurant introuvable pour la facture externe %', NEW.ref; END IF;
  clean_restaurant_code := trim(both '-' from regexp_replace(upper(restaurant_row.invoice_code), '[^A-Z0-9]+', '-', 'g'));
  sequence_year := extract(year FROM timezone('Africa/Abidjan', clock_timestamp()))::integer;

  IF issue_customer THEN
    SELECT COALESCE(jsonb_agg(jsonb_build_object(
      'name', name,
      'quantity', quantity,
      'unitPrice', unit_price,
      'optionsPrice', 0,
      'lineTotal', line_total,
      'options', '[]'::jsonb
    ) ORDER BY created_at, id), '[]'::jsonb)
    INTO invoice_items
    FROM public.external_order_lines WHERE order_id = NEW.id;

    INSERT INTO public.restaurant_order_invoice_sequences (series_key, invoice_year, last_value)
    VALUES ('restaurant:' || NEW.restaurant_id::text, sequence_year, 1)
    ON CONFLICT (series_key, invoice_year) DO UPDATE
      SET last_value = public.restaurant_order_invoice_sequences.last_value + 1
    RETURNING last_value INTO sequence_value;
    invoice_number := 'FAC-' || clean_restaurant_code || '-' || sequence_year::text || '-'
      || lpad(sequence_value::text, greatest(4, length(sequence_value::text)), '0');

    INSERT INTO public.restaurant_order_invoices (
      order_id, restaurant_id, invoice_type, invoice_number, issuer_name, issuer_code,
      issuer_address, issuer_phone, recipient_name, recipient_phone, order_ref,
      delivery_neighborhood, line_items, goods_amount, delivery_fee, total_amount
    ) VALUES (
      NEW.id, NEW.restaurant_id, 'restaurant_customer', invoice_number,
      restaurant_row.nom, restaurant_row.invoice_code, restaurant_row.adresse, restaurant_row.telephone,
      NEW.client_name, NEW.delivery_contact, NEW.ref, NEW.delivery_quartier,
      invoice_items, GREATEST(NEW.goods, 0), GREATEST(NEW.fee, 0), GREATEST(NEW.goods, 0) + GREATEST(NEW.fee, 0)
    ) ON CONFLICT (order_id, invoice_type) DO NOTHING
    RETURNING id INTO invoice_id;

    IF invoice_id IS NOT NULL THEN
      INSERT INTO public.account_push_queue (event_source, event_id, token, owner_code, title, body, data)
      SELECT DISTINCT 'invoice', invoice_id::text, token.token, token.owner,
        'Facture disponible',
        left('Votre facture du restaurant ' || restaurant_row.nom || ' est disponible', 220),
        jsonb_build_object('path', '/', 'orderId', NEW.id::text, 'invoiceId', invoice_id::text,
          'notificationTag', 'invoice-' || invoice_id::text, 'notificationType', 'invoice')
      FROM public.push_tokens token WHERE token.owner = NEW.client_code
      ON CONFLICT (event_source, event_id, token) DO NOTHING;
    END IF;
  END IF;

  IF issue_vivis AND NOT EXISTS (SELECT 1 FROM public.restaurant_order_invoices
    WHERE order_id = NEW.id AND invoice_type = 'vivis_delivery') THEN
    INSERT INTO public.restaurant_order_invoice_sequences (series_key, invoice_year, last_value)
    VALUES ('vivis', sequence_year, 1)
    ON CONFLICT (series_key, invoice_year) DO UPDATE
      SET last_value = public.restaurant_order_invoice_sequences.last_value + 1
    RETURNING last_value INTO sequence_value;
    invoice_number := 'FAC-VIV-' || sequence_year::text || '-'
      || lpad(sequence_value::text, greatest(4, length(sequence_value::text)), '0');

    INSERT INTO public.restaurant_order_invoices (
      order_id, restaurant_id, invoice_type, invoice_number, issuer_name, issuer_code,
      recipient_name, recipient_phone, order_ref, delivery_neighborhood,
      line_items, goods_amount, delivery_fee, total_amount
    ) VALUES (
      NEW.id, NEW.restaurant_id, 'vivis_delivery', invoice_number, 'VIVIS · KORHOGO', 'VIVIS',
      restaurant_row.nom, restaurant_row.telephone, NEW.ref, NEW.delivery_quartier,
      jsonb_build_array(jsonb_build_object('name', 'Prestation de livraison', 'quantity', 1,
        'unitPrice', GREATEST(NEW.fee, 0), 'optionsPrice', 0, 'lineTotal', GREATEST(NEW.fee, 0))),
      0, GREATEST(NEW.fee, 0), GREATEST(NEW.fee, 0)
    ) ON CONFLICT (order_id, invoice_type) DO NOTHING
    RETURNING id INTO invoice_id;

    IF invoice_id IS NOT NULL THEN
      INSERT INTO public.account_push_queue (event_source, event_id, token, owner_code, title, body, data)
      SELECT DISTINCT 'invoice', invoice_id::text, token.token, token.owner,
        'Facture de livraison disponible',
        left('La facture de prestation VIVIS ' || NEW.ref || ' est disponible', 220),
        jsonb_build_object('path', '/', 'orderId', NEW.id::text, 'invoiceId', invoice_id::text,
          'notificationTag', 'invoice-' || invoice_id::text, 'notificationType', 'invoice')
      FROM public.push_tokens token
      JOIN public.access_codes code ON code.code = token.owner
      WHERE code.active = true AND code.restaurant_id = NEW.restaurant_id
        AND code.role IN ('restaurateur', 'restaurant')
      ON CONFLICT (event_source, event_id, token) DO NOTHING;
    END IF;
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS orders_issue_restaurant_invoices ON public.orders;
CREATE TRIGGER orders_issue_restaurant_invoices
AFTER INSERT OR UPDATE OF statut_preparation, status ON public.orders
FOR EACH ROW WHEN (NEW.source_type IS DISTINCT FROM 'external_api')
EXECUTE FUNCTION public.issue_restaurant_order_invoices();

DROP TRIGGER IF EXISTS orders_issue_external_invoices ON public.orders;
CREATE TRIGGER orders_issue_external_invoices
AFTER INSERT OR UPDATE OF statut_preparation, status ON public.orders
FOR EACH ROW WHEN (NEW.source_type = 'external_api')
EXECUTE FUNCTION public.issue_external_order_invoices();

REVOKE ALL ON FUNCTION public.issue_external_order_invoices() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.issue_external_order_invoices() TO service_role;

NOTIFY pgrst, 'reload schema';
COMMIT;
