ALTER TABLE public.access_codes
  ADD COLUMN IF NOT EXISTS driver_vehicle_model text;

CREATE OR REPLACE FUNCTION public.enable_order_gps_on_driver_assignment()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public, pg_temp
AS $$
BEGIN
  IF NEW.driver_code IS NOT NULL
    AND NEW.status IN ('acceptee', 'en_preparation', 'prete', 'chauffeur_assigne', 'retiree', 'en_livraison')
    AND (TG_OP = 'INSERT' OR NEW.driver_code IS DISTINCT FROM OLD.driver_code) THEN
    NEW.gps_tracking_enabled := true;
  END IF;
  RETURN NEW;
END;
$$;

REVOKE ALL ON FUNCTION public.enable_order_gps_on_driver_assignment() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS orders_start_gps_on_driver_assignment ON public.orders;
CREATE TRIGGER orders_start_gps_on_driver_assignment
BEFORE INSERT OR UPDATE OF driver_code ON public.orders
FOR EACH ROW
EXECUTE FUNCTION public.enable_order_gps_on_driver_assignment();

NOTIFY pgrst, 'reload schema';
