ALTER TABLE public.orders ADD COLUMN IF NOT EXISTS alerted_at timestamptz;
CREATE TABLE public.push_tokens (
  token text PRIMARY KEY,
  owner text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT ALL ON public.push_tokens TO service_role;
ALTER TABLE public.push_tokens ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Service manages push tokens" ON public.push_tokens FOR ALL TO service_role USING (true) WITH CHECK (true);
CREATE INDEX push_tokens_owner_idx ON public.push_tokens(owner);