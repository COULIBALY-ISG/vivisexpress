BEGIN;

ALTER TABLE public.orders
  ADD COLUMN IF NOT EXISTS ready_at timestamptz,
  ADD COLUMN IF NOT EXISTS picked_up_at timestamptz,
  ADD COLUMN IF NOT EXISTS pickup_reported_at timestamptz,
  ADD COLUMN IF NOT EXISTS pickup_alert_level text NOT NULL DEFAULT 'normal',
  ADD COLUMN IF NOT EXISTS reassignment_count integer NOT NULL DEFAULT 0;

ALTER TABLE public.orders
  DROP CONSTRAINT IF EXISTS orders_pickup_alert_level_check,
  ADD CONSTRAINT orders_pickup_alert_level_check
    CHECK (pickup_alert_level IN ('normal', 'warning_5m', 'critical_8m', 'reassigned')),
  DROP CONSTRAINT IF EXISTS orders_reassignment_count_check,
  ADD CONSTRAINT orders_reassignment_count_check CHECK (reassignment_count >= 0);

UPDATE public.orders
SET ready_at = heure_prete
WHERE ready_at IS NULL AND heure_prete IS NOT NULL;

UPDATE public.orders
SET picked_up_at = heure_retrait
WHERE picked_up_at IS NULL AND heure_retrait IS NOT NULL;

CREATE INDEX IF NOT EXISTS orders_ready_pickup_monitor_idx
  ON public.orders (ready_at, pickup_alert_level)
  WHERE ready_at IS NOT NULL AND picked_up_at IS NULL;

ALTER TABLE public.access_codes
  ADD COLUMN IF NOT EXISTS daily_late_pickups integer NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS daily_late_pickups_day date,
  ADD COLUMN IF NOT EXISTS is_suspended_until timestamptz,
  ADD COLUMN IF NOT EXISTS suspension_available_before boolean;

ALTER TABLE public.access_codes
  DROP CONSTRAINT IF EXISTS access_codes_daily_late_pickups_check,
  ADD CONSTRAINT access_codes_daily_late_pickups_check CHECK (daily_late_pickups >= 0);

CREATE TABLE IF NOT EXISTS public.driver_live_locations (
  driver_code text PRIMARY KEY REFERENCES public.access_codes(code) ON DELETE CASCADE,
  lat double precision NOT NULL CHECK (lat BETWEEN -90 AND 90),
  lng double precision NOT NULL CHECK (lng BETWEEN -180 AND 180),
  updated_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.driver_live_locations ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.driver_live_locations FROM PUBLIC, anon, authenticated;
GRANT ALL ON public.driver_live_locations TO service_role;
DROP POLICY IF EXISTS "Service manages driver live locations" ON public.driver_live_locations;
CREATE POLICY "Service manages driver live locations" ON public.driver_live_locations
  FOR ALL TO service_role USING (true) WITH CHECK (true);

CREATE OR REPLACE FUNCTION public.remember_driver_live_location()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE selected_driver text;
BEGIN
  SELECT driver_code INTO selected_driver FROM public.orders WHERE id = NEW.order_id;
  IF selected_driver IS NOT NULL THEN
    INSERT INTO public.driver_live_locations(driver_code, lat, lng, updated_at)
    VALUES (selected_driver, NEW.lat, NEW.lng, NEW.captured_at)
    ON CONFLICT (driver_code) DO UPDATE
      SET lat = EXCLUDED.lat, lng = EXCLUDED.lng, updated_at = EXCLUDED.updated_at
      WHERE public.driver_live_locations.updated_at <= EXCLUDED.updated_at;
  END IF;
  RETURN NEW;
END;
$$;
DROP TRIGGER IF EXISTS remember_driver_live_location ON public.order_driver_locations;
CREATE TRIGGER remember_driver_live_location
AFTER INSERT ON public.order_driver_locations
FOR EACH ROW EXECUTE FUNCTION public.remember_driver_live_location();
REVOKE ALL ON FUNCTION public.remember_driver_live_location() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.remember_driver_live_location() TO service_role;

CREATE OR REPLACE FUNCTION public.set_order_pickup_timestamps()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  became_ready boolean := false;
  became_picked_up boolean := false;
BEGIN
  IF TG_OP = 'INSERT' THEN
    became_ready := NEW.status = 'ready_for_pickup' OR NEW.statut_preparation = 'prete';
    became_picked_up := NEW.status IN ('retiree', 'en_livraison', 'livree', 'payee') OR NEW.statut_preparation = 'retiree';
  ELSE
    became_ready := (NEW.status = 'ready_for_pickup' AND OLD.status IS DISTINCT FROM NEW.status)
      OR (NEW.statut_preparation = 'prete' AND OLD.statut_preparation IS DISTINCT FROM NEW.statut_preparation);
    became_picked_up := (NEW.status IN ('retiree', 'en_livraison', 'livree', 'payee')
        AND OLD.status IS DISTINCT FROM NEW.status)
      OR (NEW.statut_preparation = 'retiree' AND OLD.statut_preparation IS DISTINCT FROM NEW.statut_preparation);
  END IF;

  IF became_ready THEN
    NEW.ready_at := COALESCE(NEW.ready_at, NEW.heure_prete, clock_timestamp());
    NEW.pickup_alert_level := 'normal';
  END IF;
  IF became_picked_up AND (NEW.ready_at IS NOT NULL OR NEW.statut_preparation = 'retiree') THEN
    NEW.picked_up_at := COALESCE(NEW.picked_up_at, NEW.heure_retrait, clock_timestamp());
  END IF;
  RETURN NEW;
END;
$$;
DROP TRIGGER IF EXISTS orders_set_pickup_timestamps ON public.orders;
CREATE TRIGGER orders_set_pickup_timestamps
BEFORE INSERT OR UPDATE OF status, statut_preparation, heure_prete, heure_retrait ON public.orders
FOR EACH ROW EXECUTE FUNCTION public.set_order_pickup_timestamps();
REVOKE ALL ON FUNCTION public.set_order_pickup_timestamps() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.set_order_pickup_timestamps() TO service_role;

ALTER TABLE public.account_push_queue
  DROP CONSTRAINT IF EXISTS account_push_queue_event_source_check,
  ADD CONSTRAINT account_push_queue_event_source_check
    CHECK (event_source IN ('order', 'supplier_stock', 'unaccepted_order', 'invoice', 'pickup'));

CREATE OR REPLACE FUNCTION public.process_pickup_supervision()
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  current_order public.orders%ROWTYPE;
  selected_driver record;
  restaurant_lat double precision;
  restaurant_lng double precision;
  current_driver_lat double precision;
  current_driver_lng double precision;
  current_driver_location_at timestamptz;
  current_distance_m double precision;
  late_count integer;
  warning_count integer := 0;
  critical_count integer := 0;
  reassigned_count integer := 0;
  order_day date := (now() AT TIME ZONE 'Africa/Abidjan')::date;
BEGIN
  UPDATE public.access_codes
  SET daily_late_pickups = CASE WHEN daily_late_pickups_day IS DISTINCT FROM order_day THEN 0 ELSE daily_late_pickups END,
      daily_late_pickups_day = order_day,
      available = CASE WHEN is_suspended_until IS NOT NULL AND is_suspended_until <= now()
          THEN COALESCE(suspension_available_before, false) ELSE available END,
      is_suspended_until = CASE WHEN is_suspended_until IS NOT NULL AND is_suspended_until <= now() THEN NULL ELSE is_suspended_until END,
      suspension_available_before = CASE WHEN is_suspended_until IS NOT NULL AND is_suspended_until <= now() THEN NULL ELSE suspension_available_before END
  WHERE role = 'livreur'
    AND (daily_late_pickups_day IS DISTINCT FROM order_day OR (is_suspended_until IS NOT NULL AND is_suspended_until <= now()));

  FOR current_order IN
    SELECT * FROM public.orders
    WHERE ready_at <= now() - interval '5 minutes'
      AND ready_at IS NOT NULL AND picked_up_at IS NULL
      AND status NOT IN ('annulee', 'livree', 'payee', 'cloturee')
      AND statut_preparation IS DISTINCT FROM 'livree'
      AND pickup_alert_level = 'normal'
    ORDER BY ready_at FOR UPDATE SKIP LOCKED
  LOOP
    UPDATE public.orders SET pickup_alert_level = 'warning_5m' WHERE id = current_order.id;
    INSERT INTO public.account_push_queue(event_source, event_id, token, owner_code, title, body, data)
    SELECT DISTINCT 'pickup', current_order.id::text || ':warning_5m', p.token, p.owner,
      'VIVIS — Retrait à effectuer',
      'La commande #' || current_order.ref || ' est prête au comptoir depuis 5 min. Dirigez-vous vers le restaurant.',
      jsonb_build_object('path', '/', 'orderId', current_order.id::text, 'notificationType', 'pickup_warning', 'notificationTag', 'pickup-5-' || current_order.id::text)
    FROM public.push_tokens p
    JOIN public.access_codes c ON c.code = p.owner AND c.role = 'livreur' AND c.active = true
    WHERE p.owner = current_order.driver_code
    ON CONFLICT (event_source, event_id, token) DO NOTHING;
    warning_count := warning_count + 1;
  END LOOP;

  FOR current_order IN
    SELECT * FROM public.orders
    WHERE ready_at <= now() - interval '8 minutes'
      AND ready_at IS NOT NULL AND picked_up_at IS NULL
      AND status NOT IN ('annulee', 'livree', 'payee', 'cloturee')
      AND statut_preparation IS DISTINCT FROM 'livree'
      AND pickup_alert_level IN ('normal', 'warning_5m')
    ORDER BY ready_at FOR UPDATE SKIP LOCKED
  LOOP
    UPDATE public.orders SET pickup_alert_level = 'critical_8m' WHERE id = current_order.id;
    IF current_order.driver_code IS NOT NULL THEN
      UPDATE public.access_codes
      SET daily_late_pickups = CASE WHEN daily_late_pickups_day IS DISTINCT FROM order_day THEN 1 ELSE daily_late_pickups + 1 END,
          daily_late_pickups_day = order_day,
          suspension_available_before = CASE WHEN (CASE WHEN daily_late_pickups_day IS DISTINCT FROM order_day THEN 1 ELSE daily_late_pickups + 1 END) >= 3
              AND is_suspended_until IS NULL THEN available ELSE suspension_available_before END,
          is_suspended_until = CASE WHEN (CASE WHEN daily_late_pickups_day IS DISTINCT FROM order_day THEN 1 ELSE daily_late_pickups + 1 END) >= 3
              THEN COALESCE(is_suspended_until, now() + interval '24 hours') ELSE is_suspended_until END,
          available = CASE WHEN (CASE WHEN daily_late_pickups_day IS DISTINCT FROM order_day THEN 1 ELSE daily_late_pickups + 1 END) >= 3 THEN false ELSE available END
      WHERE code = current_order.driver_code AND role = 'livreur'
      RETURNING daily_late_pickups INTO late_count;
    END IF;
    INSERT INTO public.account_push_queue(event_source, event_id, token, owner_code, title, body, data)
    SELECT DISTINCT 'pickup', current_order.id::text || ':critical_8m:' || p.owner, p.token, p.owner,
      'VIVIS — Retrait livreur en retard',
      'La commande #' || current_order.ref || ' attend au comptoir depuis plus de 8 minutes.',
      jsonb_build_object('path', '/', 'orderId', current_order.id::text, 'notificationType', 'pickup_critical', 'notificationTag', 'pickup-8-' || current_order.id::text)
    FROM public.push_tokens p
    LEFT JOIN public.access_codes c ON c.code = p.owner
    WHERE p.owner = current_order.driver_code
      OR p.owner = 'ADMIN'
      OR (c.role = 'ceo' AND c.active = true)
    ON CONFLICT (event_source, event_id, token) DO NOTHING;
    critical_count := critical_count + 1;
  END LOOP;

  FOR current_order IN
    SELECT * FROM public.orders
    WHERE ready_at <= now() - interval '12 minutes'
      AND ready_at IS NOT NULL AND picked_up_at IS NULL
      AND status NOT IN ('annulee', 'livree', 'payee', 'cloturee')
      AND pickup_alert_level = 'critical_8m'
      AND type_commande = 'restaurant'
    ORDER BY ready_at FOR UPDATE SKIP LOCKED
  LOOP
    SELECT r.latitude, r.longitude INTO restaurant_lat, restaurant_lng
    FROM public.restaurants r WHERE r.id = current_order.restaurant_id;
    SELECT lat, lng, updated_at INTO current_driver_lat, current_driver_lng, current_driver_location_at
    FROM public.driver_live_locations WHERE driver_code = current_order.driver_code;
    current_driver_lat := COALESCE(current_driver_lat, current_order.driver_lat);
    current_driver_lng := COALESCE(current_driver_lng, current_order.driver_lng);
    current_driver_location_at := COALESCE(current_driver_location_at, current_order.driver_location_updated_at);
    current_distance_m := NULL;
    IF restaurant_lat IS NOT NULL AND restaurant_lng IS NOT NULL AND current_driver_lat IS NOT NULL
       AND current_driver_location_at >= now() - interval '3 minutes' THEN
      current_distance_m := 6371000 * 2 * asin(sqrt(
        power(sin(radians((current_driver_lat - restaurant_lat) / 2)), 2)
        + cos(radians(restaurant_lat)) * cos(radians(current_driver_lat))
        * power(sin(radians((current_driver_lng - restaurant_lng) / 2)), 2)
      ));
    END IF;
    IF current_distance_m < 100 THEN CONTINUE; END IF;
    IF current_distance_m IS NOT NULL AND current_distance_m <= 300
       AND current_driver_location_at >= now() - interval '3 minutes' THEN CONTINUE; END IF;

    SELECT c.code, c.name, loc.lat, loc.lng, loc.updated_at,
      CASE WHEN loc.updated_at >= now() - interval '5 minutes' AND restaurant_lat IS NOT NULL AND loc.lat IS NOT NULL
        THEN 6371000 * 2 * asin(sqrt(power(sin(radians((loc.lat - restaurant_lat) / 2)), 2)
          + cos(radians(restaurant_lat)) * cos(radians(loc.lat)) * power(sin(radians((loc.lng - restaurant_lng) / 2)), 2)))
        ELSE NULL END AS distance_m
    INTO selected_driver
    FROM public.access_codes c
    LEFT JOIN public.driver_live_locations loc ON loc.driver_code = c.code
    WHERE c.role = 'livreur' AND c.active = true AND c.available = true
      AND (c.is_suspended_until IS NULL OR c.is_suspended_until <= now())
      AND c.code IS DISTINCT FROM current_order.driver_code
      AND NOT EXISTS (SELECT 1 FROM public.orders busy WHERE busy.driver_code = c.code
        AND busy.id <> current_order.id AND busy.status IN ('acceptee', 'en_preparation', 'prete', 'chauffeur_assigne', 'retiree', 'en_livraison'))
    ORDER BY CASE WHEN loc.updated_at >= now() - interval '5 minutes' AND loc.lat IS NOT NULL THEN 0 ELSE 1 END,
      distance_m NULLS LAST, c.created_at
    LIMIT 1 FOR UPDATE OF c SKIP LOCKED;
    IF NOT FOUND THEN CONTINUE; END IF;

    UPDATE public.orders SET
      driver_code = selected_driver.code,
      driver_name = selected_driver.name,
      status = CASE WHEN type_commande = 'restaurant' THEN 'chauffeur_assigne' ELSE status END,
      statut_preparation = CASE WHEN type_commande = 'restaurant' THEN 'chauffeur_assigne' ELSE statut_preparation END,
      accepted_at = now(), admin_assigned_at = now(), admin_assigned_by = 'PICKUP_SUPERVISION',
      reassignment_count = reassignment_count + 1, pickup_alert_level = 'reassigned'
    WHERE id = current_order.id AND picked_up_at IS NULL;
    IF NOT FOUND THEN CONTINUE; END IF;

    INSERT INTO public.account_push_queue(event_source, event_id, token, owner_code, title, body, data)
    SELECT DISTINCT 'pickup', current_order.id::text || ':reassigned', p.token, p.owner,
      'VIVIS — Mise à jour de la prise en charge',
      'Nous optimisons la prise en charge de votre commande pour une livraison rapide.',
      jsonb_build_object('path', '/', 'orderId', current_order.id::text, 'notificationType', 'pickup_reassigned', 'notificationTag', 'pickup-reassigned-' || current_order.id::text)
    FROM public.push_tokens p WHERE p.owner = current_order.client_code
    ON CONFLICT (event_source, event_id, token) DO NOTHING;
    reassigned_count := reassigned_count + 1;
  END LOOP;

  RETURN jsonb_build_object('warnings', warning_count, 'critical', critical_count, 'reassigned', reassigned_count);
END;
$$;
REVOKE ALL ON FUNCTION public.process_pickup_supervision() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.process_pickup_supervision() TO service_role;

CREATE OR REPLACE FUNCTION public.reassign_pickup_order(_order_id uuid, _driver_code text)
RETURNS TABLE (ref text, driver_name text)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  selected_code text := upper(trim(_driver_code));
  saved_order public.orders%ROWTYPE;
  selected_name text;
BEGIN
  SELECT * INTO saved_order FROM public.orders WHERE id = _order_id FOR UPDATE;
  IF NOT FOUND OR saved_order.ready_at IS NULL OR saved_order.picked_up_at IS NOT NULL
     OR saved_order.pickup_alert_level NOT IN ('critical_8m', 'reassigned') THEN
    RAISE EXCEPTION 'Cette commande ne peut plus être réattribuée';
  END IF;
  SELECT c.name INTO selected_name FROM public.access_codes c
  WHERE c.code = selected_code AND c.role = 'livreur' AND c.active = true AND c.available = true
    AND (c.is_suspended_until IS NULL OR c.is_suspended_until <= now())
    AND NOT EXISTS (SELECT 1 FROM public.orders busy WHERE busy.driver_code = c.code
      AND busy.id <> _order_id AND busy.status IN ('acceptee', 'en_preparation', 'prete', 'chauffeur_assigne', 'retiree', 'en_livraison'))
  FOR UPDATE SKIP LOCKED;
  IF NOT FOUND THEN RAISE EXCEPTION 'Livreur indisponible ou suspendu'; END IF;
  UPDATE public.orders o SET driver_code = selected_code, driver_name = selected_name,
    status = CASE WHEN o.type_commande = 'restaurant' THEN 'chauffeur_assigne' ELSE o.status END,
    statut_preparation = CASE WHEN o.type_commande = 'restaurant' THEN 'chauffeur_assigne' ELSE o.statut_preparation END,
    accepted_at = now(), admin_assigned_at = now(), admin_assigned_by = 'ADMIN_PICKUP',
    reassignment_count = o.reassignment_count + 1, pickup_alert_level = 'reassigned'
  WHERE o.id = _order_id AND o.picked_up_at IS NULL
  RETURNING o.ref, o.driver_name INTO ref, driver_name;
  IF NOT FOUND THEN RAISE EXCEPTION 'La commande a changé, actualisez la supervision'; END IF;
  INSERT INTO public.account_push_queue(event_source, event_id, token, owner_code, title, body, data)
  SELECT DISTINCT 'pickup', _order_id::text || ':manual-reassigned:' || p.token, p.token, p.owner,
    'VIVIS — Mise à jour de la prise en charge',
    'Nous optimisons la prise en charge de votre commande pour une livraison rapide.',
    jsonb_build_object('path', '/', 'orderId', _order_id::text, 'notificationType', 'pickup_reassigned', 'notificationTag', 'pickup-reassigned-' || _order_id::text)
  FROM public.push_tokens p WHERE p.owner = saved_order.client_code
  ON CONFLICT (event_source, event_id, token) DO NOTHING;
  RETURN NEXT;
END;
$$;
REVOKE ALL ON FUNCTION public.reassign_pickup_order(uuid, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.reassign_pickup_order(uuid, text) TO service_role;

CREATE OR REPLACE FUNCTION public.lift_driver_pickup_suspension(_driver_code text)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE selected_code text := upper(trim(_driver_code));
BEGIN
  UPDATE public.access_codes SET is_suspended_until = NULL,
    available = COALESCE(suspension_available_before, true), suspension_available_before = NULL
  WHERE code = selected_code AND role = 'livreur';
  RETURN FOUND;
END;
$$;
REVOKE ALL ON FUNCTION public.lift_driver_pickup_suspension(text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.lift_driver_pickup_suspension(text) TO service_role;

CREATE OR REPLACE FUNCTION public.set_driver_availability(
  _driver_code text,
  _available boolean
)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  selected_code text := upper(trim(_driver_code));
  saved_availability boolean;
BEGIN
  UPDATE public.access_codes
  SET available = _available,
      is_suspended_until = CASE WHEN is_suspended_until IS NOT NULL AND is_suspended_until <= now() THEN NULL ELSE is_suspended_until END,
      suspension_available_before = CASE WHEN is_suspended_until IS NOT NULL AND is_suspended_until <= now() THEN NULL ELSE suspension_available_before END
  WHERE code = selected_code AND role = 'livreur' AND active = true
    AND (_available = false OR is_suspended_until IS NULL OR is_suspended_until <= now())
  RETURNING available INTO saved_availability;
  IF NOT FOUND THEN RAISE EXCEPTION 'Code livreur invalide, inactif ou suspendu'; END IF;
  IF NOT _available THEN
    DELETE FROM public.driver_push_queue q USING public.push_tokens p
    WHERE p.token = q.token AND p.owner = selected_code
      AND q.target_driver_code IS NULL AND q.delivered_at IS NULL;
  END IF;
  RETURN saved_availability;
END;
$$;
REVOKE ALL ON FUNCTION public.set_driver_availability(text, boolean) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.set_driver_availability(text, boolean) TO service_role;

SELECT cron.unschedule(jobid) FROM cron.job WHERE jobname = 'vivis-pickup-supervision';
SELECT cron.schedule('vivis-pickup-supervision', '* * * * *', 'SELECT public.process_pickup_supervision();');

NOTIFY pgrst, 'reload schema';
COMMIT;
