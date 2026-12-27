-- Keep the curated category/specialty pairs while allowing a partner to enter
-- a new specialty as plain text for the selected category.
ALTER TABLE public.access_codes
  DROP CONSTRAINT IF EXISTS access_codes_business_specialty_check,
  ADD CONSTRAINT access_codes_business_specialty_check
    CHECK (
      business_specialty IS NULL
      OR char_length(btrim(business_specialty)) BETWEEN 2 AND 100
    ),
  DROP CONSTRAINT IF EXISTS access_codes_business_pair_check,
  ADD CONSTRAINT access_codes_business_pair_check
    CHECK (
      (business_category IS NULL AND business_specialty IS NULL)
      OR (
        business_category IS NOT NULL
        AND business_specialty IS NOT NULL
        AND (
          (business_category = 'grillades_braises' AND business_specialty IN (
            'choukouya_braisseries', 'poulet_braise_alloco', 'poissons_braises',
            'brochettes_grillees', 'mechoui_grillades_mixtes'
          ))
          OR (business_category = 'restauration_locale' AND business_specialty IN (
            'maquis_restaurants', 'garbadromes', 'kiosques', 'salon_the_cafeterias',
            'attieke_poisson', 'foutou_sauces', 'placali_sauces', 'riz_plats_sauce', 'alloco_banane'
          ))
          OR (business_category = 'restauration_rapide' AND business_specialty IN (
            'burgers', 'tacos_chawarmas', 'pizzerias', 'rotisseries', 'poulet_frit_wings',
            'sandwichs_paninis', 'crepes_gaufres', 'pates_nouilles', 'snacks_petite_restauration'
          ))
          OR (business_category = 'patisserie_glaces_boissons' AND business_specialty IN (
            'boulangeries_patisseries', 'glaciers_jus_naturels', 'depots_boissons_caves',
            'confiseries_chocolateries', 'cafes_coffee_shops', 'produits_laitiers_frais'
          ))
          OR (business_category = 'courses_alimentation' AND business_specialty IN (
            'supermarches_superettes', 'epiceries_generales', 'boucheries_poissonneries',
            'fruits_legumes', 'cereales_produits_locaux', 'produits_surgeles'
          ))
          OR (business_category = 'boutiques_specialisees' AND business_specialty IN (
            'telephonie_accessoires', 'mode_vetements_chaussures', 'cosmetiques_beaute',
            'maison_decoration', 'electronique_electromenager', 'quincaillerie_bricolage',
            'librairies_papeteries', 'artisanat_cadeaux'
          ))
          OR (
            business_specialty NOT IN (
              'choukouya_braisseries', 'poulet_braise_alloco', 'poissons_braises',
              'brochettes_grillees', 'mechoui_grillades_mixtes',
              'maquis_restaurants', 'garbadromes', 'kiosques', 'salon_the_cafeterias',
              'attieke_poisson', 'foutou_sauces', 'placali_sauces', 'riz_plats_sauce', 'alloco_banane',
              'burgers', 'tacos_chawarmas', 'pizzerias', 'rotisseries', 'poulet_frit_wings',
              'sandwichs_paninis', 'crepes_gaufres', 'pates_nouilles', 'snacks_petite_restauration',
              'boulangeries_patisseries', 'glaciers_jus_naturels', 'depots_boissons_caves',
              'confiseries_chocolateries', 'cafes_coffee_shops', 'produits_laitiers_frais',
              'supermarches_superettes', 'epiceries_generales', 'boucheries_poissonneries',
              'fruits_legumes', 'cereales_produits_locaux', 'produits_surgeles',
              'telephonie_accessoires', 'mode_vetements_chaussures', 'cosmetiques_beaute',
              'maison_decoration', 'electronique_electromenager', 'quincaillerie_bricolage',
              'librairies_papeteries', 'artisanat_cadeaux'
            )
            AND char_length(btrim(business_specialty)) BETWEEN 2 AND 100
          )
        )
      )
    );

ALTER TABLE public.restaurants
  DROP CONSTRAINT IF EXISTS restaurants_business_specialty_check,
  ADD CONSTRAINT restaurants_business_specialty_check
    CHECK (
      business_specialty IS NULL
      OR char_length(btrim(business_specialty)) BETWEEN 2 AND 100
    ),
  DROP CONSTRAINT IF EXISTS restaurants_business_pair_check,
  ADD CONSTRAINT restaurants_business_pair_check
    CHECK (
      (business_category IS NULL AND business_specialty IS NULL)
      OR (
        business_category IS NOT NULL
        AND business_specialty IS NOT NULL
        AND (
          (business_category = 'grillades_braises' AND business_specialty IN (
            'choukouya_braisseries', 'poulet_braise_alloco', 'poissons_braises',
            'brochettes_grillees', 'mechoui_grillades_mixtes'
          ))
          OR (business_category = 'restauration_locale' AND business_specialty IN (
            'maquis_restaurants', 'garbadromes', 'kiosques', 'salon_the_cafeterias',
            'attieke_poisson', 'foutou_sauces', 'placali_sauces', 'riz_plats_sauce', 'alloco_banane'
          ))
          OR (business_category = 'restauration_rapide' AND business_specialty IN (
            'burgers', 'tacos_chawarmas', 'pizzerias', 'rotisseries', 'poulet_frit_wings',
            'sandwichs_paninis', 'crepes_gaufres', 'pates_nouilles', 'snacks_petite_restauration'
          ))
          OR (business_category = 'patisserie_glaces_boissons' AND business_specialty IN (
            'boulangeries_patisseries', 'glaciers_jus_naturels', 'depots_boissons_caves',
            'confiseries_chocolateries', 'cafes_coffee_shops', 'produits_laitiers_frais'
          ))
          OR (business_category = 'courses_alimentation' AND business_specialty IN (
            'supermarches_superettes', 'epiceries_generales', 'boucheries_poissonneries',
            'fruits_legumes', 'cereales_produits_locaux', 'produits_surgeles'
          ))
          OR (business_category = 'boutiques_specialisees' AND business_specialty IN (
            'telephonie_accessoires', 'mode_vetements_chaussures', 'cosmetiques_beaute',
            'maison_decoration', 'electronique_electromenager', 'quincaillerie_bricolage',
            'librairies_papeteries', 'artisanat_cadeaux'
          ))
          OR (
            business_specialty NOT IN (
              'choukouya_braisseries', 'poulet_braise_alloco', 'poissons_braises',
              'brochettes_grillees', 'mechoui_grillades_mixtes',
              'maquis_restaurants', 'garbadromes', 'kiosques', 'salon_the_cafeterias',
              'attieke_poisson', 'foutou_sauces', 'placali_sauces', 'riz_plats_sauce', 'alloco_banane',
              'burgers', 'tacos_chawarmas', 'pizzerias', 'rotisseries', 'poulet_frit_wings',
              'sandwichs_paninis', 'crepes_gaufres', 'pates_nouilles', 'snacks_petite_restauration',
              'boulangeries_patisseries', 'glaciers_jus_naturels', 'depots_boissons_caves',
              'confiseries_chocolateries', 'cafes_coffee_shops', 'produits_laitiers_frais',
              'supermarches_superettes', 'epiceries_generales', 'boucheries_poissonneries',
              'fruits_legumes', 'cereales_produits_locaux', 'produits_surgeles',
              'telephonie_accessoires', 'mode_vetements_chaussures', 'cosmetiques_beaute',
              'maison_decoration', 'electronique_electromenager', 'quincaillerie_bricolage',
              'librairies_papeteries', 'artisanat_cadeaux'
            )
            AND char_length(btrim(business_specialty)) BETWEEN 2 AND 100
          )
        )
      )
    );

NOTIFY pgrst, 'reload schema';
