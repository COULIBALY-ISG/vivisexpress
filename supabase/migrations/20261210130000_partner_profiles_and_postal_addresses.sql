ALTER TABLE public.access_codes
  ADD COLUMN IF NOT EXISTS postal_address text,
  ADD COLUMN IF NOT EXISTS business_category text,
  ADD COLUMN IF NOT EXISTS business_specialty text,
  ADD COLUMN IF NOT EXISTS business_name text,
  ADD COLUMN IF NOT EXISTS manager_name text;

ALTER TABLE public.restaurants
  ADD COLUMN IF NOT EXISTS postal_address text,
  ADD COLUMN IF NOT EXISTS business_category text,
  ADD COLUMN IF NOT EXISTS business_specialty text,
  ADD COLUMN IF NOT EXISTS business_name text,
  ADD COLUMN IF NOT EXISTS manager_name text;

ALTER TABLE public.access_codes
  DROP CONSTRAINT IF EXISTS access_codes_business_category_check,
  ADD CONSTRAINT access_codes_business_category_check
    CHECK (business_category IS NULL OR business_category IN (
      'grillades_braises',
      'restauration_locale',
      'restauration_rapide',
      'patisserie_glaces_boissons',
      'courses_alimentation'
    )),
  DROP CONSTRAINT IF EXISTS access_codes_business_specialty_check,
  ADD CONSTRAINT access_codes_business_specialty_check
    CHECK (business_specialty IS NULL OR business_specialty IN (
      'choukouya_braisseries', 'poulet_braise_alloco', 'poissons_braises',
      'maquis_restaurants', 'garbadromes', 'kiosques', 'salon_the_cafeterias',
      'burgers', 'tacos_chawarmas', 'pizzerias', 'rotisseries',
      'boulangeries_patisseries', 'glaciers_jus_naturels', 'depots_boissons_caves',
      'supermarches_superettes', 'boucheries_poissonneries', 'fruits_legumes'
    )),
  DROP CONSTRAINT IF EXISTS access_codes_business_pair_check,
  ADD CONSTRAINT access_codes_business_pair_check
    CHECK (
      (business_category IS NULL AND business_specialty IS NULL)
      OR (
        business_category IS NOT NULL AND business_specialty IS NOT NULL AND (
          (business_category = 'grillades_braises' AND business_specialty IN ('choukouya_braisseries', 'poulet_braise_alloco', 'poissons_braises'))
          OR (business_category = 'restauration_locale' AND business_specialty IN ('maquis_restaurants', 'garbadromes', 'kiosques', 'salon_the_cafeterias'))
          OR (business_category = 'restauration_rapide' AND business_specialty IN ('burgers', 'tacos_chawarmas', 'pizzerias', 'rotisseries'))
          OR (business_category = 'patisserie_glaces_boissons' AND business_specialty IN ('boulangeries_patisseries', 'glaciers_jus_naturels', 'depots_boissons_caves'))
          OR (business_category = 'courses_alimentation' AND business_specialty IN ('supermarches_superettes', 'boucheries_poissonneries', 'fruits_legumes'))
        )
      )
    );

ALTER TABLE public.restaurants
  DROP CONSTRAINT IF EXISTS restaurants_business_category_check,
  ADD CONSTRAINT restaurants_business_category_check
    CHECK (business_category IS NULL OR business_category IN (
      'grillades_braises',
      'restauration_locale',
      'restauration_rapide',
      'patisserie_glaces_boissons',
      'courses_alimentation'
    )),
  DROP CONSTRAINT IF EXISTS restaurants_business_specialty_check,
  ADD CONSTRAINT restaurants_business_specialty_check
    CHECK (business_specialty IS NULL OR business_specialty IN (
      'choukouya_braisseries', 'poulet_braise_alloco', 'poissons_braises',
      'maquis_restaurants', 'garbadromes', 'kiosques', 'salon_the_cafeterias',
      'burgers', 'tacos_chawarmas', 'pizzerias', 'rotisseries',
      'boulangeries_patisseries', 'glaciers_jus_naturels', 'depots_boissons_caves',
      'supermarches_superettes', 'boucheries_poissonneries', 'fruits_legumes'
    )),
  DROP CONSTRAINT IF EXISTS restaurants_business_pair_check,
  ADD CONSTRAINT restaurants_business_pair_check
    CHECK (
      (business_category IS NULL AND business_specialty IS NULL)
      OR (
        business_category IS NOT NULL AND business_specialty IS NOT NULL AND (
          (business_category = 'grillades_braises' AND business_specialty IN ('choukouya_braisseries', 'poulet_braise_alloco', 'poissons_braises'))
          OR (business_category = 'restauration_locale' AND business_specialty IN ('maquis_restaurants', 'garbadromes', 'kiosques', 'salon_the_cafeterias'))
          OR (business_category = 'restauration_rapide' AND business_specialty IN ('burgers', 'tacos_chawarmas', 'pizzerias', 'rotisseries'))
          OR (business_category = 'patisserie_glaces_boissons' AND business_specialty IN ('boulangeries_patisseries', 'glaciers_jus_naturels', 'depots_boissons_caves'))
          OR (business_category = 'courses_alimentation' AND business_specialty IN ('supermarches_superettes', 'boucheries_poissonneries', 'fruits_legumes'))
        )
      )
    );

CREATE INDEX IF NOT EXISTS restaurants_business_category_status_idx
  ON public.restaurants (business_category, business_specialty, statut, nom);

NOTIFY pgrst, 'reload schema';
