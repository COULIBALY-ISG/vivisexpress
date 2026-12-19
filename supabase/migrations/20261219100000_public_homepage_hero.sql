CREATE TABLE IF NOT EXISTS public.homepage_hero_settings (
  id smallint PRIMARY KEY CHECK (id = 1),
  eyebrow text NOT NULL DEFAULT 'VIVIS · Korhogo',
  headline text NOT NULL DEFAULT 'Tout devant votre porte.',
  description text NOT NULL DEFAULT 'Découvrez les restaurants et les services VIVIS à Korhogo. Explorez librement, sans créer de compte ni vous connecter.',
  availability_text text NOT NULL DEFAULT 'Service tout-en-un disponible 7 jours sur 7, jusqu’à 23 h.',
  primary_cta_label text NOT NULL DEFAULT 'Découvrir les restaurants',
  secondary_cta_label text NOT NULL DEFAULT 'Créer mon compte',
  image_badge text NOT NULL DEFAULT 'Pause gourmande',
  image_urls text[] NOT NULL DEFAULT ARRAY['/burger.jpeg', '/tacos-crispy.jpeg', '/poulet-pane.jpeg', '/steak-cuit.jpeg'],
  updated_at timestamptz NOT NULL DEFAULT now(),
  updated_by text NOT NULL DEFAULT 'SYSTEM'
);

INSERT INTO public.homepage_hero_settings (id)
VALUES (1)
ON CONFLICT (id) DO NOTHING;

ALTER TABLE public.homepage_hero_settings ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.homepage_hero_settings FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT, UPDATE ON TABLE public.homepage_hero_settings TO service_role;

INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES ('homepage_hero_images', 'homepage_hero_images', true, 8388608, ARRAY['image/jpeg', 'image/png', 'image/webp'])
ON CONFLICT (id) DO UPDATE SET
  public = EXCLUDED.public,
  file_size_limit = EXCLUDED.file_size_limit,
  allowed_mime_types = EXCLUDED.allowed_mime_types;

NOTIFY pgrst, 'reload schema';
