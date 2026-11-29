-- Rollback du module restaurant.
-- A executer uniquement apres validation operationnelle.

DROP TRIGGER IF EXISTS orders_restaurant_cloture ON public.orders;
DROP FUNCTION IF EXISTS public.cloturer_commande_restaurant();
DROP FUNCTION IF EXISTS public.expirer_commandes_restaurant();
DROP FUNCTION IF EXISTS public.restaurant_action(text, uuid, text, integer);
DROP FUNCTION IF EXISTS public.transition_livraison_restaurant(text, uuid, text, text);

ALTER TABLE public.access_codes DROP CONSTRAINT IF EXISTS access_codes_restaurant_fk;
ALTER TABLE public.orders DROP CONSTRAINT IF EXISTS orders_restaurant_fk;

DROP TABLE IF EXISTS public.reversements_restaurants;
DROP TABLE IF EXISTS public.commande_lignes;
DROP TABLE IF EXISTS public.plat_options;
DROP TABLE IF EXISTS public.plats;
DROP TABLE IF EXISTS public.menu_categories;
DROP TABLE IF EXISTS public.restaurants;

ALTER TABLE public.orders
  DROP COLUMN IF EXISTS type_commande,
  DROP COLUMN IF EXISTS restaurant_id,
  DROP COLUMN IF EXISTS statut_preparation,
  DROP COLUMN IF EXISTS heure_acceptation,
  DROP COLUMN IF EXISTS heure_prete,
  DROP COLUMN IF EXISTS heure_retrait,
  DROP COLUMN IF EXISTS heure_cloture,
  DROP COLUMN IF EXISTS delai_preparation_minutes,
  DROP COLUMN IF EXISTS estimation_preparation_minutes,
  DROP COLUMN IF EXISTS motif_annulation,
  DROP COLUMN IF EXISTS litige,
  DROP COLUMN IF EXISTS code_confirmation_livraison,
  DROP COLUMN IF EXISTS commission_vivis,
  DROP COLUMN IF EXISTS part_restaurant,
  DROP COLUMN IF EXISTS paiement_mode,
  DROP COLUMN IF EXISTS paiement_statut;

ALTER TABLE public.access_codes DROP COLUMN IF EXISTS restaurant_id;

ALTER TABLE public.access_codes DROP CONSTRAINT IF EXISTS access_codes_role_check;
ALTER TABLE public.access_codes
  ADD CONSTRAINT access_codes_role_check
  CHECK (role IN ('distributeur', 'fournisseur', 'livreur', 'client', 'restaurant', 'particulier'));
