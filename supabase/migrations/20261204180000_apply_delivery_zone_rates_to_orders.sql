BEGIN;

ALTER TABLE public.orders
  ADD COLUMN IF NOT EXISTS delivery_quartier text,
  ADD COLUMN IF NOT EXISTS delivery_zone text,
  ADD COLUMN IF NOT EXISTS delivery_distance_km numeric(7,2),
  ADD COLUMN IF NOT EXISTS delivery_night boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS delivery_difficult_access boolean NOT NULL DEFAULT false;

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

REVOKE ALL ON FUNCTION public.creer_commande_restaurant_tarife_avec_paiement(
  text, uuid, text, jsonb, text, text, integer, text, text, jsonb,
  integer, text, text, numeric, boolean, boolean
) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.creer_commande_restaurant_tarife_avec_paiement(
  text, uuid, text, jsonb, text, text, integer, text, text, jsonb,
  integer, text, text, numeric, boolean, boolean
) TO service_role;

NOTIFY pgrst, 'reload schema';
COMMIT;
