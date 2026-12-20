CREATE TABLE IF NOT EXISTS public.app_user_presence (
  session_id uuid NOT NULL,
  user_code text NOT NULL,
  role text NOT NULL,
  last_seen_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (session_id, user_code)
);

CREATE INDEX IF NOT EXISTS app_user_presence_last_seen_at_idx
  ON public.app_user_presence (last_seen_at);

ALTER TABLE public.app_user_presence ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.app_user_presence FROM PUBLIC, anon, authenticated;
GRANT ALL ON TABLE public.app_user_presence TO service_role;
DROP POLICY IF EXISTS "Service manages app user presence" ON public.app_user_presence;
CREATE POLICY "Service manages app user presence" ON public.app_user_presence
  FOR ALL TO service_role USING (true) WITH CHECK (true);
