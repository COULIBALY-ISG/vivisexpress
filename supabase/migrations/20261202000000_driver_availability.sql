ALTER TABLE public.access_codes
  ADD COLUMN IF NOT EXISTS available boolean NOT NULL DEFAULT true;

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
  SET available = _available
  WHERE code = selected_code
    AND role = 'livreur'
    AND active = true
  RETURNING available INTO saved_availability;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Code livreur invalide ou inactif';
  END IF;

  IF NOT _available THEN
    DELETE FROM public.driver_push_queue q
    USING public.push_tokens p
    WHERE p.token = q.token
      AND p.owner = selected_code
      AND q.target_driver_code IS NULL
      AND q.delivered_at IS NULL;
  END IF;

  RETURN saved_availability;
END;
$$;

REVOKE ALL ON FUNCTION public.set_driver_availability(text, boolean) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.set_driver_availability(text, boolean) TO service_role;

CREATE OR REPLACE FUNCTION public.enqueue_driver_push()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
BEGIN
  IF NEW.status = 'nouvelle'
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

CREATE OR REPLACE FUNCTION public.claim_driver_push(_ref text DEFAULT NULL)
RETURNS SETOF public.driver_push_queue
LANGUAGE sql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
  UPDATE public.driver_push_queue q
  SET next_attempt_at = now() + interval '2 minutes',
      attempts = q.attempts + 1
  WHERE q.id IN (
    SELECT p.id
    FROM public.driver_push_queue p
    JOIN public.orders o ON o.id = p.order_id
    WHERE p.delivered_at IS NULL
      AND p.next_attempt_at <= now()
      AND (
        (
          o.status = 'nouvelle'
          AND p.target_driver_code IS NULL
          AND EXISTS (
            SELECT 1
            FROM public.push_tokens t
            JOIN public.access_codes c ON c.code = t.owner
            WHERE t.token = p.token
              AND c.role = 'livreur'
              AND c.active = true
              AND c.available = true
          )
        )
        OR (
          o.status IN ('acceptee', 'chauffeur_assigne')
          AND p.target_driver_code = o.driver_code
          AND EXISTS (
            SELECT 1
            FROM public.push_tokens t
            JOIN public.access_codes c ON c.code = t.owner
            WHERE t.token = p.token
              AND c.code = p.target_driver_code
              AND c.role = 'livreur'
              AND c.active = true
          )
        )
      )
      AND (_ref IS NULL OR p.ref = _ref)
    ORDER BY p.next_attempt_at
    LIMIT 50
    FOR UPDATE OF p SKIP LOCKED
  )
  RETURNING q.*;
$$;

REVOKE ALL ON FUNCTION public.claim_driver_push(text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.claim_driver_push(text) TO service_role;

CREATE OR REPLACE FUNCTION public.assign_order_to_driver(
  _order_id uuid,
  _driver_code text
)
RETURNS TABLE (ref text, driver_name text)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  current_order public.orders%ROWTYPE;
  selected_code text := upper(trim(_driver_code));
  selected_name text;
  assigned_status text;
BEGIN
  SELECT name INTO selected_name
  FROM public.access_codes
  WHERE code = selected_code
    AND role = 'livreur'
    AND active = true
    AND available = true
  FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Livreur introuvable, inactif ou indisponible'; END IF;

  SELECT * INTO current_order
  FROM public.orders
  WHERE id = _order_id
  FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Commande introuvable'; END IF;
  IF current_order.status <> 'nouvelle' OR current_order.driver_code IS NOT NULL THEN
    RAISE EXCEPTION 'Cette course a déjà été prise ou attribuée';
  END IF;
  IF current_order.created_at > now() - interval '3 minutes' THEN
    RAISE EXCEPTION 'Cette course doit attendre trois minutes avant attribution';
  END IF;

  assigned_status := CASE
    WHEN current_order.type_commande = 'restaurant' OR current_order.kind = 'restaurant'
      THEN 'chauffeur_assigne'
    ELSE 'acceptee'
  END;

  RETURN QUERY
  UPDATE public.orders o
  SET status = assigned_status,
      statut_preparation = CASE
        WHEN assigned_status = 'chauffeur_assigne' THEN 'chauffeur_assigne'
        ELSE o.statut_preparation
      END,
      driver_code = selected_code,
      driver_name = selected_name,
      accepted_at = now(),
      admin_assigned_at = now(),
      admin_assigned_by = 'ADMIN'
  WHERE o.id = current_order.id
    AND o.status = 'nouvelle'
    AND o.driver_code IS NULL
  RETURNING o.ref, o.driver_name;
  IF NOT FOUND THEN RAISE EXCEPTION 'La course a changé, actualisez la liste'; END IF;
END;
$$;

REVOKE ALL ON FUNCTION public.assign_order_to_driver(uuid, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.assign_order_to_driver(uuid, text) TO service_role;

CREATE OR REPLACE FUNCTION public.accept_order_as_driver(
  _order_id uuid,
  _driver_code text
)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  selected_code text := upper(trim(_driver_code));
  selected_name text;
  current_order public.orders%ROWTYPE;
BEGIN
  SELECT name INTO selected_name
  FROM public.access_codes
  WHERE code = selected_code
    AND role = 'livreur'
    AND active = true
    AND available = true
  FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Livreur introuvable, inactif ou indisponible'; END IF;

  SELECT * INTO current_order
  FROM public.orders
  WHERE id = _order_id AND status = 'nouvelle'
  FOR UPDATE;
  IF NOT FOUND THEN RETURN false; END IF;

  UPDATE public.orders
  SET status = CASE WHEN kind = 'restaurant' THEN 'chauffeur_assigne' ELSE 'acceptee' END,
      statut_preparation = CASE
        WHEN kind = 'restaurant' THEN 'chauffeur_assigne'
        ELSE statut_preparation
      END,
      driver_code = selected_code,
      driver_name = selected_name,
      accepted_at = now()
  WHERE id = current_order.id
    AND status = 'nouvelle';
  RETURN FOUND;
END;
$$;

REVOKE ALL ON FUNCTION public.accept_order_as_driver(uuid, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.accept_order_as_driver(uuid, text) TO service_role;
