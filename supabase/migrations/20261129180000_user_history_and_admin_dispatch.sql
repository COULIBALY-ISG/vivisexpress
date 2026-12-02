ALTER TABLE public.orders
  ADD COLUMN IF NOT EXISTS admin_assigned_at timestamptz,
  ADD COLUMN IF NOT EXISTS admin_assigned_by text;

ALTER TABLE public.driver_push_queue
  ADD COLUMN IF NOT EXISTS target_driver_code text;

CREATE TABLE IF NOT EXISTS public.order_history_actions (
  order_id uuid NOT NULL REFERENCES public.orders(id) ON DELETE CASCADE,
  access_code text NOT NULL,
  action text NOT NULL CHECK (action IN ('active', 'archived', 'deleted')),
  updated_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (order_id, access_code)
);

CREATE INDEX IF NOT EXISTS order_history_actions_code_updated_idx
  ON public.order_history_actions(access_code, updated_at DESC);

ALTER TABLE public.order_history_actions ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.order_history_actions FROM PUBLIC, anon, authenticated;
GRANT ALL ON TABLE public.order_history_actions TO service_role;

DROP POLICY IF EXISTS "Service manages order history actions" ON public.order_history_actions;
CREATE POLICY "Service manages order history actions"
  ON public.order_history_actions FOR ALL TO service_role
  USING (true) WITH CHECK (true);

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
    WHERE c.role = 'livreur' AND c.active = true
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
    WHERE c.code = NEW.driver_code AND c.role = 'livreur' AND c.active = true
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
        (o.status = 'nouvelle' AND p.target_driver_code IS NULL)
        OR (
          o.status IN ('acceptee', 'chauffeur_assigne')
          AND p.target_driver_code = o.driver_code
        )
      )
      AND (_ref IS NULL OR p.ref = _ref)
    ORDER BY p.next_attempt_at
    LIMIT 50
    FOR UPDATE OF p SKIP LOCKED
  )
  RETURNING q.*;
$$;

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
  WHERE code = selected_code AND role = 'livreur' AND active = true;
  IF NOT FOUND THEN RAISE EXCEPTION 'Livreur introuvable ou inactif'; END IF;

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
