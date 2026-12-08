CREATE TABLE IF NOT EXISTS public.support_settings (
  id smallint PRIMARY KEY CHECK (id = 1),
  whatsapp_enabled boolean NOT NULL DEFAULT false,
  whatsapp_number text NOT NULL DEFAULT '',
  whatsapp_greeting text NOT NULL DEFAULT 'Bonjour, j''ai besoin d''aide concernant ma commande.',
  updated_at timestamptz NOT NULL DEFAULT now(),
  updated_by text NOT NULL DEFAULT 'SYSTEM'
);

INSERT INTO public.support_settings (id)
VALUES (1)
ON CONFLICT (id) DO NOTHING;

ALTER TABLE public.support_settings ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.support_settings FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT, UPDATE ON TABLE public.support_settings TO service_role;

NOTIFY pgrst, 'reload schema';
