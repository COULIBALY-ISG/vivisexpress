BEGIN;

CREATE TABLE IF NOT EXISTS public.account_push_queue (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  event_source text NOT NULL CHECK (event_source IN ('order', 'supplier_stock', 'unaccepted_order')),
  event_id text NOT NULL,
  token text NOT NULL,
  owner_code text NOT NULL,
  title text NOT NULL,
  body text NOT NULL,
  data jsonb NOT NULL DEFAULT '{}'::jsonb,
  attempts integer NOT NULL DEFAULT 0 CHECK (attempts >= 0),
  next_attempt_at timestamptz NOT NULL DEFAULT now(),
  lease_until timestamptz,
  delivered_at timestamptz,
  last_error text,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (event_source, event_id, token)
);

CREATE INDEX IF NOT EXISTS account_push_due_idx
  ON public.account_push_queue (next_attempt_at, created_at)
  WHERE delivered_at IS NULL;

ALTER TABLE public.account_push_queue ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.account_push_queue FROM PUBLIC, anon, authenticated;
GRANT ALL ON TABLE public.account_push_queue TO service_role;
DROP POLICY IF EXISTS "Service manages account push queue" ON public.account_push_queue;
CREATE POLICY "Service manages account push queue" ON public.account_push_queue
  FOR ALL TO service_role USING (true) WITH CHECK (true);

CREATE TABLE IF NOT EXISTS public.notification_read_state (
  owner_code text PRIMARY KEY,
  order_event_id bigint NOT NULL DEFAULT 0 CHECK (order_event_id >= 0),
  stock_event_id bigint NOT NULL DEFAULT 0 CHECK (stock_event_id >= 0),
  updated_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.notification_read_state ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.notification_read_state FROM PUBLIC, anon, authenticated;
GRANT ALL ON TABLE public.notification_read_state TO service_role;
DROP POLICY IF EXISTS "Service manages notification read state" ON public.notification_read_state;
CREATE POLICY "Service manages notification read state" ON public.notification_read_state
  FOR ALL TO service_role USING (true) WITH CHECK (true);

CREATE OR REPLACE FUNCTION public.mark_notifications_read(
  _owner_code text,
  _order_event_id bigint,
  _stock_event_id bigint
)
RETURNS public.notification_read_state
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE saved public.notification_read_state%ROWTYPE;
BEGIN
  INSERT INTO public.notification_read_state (owner_code, order_event_id, stock_event_id, updated_at)
  VALUES (upper(trim(_owner_code)), GREATEST(0, _order_event_id), GREATEST(0, _stock_event_id), now())
  ON CONFLICT (owner_code) DO UPDATE SET
    order_event_id = GREATEST(public.notification_read_state.order_event_id, EXCLUDED.order_event_id),
    stock_event_id = GREATEST(public.notification_read_state.stock_event_id, EXCLUDED.stock_event_id),
    updated_at = now()
  RETURNING * INTO saved;
  RETURN saved;
END;
$$;

REVOKE ALL ON FUNCTION public.mark_notifications_read(text, bigint, bigint) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.mark_notifications_read(text, bigint, bigint) TO service_role;

CREATE OR REPLACE FUNCTION public.enqueue_order_event_push()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  title_text text;
  body_text text;
BEGIN
  title_text := CASE
    WHEN NEW.event_type = 'created' AND NEW.kind = 'bon' THEN 'VIVIS — Bon de commande reçu'
    WHEN NEW.event_type = 'created' THEN 'VIVIS — Nouvelle commande'
    ELSE 'VIVIS — Mise à jour de commande'
  END;
  body_text := left('Commande ' || NEW.order_ref || ' · ' || NEW.client_name, 220);

  INSERT INTO public.account_push_queue (
    event_source, event_id, token, owner_code, title, body, data
  )
  SELECT DISTINCT
    'order', NEW.id::text, p.token, p.owner, title_text, body_text,
    jsonb_build_object(
      'path', '/',
      'orderId', NEW.order_id::text,
      'eventId', NEW.id::text,
      'notificationTag', 'order-event-' || NEW.id::text,
      'notificationType', 'order'
    )
  FROM public.push_tokens p
  LEFT JOIN public.access_codes c ON c.code = p.owner
  WHERE (p.owner = 'ADMIN' OR c.active = true)
    AND (
      p.owner = 'ADMIN'
      OR p.owner = NEW.client_code
      OR (p.owner = NEW.driver_code AND NOT (
        NEW.event_type = 'updated'
        AND NEW.status IN ('acceptee', 'chauffeur_assigne')
        AND NEW.previous_status IS DISTINCT FROM NEW.status
      ))
      OR (NEW.restaurant_id IS NOT NULL AND c.restaurant_id = NEW.restaurant_id
        AND c.role IN ('restaurant', 'restaurateur', 'restaurateur_equipe'))
      OR (NEW.kind = 'bon' AND c.role IN ('distributeur', 'fournisseur'))
    )
  ON CONFLICT (event_source, event_id, token) DO NOTHING;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS admin_order_event_enqueue_push ON public.admin_order_events;
CREATE TRIGGER admin_order_event_enqueue_push
AFTER INSERT ON public.admin_order_events
FOR EACH ROW EXECUTE FUNCTION public.enqueue_order_event_push();
REVOKE ALL ON FUNCTION public.enqueue_order_event_push() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.enqueue_order_event_push() TO service_role;

CREATE OR REPLACE FUNCTION public.enqueue_supplier_stock_push()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  title_text text;
  body_text text;
BEGIN
  title_text := CASE WHEN NEW.event_type = 'low_stock'
    THEN 'VIVIS — Stock fournisseur bas'
    ELSE 'VIVIS — Stock réapprovisionné' END;
  body_text := left(NEW.product_id || ' · ' || NEW.quantity::text || ' unités disponibles', 220);

  INSERT INTO public.account_push_queue (
    event_source, event_id, token, owner_code, title, body, data
  )
  SELECT DISTINCT
    'supplier_stock', NEW.id::text, p.token, p.owner, title_text, body_text,
    jsonb_build_object(
      'path', '/',
      'eventId', NEW.id::text,
      'notificationTag', 'stock-event-' || NEW.id::text,
      'notificationType', 'supplier_stock'
    )
  FROM public.push_tokens p
  JOIN public.access_codes c ON c.code = p.owner AND c.active = true AND c.role = 'fournisseur'
  WHERE NEW.depot_id = 'd2'
  ON CONFLICT (event_source, event_id, token) DO NOTHING;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS supplier_stock_event_enqueue_push ON public.supplier_stock_events;
CREATE TRIGGER supplier_stock_event_enqueue_push
AFTER INSERT ON public.supplier_stock_events
FOR EACH ROW EXECUTE FUNCTION public.enqueue_supplier_stock_push();
REVOKE ALL ON FUNCTION public.enqueue_supplier_stock_push() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.enqueue_supplier_stock_push() TO service_role;

CREATE OR REPLACE FUNCTION public.enqueue_unaccepted_order_push()
RETURNS integer
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE queued_count integer;
BEGIN
  WITH candidates AS (
    UPDATE public.orders
    SET alerted_at = now()
    WHERE status = 'nouvelle'
      AND alerted_at IS NULL
      AND created_at < now() - interval '3 minutes'
    RETURNING id, ref, client_name, restaurant_id
  ), queued AS (
    INSERT INTO public.account_push_queue (
      event_source, event_id, token, owner_code, title, body, data
    )
    SELECT DISTINCT
      'unaccepted_order', o.id::text, p.token, p.owner,
      'VIVIS — Commande sans livreur',
      left('La commande ' || o.ref || ' de ' || o.client_name || ' n’a été acceptée par aucun livreur depuis 3 minutes.', 220),
      jsonb_build_object(
        'path', '/',
        'orderId', o.id::text,
        'notificationTag', 'unaccepted-' || o.id::text,
        'notificationType', 'unaccepted_order'
      )
    FROM candidates o
    CROSS JOIN public.push_tokens p
    LEFT JOIN public.access_codes c ON c.code = p.owner
    WHERE (p.owner = 'ADMIN' OR c.active = true)
      AND (p.owner = 'ADMIN' OR (o.restaurant_id IS NOT NULL
        AND c.restaurant_id = o.restaurant_id
        AND c.role IN ('restaurant', 'restaurateur', 'restaurateur_equipe')))
    ON CONFLICT (event_source, event_id, token) DO NOTHING
    RETURNING 1
  )
  SELECT count(*)::integer INTO queued_count FROM queued;
  RETURN COALESCE(queued_count, 0);
END;
$$;

REVOKE ALL ON FUNCTION public.enqueue_unaccepted_order_push() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.enqueue_unaccepted_order_push() TO service_role;

CREATE OR REPLACE FUNCTION public.claim_account_push()
RETURNS SETOF public.account_push_queue
LANGUAGE sql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
  UPDATE public.account_push_queue q
  SET lease_until = now() + interval '2 minutes',
      attempts = q.attempts + 1
  WHERE q.id IN (
    SELECT p.id
    FROM public.account_push_queue p
    WHERE p.delivered_at IS NULL
      AND p.next_attempt_at <= now()
      AND (p.lease_until IS NULL OR p.lease_until <= now())
    ORDER BY p.next_attempt_at, p.created_at
    LIMIT 100
    FOR UPDATE OF p SKIP LOCKED
  )
  RETURNING q.*;
$$;

REVOKE ALL ON FUNCTION public.claim_account_push() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.claim_account_push() TO service_role;

NOTIFY pgrst, 'reload schema';
COMMIT;
