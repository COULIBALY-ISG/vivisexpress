BEGIN;

ALTER TABLE public.orders
  ADD COLUMN IF NOT EXISTS parcel_direction text,
  ADD COLUMN IF NOT EXISTS pickup_scheduled_at timestamptz;

DO $$
BEGIN
  ALTER TABLE public.orders
    ADD CONSTRAINT orders_parcel_direction_check
    CHECK (parcel_direction IS NULL OR parcel_direction IN ('send', 'receive'));
EXCEPTION
  WHEN duplicate_object THEN NULL;
END;
$$;

DROP FUNCTION IF EXISTS public.create_customer_parcel_order(
  text, uuid, text, integer, text, text, text, text, double precision, double precision
);

CREATE FUNCTION public.create_customer_parcel_order(
  _code text,
  _request_key uuid,
  _description text,
  _fee integer,
  _pickup_address text,
  _pickup_contact text,
  _delivery_address text,
  _delivery_contact text,
  _lat double precision,
  _lng double precision,
  _parcel_direction text,
  _pickup_scheduled_at timestamptz
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  normalized_code text := upper(trim(_code));
  customer record;
  existing_order public.orders%ROWTYPE;
  created_order public.orders%ROWTYPE;
  new_ref text;
BEGIN
  IF _request_key IS NULL THEN RAISE EXCEPTION 'Clé de demande requise'; END IF;
  IF _fee NOT BETWEEN 0 AND 100000 THEN RAISE EXCEPTION 'Frais de livraison invalides'; END IF;
  IF _parcel_direction IS NULL OR _parcel_direction NOT IN ('send', 'receive') THEN
    RAISE EXCEPTION 'Type de livraison invalide';
  END IF;
  IF _pickup_scheduled_at IS NOT NULL AND _pickup_scheduled_at < now() + interval '15 minutes' THEN
    RAISE EXCEPTION 'Choisissez une heure de ramassage au moins 15 minutes à l’avance';
  END IF;

  SELECT code, role, name INTO customer FROM public.access_codes
  WHERE code = normalized_code AND active = true;
  IF NOT FOUND OR customer.role NOT IN ('particulier', 'client') THEN
    RAISE EXCEPTION 'Réservé aux clients';
  END IF;

  PERFORM pg_advisory_xact_lock(hashtextextended(normalized_code || ':' || _request_key::text, 0));
  SELECT * INTO existing_order FROM public.orders
  WHERE client_code = normalized_code AND client_request_key = _request_key;
  IF FOUND THEN
    IF existing_order.kind IS DISTINCT FROM 'colis' THEN RAISE EXCEPTION 'Cette clé de demande est déjà utilisée'; END IF;
    RETURN jsonb_build_object(
      'id', existing_order.id,
      'ref', existing_order.ref,
      'fee', existing_order.fee,
      'status', existing_order.status,
      'parcel_direction', existing_order.parcel_direction,
      'pickup_scheduled_at', existing_order.pickup_scheduled_at,
      'reused', true
    );
  END IF;

  new_ref := 'COLIS-' || upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 8));
  INSERT INTO public.orders (
    ref, client_code, client_name, status, lines, goods, fee, kind, description,
    address, lat, lng, mode, pickup_address, pickup_contact, delivery_contact,
    client_request_key, parcel_direction, pickup_scheduled_at
  ) VALUES (
    new_ref, normalized_code, customer.name,
    CASE WHEN _pickup_scheduled_at IS NULL THEN 'nouvelle' ELSE 'planifiee' END,
    '[]'::jsonb, 0, _fee, 'colis', _description,
    _delivery_address, _lat, _lng, 'bloquee', _pickup_address, _pickup_contact, _delivery_contact,
    _request_key, _parcel_direction, _pickup_scheduled_at
  ) RETURNING * INTO created_order;

  RETURN jsonb_build_object(
    'id', created_order.id,
    'ref', created_order.ref,
    'fee', created_order.fee,
    'status', created_order.status,
    'parcel_direction', created_order.parcel_direction,
    'pickup_scheduled_at', created_order.pickup_scheduled_at,
    'reused', false
  );
END;
$$;

CREATE OR REPLACE FUNCTION public.activate_scheduled_parcel_orders()
RETURNS integer
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  activated_count integer;
BEGIN
  UPDATE public.orders
  SET status = 'nouvelle'
  WHERE kind = 'colis'
    AND status = 'planifiee'
    AND pickup_scheduled_at <= now()
    AND archived_at IS NULL;
  GET DIAGNOSTICS activated_count = ROW_COUNT;
  RETURN activated_count;
END;
$$;

REVOKE ALL ON FUNCTION public.create_customer_parcel_order(
  text, uuid, text, integer, text, text, text, text, double precision, double precision, text, timestamptz
) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.create_customer_parcel_order(
  text, uuid, text, integer, text, text, text, text, double precision, double precision, text, timestamptz
) TO service_role;
REVOKE ALL ON FUNCTION public.activate_scheduled_parcel_orders() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.activate_scheduled_parcel_orders() TO service_role;

NOTIFY pgrst, 'reload schema';
COMMIT;
