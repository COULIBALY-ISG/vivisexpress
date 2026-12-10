BEGIN;

ALTER TABLE public.orders
  ADD COLUMN IF NOT EXISTS client_request_key uuid,
  ADD COLUMN IF NOT EXISTS delivered_at timestamptz;

CREATE UNIQUE INDEX IF NOT EXISTS orders_client_request_key_unique
  ON public.orders (client_code, client_request_key)
  WHERE client_request_key IS NOT NULL;

CREATE OR REPLACE FUNCTION public.creer_commande_restaurant_avec_paiement(
  _code text,
  _restaurant_id uuid,
  _address text,
  _coordinates jsonb,
  _delivery_contact text,
  _payment_mode text,
  _delivery_fee integer,
  _payment_method text,
  _payment_reference text,
  _lines jsonb
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  customer record;
  restaurant record;
  created_order jsonb;
  reference text := nullif(trim(_payment_reference), '');
BEGIN
  SELECT code, role INTO customer
  FROM public.access_codes
  WHERE code = upper(trim(_code)) AND active = true;
  IF NOT FOUND OR customer.role NOT IN (
    'client', 'restaurant', 'restaurateur', 'restaurateur_equipe'
  ) THEN
    RAISE EXCEPTION 'Accès client refusé';
  END IF;

  IF _payment_mode = 'prepayes' THEN
    IF customer.role <> 'client' THEN
      RAISE EXCEPTION 'Le paiement direct au restaurant est réservé aux clients';
    END IF;
    IF _payment_method IS NULL OR _payment_method NOT IN ('wave', 'orange_money', 'mtn_momo', 'moov_money') THEN
      RAISE EXCEPTION 'Moyen de paiement direct invalide';
    END IF;
    IF reference IS NOT NULL AND length(reference) NOT BETWEEN 2 AND 100 THEN
      RAISE EXCEPTION 'Référence de transfert invalide';
    END IF;

    SELECT mobile_money_fournisseur, mobile_money_numero
    INTO restaurant
    FROM public.restaurants
    WHERE id = _restaurant_id;
    IF NOT FOUND OR nullif(trim(restaurant.mobile_money_numero), '') IS NULL THEN
      RAISE EXCEPTION 'Le restaurant n a pas configuré de paiement mobile direct';
    END IF;
    IF NOT (
      (restaurant.mobile_money_fournisseur = 'Wave' AND _payment_method = 'wave') OR
      (restaurant.mobile_money_fournisseur = 'Orange Money' AND _payment_method = 'orange_money') OR
      (restaurant.mobile_money_fournisseur = 'MTN MoMo' AND _payment_method = 'mtn_momo') OR
      (restaurant.mobile_money_fournisseur = 'Moov Money' AND _payment_method = 'moov_money')
    ) THEN
      RAISE EXCEPTION 'Choisissez le moyen de paiement configuré par le restaurant';
    END IF;
  ELSIF _payment_mode = 'livraison' THEN
    IF _payment_method IS NULL OR _payment_method NOT IN ('especes', 'wave') THEN
      RAISE EXCEPTION 'À la livraison, choisissez les espèces ou Wave';
    END IF;
    IF reference IS NOT NULL THEN
      RAISE EXCEPTION 'La référence du paiement à la livraison sera saisie par le livreur';
    END IF;
  ELSE
    RAISE EXCEPTION 'Mode de paiement invalide';
  END IF;

  created_order := public.creer_commande_restaurant(
    _code, _restaurant_id, _address, _coordinates, _delivery_contact,
    _payment_mode, _delivery_fee, _lines
  );
  UPDATE public.orders
  SET payment_method = _payment_method,
      payment_reference = reference
  WHERE id = (created_order->>'id')::uuid;
  IF NOT FOUND THEN RAISE EXCEPTION 'Commande restaurant introuvable'; END IF;
  RETURN created_order;
END;
$$;

-- Keep the priced-order path compatible with optional transfer references too.
CREATE OR REPLACE FUNCTION public.creer_commande_restaurant_tarife_avec_paiement(
  _code text,
  _restaurant_id uuid,
  _address text,
  _coordinates jsonb,
  _delivery_contact text,
  _payment_mode text,
  _delivery_fee integer,
  _payment_method text,
  _payment_reference text,
  _lines jsonb,
  _calculated_delivery_fee integer,
  _delivery_quartier text,
  _delivery_zone text,
  _delivery_distance_km numeric,
  _delivery_night boolean,
  _delivery_difficult_access boolean
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  created_order jsonb;
  created_id uuid;
BEGIN
  IF _calculated_delivery_fee IS NULL OR _calculated_delivery_fee NOT BETWEEN 0 AND 100000 THEN
    RAISE EXCEPTION 'Tarif de livraison invalide';
  END IF;
  IF length(trim(COALESCE(_delivery_quartier, ''))) NOT BETWEEN 1 AND 100
    OR length(trim(COALESCE(_delivery_zone, ''))) NOT BETWEEN 1 AND 100 THEN
    RAISE EXCEPTION 'Quartier ou zone de livraison invalide';
  END IF;
  IF _delivery_distance_km IS NULL OR _delivery_distance_km < 0 OR _delivery_distance_km > 500 THEN
    RAISE EXCEPTION 'Distance de livraison invalide';
  END IF;

  created_order := public.creer_commande_restaurant_avec_paiement(
    _code, _restaurant_id, _address, _coordinates, _delivery_contact,
    _payment_mode, _delivery_fee, _payment_method, _payment_reference, _lines
  );
  created_id := (created_order->>'id')::uuid;
  UPDATE public.orders
  SET fee = _calculated_delivery_fee,
      delivery_quartier = trim(_delivery_quartier),
      delivery_zone = trim(_delivery_zone),
      delivery_distance_km = _delivery_distance_km,
      delivery_night = COALESCE(_delivery_night, false),
      delivery_difficult_access = COALESCE(_delivery_difficult_access, false)
  WHERE id = created_id;
  IF NOT FOUND THEN RAISE EXCEPTION 'Commande restaurant introuvable'; END IF;

  RETURN jsonb_set(created_order, '{fee}', to_jsonb(_calculated_delivery_fee), true);
END;
$$;

CREATE OR REPLACE FUNCTION public.create_restaurant_order_idempotent(
  _code text,
  _restaurant_id uuid,
  _address text,
  _coordinates jsonb,
  _delivery_contact text,
  _payment_mode text,
  _delivery_fee integer,
  _payment_method text,
  _payment_reference text,
  _lines jsonb,
  _request_key uuid,
  _calculated_delivery_fee integer,
  _delivery_quartier text,
  _delivery_zone text,
  _delivery_distance_km numeric,
  _delivery_night boolean,
  _delivery_difficult_access boolean
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  normalized_code text := upper(trim(_code));
  customer_role text;
  existing_order public.orders%ROWTYPE;
  created_order jsonb;
  created_id uuid;
BEGIN
  IF _request_key IS NULL THEN RAISE EXCEPTION 'Clé de demande requise'; END IF;
  SELECT role INTO customer_role FROM public.access_codes
  WHERE code = normalized_code AND active = true;
  IF NOT FOUND OR customer_role NOT IN ('client', 'restaurant', 'restaurateur', 'restaurateur_equipe') THEN
    RAISE EXCEPTION 'Accès client refusé';
  END IF;

  PERFORM pg_advisory_xact_lock(hashtextextended(normalized_code || ':' || _request_key::text, 0));
  SELECT * INTO existing_order FROM public.orders
  WHERE client_code = normalized_code AND client_request_key = _request_key;
  IF FOUND THEN
    IF existing_order.kind IS DISTINCT FROM 'restaurant' OR existing_order.restaurant_id IS DISTINCT FROM _restaurant_id THEN
      RAISE EXCEPTION 'Cette clé de demande est déjà utilisée';
    END IF;
    RETURN jsonb_build_object('id', existing_order.id, 'ref', existing_order.ref, 'goods', existing_order.goods, 'fee', existing_order.fee, 'reused', true);
  END IF;

  IF _calculated_delivery_fee IS NOT NULL THEN
    created_order := public.creer_commande_restaurant_tarife_avec_paiement(
      _code, _restaurant_id, _address, _coordinates, _delivery_contact,
      _payment_mode, _delivery_fee, _payment_method, _payment_reference, _lines,
      _calculated_delivery_fee, _delivery_quartier, _delivery_zone,
      _delivery_distance_km, _delivery_night, _delivery_difficult_access
    );
  ELSE
    created_order := public.creer_commande_restaurant_avec_paiement(
      _code, _restaurant_id, _address, _coordinates, _delivery_contact,
      _payment_mode, _delivery_fee, _payment_method, _payment_reference, _lines
    );
  END IF;

  created_id := (created_order->>'id')::uuid;
  UPDATE public.orders SET client_request_key = _request_key
  WHERE id = created_id AND client_code = normalized_code;
  IF NOT FOUND THEN RAISE EXCEPTION 'Impossible de sécuriser la demande de commande'; END IF;
   RETURN jsonb_set(created_order, '{reused}', 'false'::jsonb, true);
END;
$$;

CREATE OR REPLACE FUNCTION public.create_customer_parcel_order(
  _code text,
  _request_key uuid,
  _description text,
  _fee integer,
  _pickup_address text,
  _pickup_contact text,
  _delivery_address text,
  _delivery_contact text,
  _lat double precision,
  _lng double precision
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
    RETURN jsonb_build_object('id', existing_order.id, 'ref', existing_order.ref, 'fee', existing_order.fee, 'status', existing_order.status, 'reused', true);
  END IF;

  new_ref := 'COLIS-' || upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 8));
  INSERT INTO public.orders (
    ref, client_code, client_name, lines, goods, fee, kind, description,
    address, lat, lng, mode, pickup_address, pickup_contact, delivery_contact,
    client_request_key
  ) VALUES (
    new_ref, normalized_code, customer.name, '[]'::jsonb, 0, _fee, 'colis', _description,
    _delivery_address, _lat, _lng, 'bloquee', _pickup_address, _pickup_contact, _delivery_contact,
    _request_key
  ) RETURNING * INTO created_order;

  RETURN jsonb_build_object('id', created_order.id, 'ref', created_order.ref, 'fee', created_order.fee, 'status', created_order.status, 'reused', false);
END;
$$;

CREATE OR REPLACE FUNCTION public.transition_livraison_colis(
  _code text,
  _order_id uuid,
  _action text
)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  normalized_code text := upper(trim(_code));
  current_order public.orders%ROWTYPE;
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM public.access_codes
    WHERE code = normalized_code AND role = 'livreur' AND active = true
  ) THEN RAISE EXCEPTION 'Accès livreur refusé'; END IF;

  SELECT * INTO current_order FROM public.orders
  WHERE id = _order_id AND kind = 'colis' AND driver_code = normalized_code
  FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Colis introuvable'; END IF;

  IF _action = 'retiree' AND current_order.status = 'acceptee' THEN
    UPDATE public.orders
    SET status = 'retiree',
        heure_retrait = COALESCE(heure_retrait, now()),
        gps_tracking_enabled = (lat IS NOT NULL AND lng IS NOT NULL)
    WHERE id = _order_id;
  ELSIF _action = 'livree' AND current_order.status = 'retiree' THEN
    UPDATE public.orders
    SET status = 'livree',
        delivered_at = COALESCE(delivered_at, now()),
        gps_tracking_enabled = false,
        driver_lat = NULL,
        driver_lng = NULL,
        driver_location_updated_at = NULL
    WHERE id = _order_id;
  ELSE
    RAISE EXCEPTION 'Transition de livraison colis invalide';
  END IF;
  RETURN true;
END;
$$;

REVOKE ALL ON FUNCTION public.create_restaurant_order_idempotent(text,uuid,text,jsonb,text,text,integer,text,text,jsonb,uuid,integer,text,text,numeric,boolean,boolean) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.create_restaurant_order_idempotent(text,uuid,text,jsonb,text,text,integer,text,text,jsonb,uuid,integer,text,text,numeric,boolean,boolean) TO service_role;
REVOKE ALL ON FUNCTION public.create_customer_parcel_order(text,uuid,text,integer,text,text,text,text,double precision,double precision) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.create_customer_parcel_order(text,uuid,text,integer,text,text,text,text,double precision,double precision) TO service_role;
REVOKE ALL ON FUNCTION public.transition_livraison_colis(text,uuid,text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.transition_livraison_colis(text,uuid,text) TO service_role;

NOTIFY pgrst, 'reload schema';
COMMIT;
