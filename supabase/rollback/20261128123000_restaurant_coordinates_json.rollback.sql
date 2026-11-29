CREATE OR REPLACE FUNCTION public.creer_commande_restaurant(
  _code text,
  _restaurant_id uuid,
  _address text,
  _lat double precision,
  _lng double precision,
  _delivery_contact text,
  _payment_mode text,
  _lines jsonb
)
RETURNS jsonb
LANGUAGE sql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
  SELECT public.creer_commande_restaurant(
    _code,
    _restaurant_id,
    _address,
    jsonb_build_object('lat', _lat, 'lng', _lng),
    _delivery_contact,
    _payment_mode,
    _lines
  );
$$;

REVOKE ALL ON FUNCTION public.creer_commande_restaurant(
  text, uuid, text, double precision, double precision, text, text, jsonb
) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.creer_commande_restaurant(
  text, uuid, text, double precision, double precision, text, text, jsonb
) TO service_role;

DROP FUNCTION public.creer_commande_restaurant(text, uuid, text, jsonb, text, text, jsonb);
