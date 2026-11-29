ALTER TABLE public.orders ADD COLUMN rating integer, ADD COLUMN review text, ADD COLUMN rated_at timestamptz;
CREATE TABLE public.order_refusals (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  order_id uuid NOT NULL,
  driver_code text NOT NULL,
  driver_name text NOT NULL,
  reason text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT ALL ON public.order_refusals TO service_role;
ALTER TABLE public.order_refusals ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Service manages refusals" ON public.order_refusals FOR ALL TO service_role USING (true) WITH CHECK (true);
CREATE INDEX order_refusals_order_idx ON public.order_refusals(order_id);