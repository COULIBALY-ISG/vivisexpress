-- Jeu de donnees uniquement pour environnement local ou recette.
-- Ne pas executer sur une base de production.

INSERT INTO public.restaurants(
  id, nom, quartier, adresse, repere, latitude, longitude, telephone,
  horaires, statut, ouvert, taux_commission_bps, mode_reversement
) VALUES
  ('11111111-1111-1111-1111-111111111111', 'Maquis Poro Test', 'Petit Paris',
   'Rue du Marche', 'Pres de la station Total', 9.4570, -5.6290, '+2250700000001',
   '{"lundi":{"ouverture":"08:00","fermeture":"22:00"}}'::jsonb,
   'actif', true, 1200, 'hebdomadaire')
ON CONFLICT (id) DO UPDATE SET
  nom = EXCLUDED.nom, statut = EXCLUDED.statut, ouvert = EXCLUDED.ouvert;

INSERT INTO public.access_codes(code, role, name, active, restaurant_id)
VALUES ('VV-RESTO001', 'restaurateur', 'Maquis Poro Test', true, NULL)
ON CONFLICT (code) DO UPDATE SET
  role = EXCLUDED.role,
  name = EXCLUDED.name,
  restaurant_id = NULL;

UPDATE public.access_codes
SET restaurant_id = '11111111-1111-1111-1111-111111111111'
WHERE code = 'VV-RESTO001';

INSERT INTO public.access_codes(code, role, name, active)
VALUES ('VV-CLIENT001', 'client', 'Client Test Korhogo', true)
ON CONFLICT (code) DO UPDATE SET active = true;

INSERT INTO public.access_codes(code, role, name, active)
VALUES ('VV-DRIVER001', 'livreur', 'Amadou Test', true)
ON CONFLICT (code) DO UPDATE SET active = true;

INSERT INTO public.menu_categories(id, restaurant_id, nom, ordre)
VALUES ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa',
        '11111111-1111-1111-1111-111111111111', 'Plats locaux', 1)
ON CONFLICT (id) DO NOTHING;

INSERT INTO public.plats(id, restaurant_id, categorie_id, nom, description, prix, disponible, temps_preparation)
VALUES
  ('22222222-2222-2222-2222-222222222222',
   '11111111-1111-1111-1111-111111111111',
   'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa',
   'Tchep poulet', 'Riz, poulet grillé, légumes', 2500, true, 20),
  ('33333333-3333-3333-3333-333333333333',
   '11111111-1111-1111-1111-111111111111',
   'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa',
   'Attieke poisson', 'Attieke, poisson, tomate', 3000, true, 25)
ON CONFLICT (id) DO NOTHING;

INSERT INTO public.plat_options(id, plat_id, type, nom, prix_additionnel)
VALUES ('bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb',
        '22222222-2222-2222-2222-222222222222',
        'supplement', 'Attieke supplémentaire', 500)
ON CONFLICT (id) DO NOTHING;
