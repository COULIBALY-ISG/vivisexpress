ALTER TABLE public.restaurants
  ADD COLUMN IF NOT EXISTS categorie_restaurant text;

ALTER TABLE public.restaurants
  DROP CONSTRAINT IF EXISTS restaurants_categorie_restaurant_check;

ALTER TABLE public.restaurants
  ADD CONSTRAINT restaurants_categorie_restaurant_check
  CHECK (
    categorie_restaurant IS NULL
    OR categorie_restaurant IN ('fast_food', 'choukouya_braises', 'garbadromes', 'grillades', 'maquis')
  );

CREATE INDEX IF NOT EXISTS restaurants_category_status_idx
  ON public.restaurants (categorie_restaurant, statut, nom);

NOTIFY pgrst, 'reload schema';
