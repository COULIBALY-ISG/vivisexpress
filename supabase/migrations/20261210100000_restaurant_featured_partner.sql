ALTER TABLE public.restaurants
  ADD COLUMN IF NOT EXISTS partenaire boolean NOT NULL DEFAULT false;

CREATE INDEX IF NOT EXISTS restaurants_partner_status_idx
  ON public.restaurants (partenaire, statut, nom);

NOTIFY pgrst, 'reload schema';
