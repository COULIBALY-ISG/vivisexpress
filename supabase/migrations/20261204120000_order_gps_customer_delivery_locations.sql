BEGIN;

CREATE TABLE IF NOT EXISTS public.customer_delivery_locations (
  client_code text PRIMARY KEY REFERENCES public.access_codes(code) ON DELETE CASCADE,
  address text NOT NULL DEFAULT '',
  lat double precision,
  lng double precision,
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT customer_delivery_locations_address_check
    CHECK (length(trim(address)) <= 200),
  CONSTRAINT customer_delivery_locations_coordinates_pair_check
    CHECK ((lat IS NULL) = (lng IS NULL)),
  CONSTRAINT customer_delivery_locations_latitude_check
    CHECK (lat IS NULL OR lat BETWEEN -90 AND 90),
  CONSTRAINT customer_delivery_locations_longitude_check
    CHECK (lng IS NULL OR lng BETWEEN -180 AND 180),
  CONSTRAINT customer_delivery_locations_destination_check
    CHECK (length(trim(address)) > 0 OR lat IS NOT NULL)
);

ALTER TABLE public.customer_delivery_locations ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.customer_delivery_locations FROM PUBLIC, anon, authenticated;
GRANT ALL ON TABLE public.customer_delivery_locations TO service_role;

ALTER TABLE public.orders
  ADD COLUMN IF NOT EXISTS gps_tracking_enabled boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS driver_lat double precision,
  ADD COLUMN IF NOT EXISTS driver_lng double precision,
  ADD COLUMN IF NOT EXISTS driver_location_updated_at timestamptz;

ALTER TABLE public.orders
  DROP CONSTRAINT IF EXISTS orders_driver_location_coordinates_pair_check,
  ADD CONSTRAINT orders_driver_location_coordinates_pair_check
    CHECK ((driver_lat IS NULL) = (driver_lng IS NULL)),
  DROP CONSTRAINT IF EXISTS orders_driver_location_latitude_check,
  ADD CONSTRAINT orders_driver_location_latitude_check
    CHECK (driver_lat IS NULL OR driver_lat BETWEEN -90 AND 90),
  DROP CONSTRAINT IF EXISTS orders_driver_location_longitude_check,
  ADD CONSTRAINT orders_driver_location_longitude_check
    CHECK (driver_lng IS NULL OR driver_lng BETWEEN -180 AND 180);

CREATE OR REPLACE FUNCTION public.arreter_suivi_gps_commande_terminee()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
BEGIN
  IF NEW.status IN ('payee', 'annulee', 'livree') THEN
    NEW.gps_tracking_enabled := false;
    NEW.driver_lat := NULL;
    NEW.driver_lng := NULL;
    NEW.driver_location_updated_at := NULL;
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS orders_stop_gps_on_close ON public.orders;
CREATE TRIGGER orders_stop_gps_on_close
BEFORE UPDATE OF status ON public.orders
FOR EACH ROW EXECUTE FUNCTION public.arreter_suivi_gps_commande_terminee();

REVOKE ALL ON FUNCTION public.arreter_suivi_gps_commande_terminee() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.arreter_suivi_gps_commande_terminee() TO service_role;

NOTIFY pgrst, 'reload schema';
COMMIT;
