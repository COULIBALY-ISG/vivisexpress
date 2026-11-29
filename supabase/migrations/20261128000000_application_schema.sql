CREATE TABLE IF NOT EXISTS public.access_codes (
  code text PRIMARY KEY,
  role text NOT NULL CHECK (role IN ('distributeur', 'fournisseur', 'livreur', 'client', 'restaurant', 'particulier')),
  name text NOT NULL,
  active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.catalog_products (
  id text PRIMARY KEY DEFAULT gen_random_uuid()::text,
  name text NOT NULL,
  price integer NOT NULL CHECK (price >= 0),
  unit text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.depot_stock (
  depot_id text NOT NULL CHECK (depot_id IN ('d1', 'd2', 'd3')),
  product_id text NOT NULL,
  quantity integer NOT NULL DEFAULT 0 CHECK (quantity >= 0),
  updated_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (depot_id, product_id)
);

CREATE TABLE IF NOT EXISTS public.orders (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  ref text NOT NULL UNIQUE,
  client_code text NOT NULL,
  client_name text NOT NULL,
  driver_code text,
  driver_name text,
  status text NOT NULL DEFAULT 'nouvelle',
  kind text NOT NULL DEFAULT 'repas',
  mode text NOT NULL DEFAULT 'bloquee',
  description text,
  lines jsonb NOT NULL DEFAULT '[]'::jsonb,
  goods integer NOT NULL DEFAULT 0,
  fee integer NOT NULL DEFAULT 0,
  address text,
  lat double precision,
  lng double precision,
  pickup_address text,
  pickup_contact text,
  delivery_contact text,
  accepted_at timestamptz,
  paid_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  alerted_at timestamptz,
  rating smallint CHECK (rating BETWEEN 1 AND 5),
  review text,
  rated_at timestamptz
);

CREATE TABLE IF NOT EXISTS public.order_refusals (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  order_id uuid NOT NULL,
  driver_code text NOT NULL,
  driver_name text NOT NULL,
  reason text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.push_tokens (
  token text PRIMARY KEY,
  owner text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.driver_push_queue (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  order_id uuid NOT NULL REFERENCES public.orders(id) ON DELETE CASCADE,
  token text NOT NULL,
  ref text NOT NULL,
  client_name text NOT NULL,
  fee integer NOT NULL,
  attempts integer NOT NULL DEFAULT 0,
  next_attempt_at timestamptz NOT NULL DEFAULT now(),
  delivered_at timestamptz,
  UNIQUE (order_id, token)
);

CREATE INDEX IF NOT EXISTS access_codes_role_idx ON public.access_codes(role);
CREATE INDEX IF NOT EXISTS catalog_products_created_at_idx ON public.catalog_products(created_at);
CREATE INDEX IF NOT EXISTS orders_created_at_idx ON public.orders(created_at DESC);
CREATE INDEX IF NOT EXISTS orders_client_status_idx ON public.orders(client_code, status);
CREATE INDEX IF NOT EXISTS orders_driver_status_idx ON public.orders(driver_code, status);
CREATE INDEX IF NOT EXISTS order_refusals_order_idx ON public.order_refusals(order_id);
CREATE INDEX IF NOT EXISTS push_tokens_owner_idx ON public.push_tokens(owner);
CREATE INDEX IF NOT EXISTS driver_push_due ON public.driver_push_queue(next_attempt_at) WHERE delivered_at IS NULL;

GRANT USAGE ON SCHEMA public TO service_role;

REVOKE ALL ON TABLE public.access_codes, public.catalog_products, public.depot_stock, public.orders,
  public.order_refusals, public.push_tokens, public.driver_push_queue FROM PUBLIC, anon, authenticated;
GRANT ALL ON TABLE public.access_codes, public.catalog_products, public.depot_stock, public.orders,
  public.order_refusals, public.push_tokens, public.driver_push_queue TO service_role;

ALTER TABLE public.access_codes ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.catalog_products ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.depot_stock ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.orders ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.order_refusals ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.push_tokens ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.driver_push_queue ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Service manages access codes" ON public.access_codes;
CREATE POLICY "Service manages access codes" ON public.access_codes FOR ALL TO service_role USING (true) WITH CHECK (true);
DROP POLICY IF EXISTS "Service manages catalog products" ON public.catalog_products;
CREATE POLICY "Service manages catalog products" ON public.catalog_products FOR ALL TO service_role USING (true) WITH CHECK (true);
DROP POLICY IF EXISTS "Service manages depot stock" ON public.depot_stock;
CREATE POLICY "Service manages depot stock" ON public.depot_stock FOR ALL TO service_role USING (true) WITH CHECK (true);
DROP POLICY IF EXISTS "Service manages orders" ON public.orders;
CREATE POLICY "Service manages orders" ON public.orders FOR ALL TO service_role USING (true) WITH CHECK (true);
DROP POLICY IF EXISTS "Service manages order refusals" ON public.order_refusals;
CREATE POLICY "Service manages order refusals" ON public.order_refusals FOR ALL TO service_role USING (true) WITH CHECK (true);
DROP POLICY IF EXISTS "Service manages push tokens" ON public.push_tokens;
CREATE POLICY "Service manages push tokens" ON public.push_tokens FOR ALL TO service_role USING (true) WITH CHECK (true);
DROP POLICY IF EXISTS "Service manages driver push queue" ON public.driver_push_queue;
CREATE POLICY "Service manages driver push queue" ON public.driver_push_queue FOR ALL TO service_role USING (true) WITH CHECK (true);

CREATE OR REPLACE FUNCTION public.enqueue_driver_push()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
BEGIN
  IF NEW.status = 'nouvelle' AND (TG_OP = 'INSERT' OR OLD.status IS DISTINCT FROM NEW.status) THEN
    INSERT INTO public.driver_push_queue(order_id, token, ref, client_name, fee)
    SELECT NEW.id, p.token, NEW.ref, NEW.client_name, NEW.fee
    FROM public.push_tokens p
    JOIN public.access_codes c ON c.code = p.owner
    WHERE c.role = 'livreur' AND c.active = true
    ON CONFLICT (order_id, token) DO NOTHING;
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS orders_driver_push ON public.orders;
CREATE TRIGGER orders_driver_push
AFTER INSERT OR UPDATE OF status ON public.orders
FOR EACH ROW EXECUTE FUNCTION public.enqueue_driver_push();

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
      AND o.status = 'nouvelle'
      AND (_ref IS NULL OR p.ref = _ref)
    ORDER BY p.next_attempt_at
    LIMIT 50
    FOR UPDATE OF p SKIP LOCKED
  )
  RETURNING q.*;
$$;

REVOKE ALL ON FUNCTION public.enqueue_driver_push() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.claim_driver_push(text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.claim_driver_push(text) TO service_role;
