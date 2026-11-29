-- Module restaurant Vivis Express
-- Retrocompatible: type_commande = 'standard' for every existing order.

ALTER TABLE public.access_codes
  DROP CONSTRAINT IF EXISTS access_codes_role_check;

ALTER TABLE public.access_codes
  ADD CONSTRAINT access_codes_role_check
  CHECK (role IN (
    'distributeur', 'fournisseur', 'livreur', 'client',
    'restaurant', 'restaurateur', 'restaurateur_equipe', 'particulier'
  ));

ALTER TABLE public.orders
  ADD COLUMN IF NOT EXISTS type_commande text NOT NULL DEFAULT 'standard'
    CHECK (type_commande IN ('standard', 'restaurant')),
  ADD COLUMN IF NOT EXISTS restaurant_id uuid,
  ADD COLUMN IF NOT EXISTS statut_preparation text,
  ADD COLUMN IF NOT EXISTS heure_acceptation timestamptz,
  ADD COLUMN IF NOT EXISTS heure_prete timestamptz,
  ADD COLUMN IF NOT EXISTS heure_retrait timestamptz,
  ADD COLUMN IF NOT EXISTS heure_cloture timestamptz,
  ADD COLUMN IF NOT EXISTS delai_preparation_minutes integer,
  ADD COLUMN IF NOT EXISTS estimation_preparation_minutes integer,
  ADD COLUMN IF NOT EXISTS motif_annulation text,
  ADD COLUMN IF NOT EXISTS litige text,
  ADD COLUMN IF NOT EXISTS code_confirmation_livraison text,
  ADD COLUMN IF NOT EXISTS commission_vivis integer NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS part_restaurant integer NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS paiement_mode text NOT NULL DEFAULT 'prepayes'
    CHECK (paiement_mode IN ('prepayes', 'livraison')),
  ADD COLUMN IF NOT EXISTS paiement_statut text NOT NULL DEFAULT 'non_paye'
    CHECK (paiement_statut IN ('non_paye', 'en_attente', 'payes', 'rembourse'));

UPDATE public.orders
SET type_commande = 'standard'
WHERE type_commande IS DISTINCT FROM 'standard';

CREATE TABLE IF NOT EXISTS public.restaurants (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  nom text NOT NULL,
  quartier text,
  adresse text,
  repere text,
  latitude double precision,
  longitude double precision,
  telephone text,
  horaires jsonb NOT NULL DEFAULT '{}'::jsonb,
  statut text NOT NULL DEFAULT 'en_attente'
    CHECK (statut IN ('en_attente', 'actif', 'ferme', 'suspendu')),
  ouvert boolean NOT NULL DEFAULT false,
  taux_commission_bps integer NOT NULL DEFAULT 1200 CHECK (taux_commission_bps BETWEEN 1000 AND 1500),
  mode_reversement text NOT NULL DEFAULT 'hebdomadaire'
    CHECK (mode_reversement IN ('quotidien', 'hebdomadaire')),
  mobile_money_fournisseur text,
  mobile_money_numero text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.orders DROP CONSTRAINT IF EXISTS orders_restaurant_fk;
ALTER TABLE public.orders
  ADD CONSTRAINT orders_restaurant_fk
  FOREIGN KEY (restaurant_id) REFERENCES public.restaurants(id) ON DELETE RESTRICT;

ALTER TABLE public.access_codes
  ADD COLUMN IF NOT EXISTS restaurant_id uuid;

ALTER TABLE public.access_codes DROP CONSTRAINT IF EXISTS access_codes_restaurant_fk;
ALTER TABLE public.access_codes
  ADD CONSTRAINT access_codes_restaurant_fk
  FOREIGN KEY (restaurant_id) REFERENCES public.restaurants(id) ON DELETE SET NULL;

CREATE TABLE IF NOT EXISTS public.menu_categories (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  restaurant_id uuid NOT NULL REFERENCES public.restaurants(id) ON DELETE CASCADE,
  nom text NOT NULL,
  ordre integer NOT NULL DEFAULT 0,
  actif boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (restaurant_id, nom)
);

CREATE TABLE IF NOT EXISTS public.plats (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  restaurant_id uuid NOT NULL REFERENCES public.restaurants(id) ON DELETE CASCADE,
  categorie_id uuid REFERENCES public.menu_categories(id) ON DELETE SET NULL,
  nom text NOT NULL,
  description text,
  prix integer NOT NULL CHECK (prix >= 0),
  photo_url text,
  disponible boolean NOT NULL DEFAULT true,
  temps_preparation integer NOT NULL DEFAULT 20 CHECK (temps_preparation BETWEEN 1 AND 240),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.plat_options (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  plat_id uuid NOT NULL REFERENCES public.plats(id) ON DELETE CASCADE,
  type text NOT NULL CHECK (type IN ('accompagnement', 'taille', 'supplement')),
  nom text NOT NULL,
  prix_additionnel integer NOT NULL DEFAULT 0 CHECK (prix_additionnel >= 0),
  actif boolean NOT NULL DEFAULT true,
  ordre integer NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS public.commande_lignes (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  order_id uuid NOT NULL REFERENCES public.orders(id) ON DELETE CASCADE,
  plat_id uuid NOT NULL REFERENCES public.plats(id),
  nom_plat text NOT NULL,
  options jsonb NOT NULL DEFAULT '[]'::jsonb,
  quantite integer NOT NULL CHECK (quantite BETWEEN 1 AND 100),
  prix_unitaire_fige integer NOT NULL CHECK (prix_unitaire_fige >= 0),
  prix_options integer NOT NULL DEFAULT 0 CHECK (prix_options >= 0),
  note_client text,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.reversements_restaurants (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  restaurant_id uuid NOT NULL REFERENCES public.restaurants(id),
  periode_debut date NOT NULL,
  periode_fin date NOT NULL,
  ventes_brutes integer NOT NULL DEFAULT 0 CHECK (ventes_brutes >= 0),
  commission integer NOT NULL DEFAULT 0 CHECK (commission >= 0),
  net_a_verser integer NOT NULL DEFAULT 0 CHECK (net_a_verser >= 0),
  statut text NOT NULL DEFAULT 'a_payer'
    CHECK (statut IN ('a_payer', 'programme', 'payes', 'litige')),
  date_paiement timestamptz,
  reference_paiement text,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (restaurant_id, periode_debut, periode_fin)
);

CREATE INDEX IF NOT EXISTS orders_restaurant_status_idx
  ON public.orders(restaurant_id, status, created_at DESC);
CREATE INDEX IF NOT EXISTS plats_restaurant_disponible_idx
  ON public.plats(restaurant_id, disponible);
CREATE INDEX IF NOT EXISTS commande_lignes_order_idx
  ON public.commande_lignes(order_id);
CREATE INDEX IF NOT EXISTS reversements_restaurant_statut_idx
  ON public.reversements_restaurants(restaurant_id, statut);

-- Automated restaurant settlement on closure.
CREATE OR REPLACE FUNCTION public.cloturer_commande_restaurant()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  r record;
  commission integer;
  brute integer;
  debut date;
  fin date;
BEGIN
  IF NEW.type_commande <> 'restaurant' OR NEW.restaurant_id IS NULL THEN
    RETURN NEW;
  END IF;
  IF NEW.status = 'cloturee' AND (TG_OP = 'INSERT' OR OLD.status IS DISTINCT FROM NEW.status) THEN
    SELECT taux_commission_bps, mode_reversement
    INTO r
    FROM public.restaurants
    WHERE id = NEW.restaurant_id;
    IF NOT FOUND THEN RETURN NEW; END IF;

    brute := COALESCE(NEW.goods, 0);
    commission := ROUND(brute * r.taux_commission_bps / 10000.0);
    NEW.commission_vivis := commission;
    NEW.part_restaurant := brute - commission;
    NEW.heure_cloture := COALESCE(NEW.heure_cloture, now());
    NEW.paiement_statut := CASE WHEN NEW.paiement_mode = 'livraison' THEN 'payes' ELSE NEW.paiement_statut END;

    IF r.mode_reversement = 'quotidien' THEN
      debut := (NEW.heure_cloture)::date;
      fin := debut;
    ELSE
      debut := (NEW.heure_cloture::date - ((EXTRACT(DOW FROM NEW.heure_cloture::date)::integer + 6) % 7));
      fin := debut + 6;
    END IF;

    INSERT INTO public.reversements_restaurants(
      restaurant_id, periode_debut, periode_fin, ventes_brutes, commission, net_a_verser
    )
    VALUES (NEW.restaurant_id, debut, fin, brute, commission, brute - commission)
    ON CONFLICT (restaurant_id, periode_debut, periode_fin)
    DO UPDATE SET
      ventes_brutes = public.reversements_restaurants.ventes_brutes + brute,
      commission = public.reversements_restaurants.commission + commission,
      net_a_verser = public.reversements_restaurants.net_a_verser + (brute - commission);
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS orders_restaurant_cloture ON public.orders;
CREATE TRIGGER orders_restaurant_cloture
BEFORE UPDATE OF status ON public.orders
FOR EACH ROW EXECUTE FUNCTION public.cloturer_commande_restaurant();

-- Expire accepted window after 3 minutes, then allow re-assignment or cancellation.
CREATE OR REPLACE FUNCTION public.expirer_commandes_restaurant()
RETURNS integer
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE affected integer;
BEGIN
  UPDATE public.orders
  SET statut_preparation = 'expiree',
      status = 'nouvelle',
      motif_annulation = 'Délai d acceptation de 3 minutes dépassé',
      restaurant_id = restaurant_id
  WHERE type_commande = 'restaurant'
    AND statut_preparation = 'recue'
    AND created_at < now() - interval '3 minutes'
    AND status = 'nouvelle';
  GET DIAGNOSTICS affected = ROW_COUNT;
  RETURN affected;
END;
$$;

-- Secure RPC for restaurant status and menu transitions.
CREATE OR REPLACE FUNCTION public.restaurant_action(
  _code text,
  _order_id uuid,
  _action text,
  _minutes integer DEFAULT NULL
)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  r_id uuid;
  current_status text;
  new_status text;
  r public.restaurants%ROWTYPE;
BEGIN
  SELECT restaurant_id INTO r_id
  FROM public.access_codes
  WHERE code = upper(trim(_code))
    AND active = true
    AND role IN ('restaurant', 'restaurateur', 'restaurateur_equipe');
  IF r_id IS NULL THEN
    RAISE EXCEPTION 'Accès restaurateur refusé';
  END IF;
  SELECT statut_preparation INTO current_status
  FROM public.orders
  WHERE id = _order_id AND restaurant_id = r_id AND type_commande = 'restaurant'
  FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Commande introuvable'; END IF;

  IF _action = 'accepter' AND current_status = 'recue' THEN
    new_status := 'acceptee';
  ELSIF _action = 'refuser' AND current_status = 'recue' THEN
    new_status := 'refusee';
  ELSIF _action = 'preparer' AND current_status = 'acceptee' THEN
    new_status := 'en_preparation';
  ELSIF _action = 'prete' AND current_status IN ('acceptee', 'en_preparation') THEN
    new_status := 'prete';
  ELSE
    RAISE EXCEPTION 'Transition invalide';
  END IF;

  UPDATE public.orders
  SET statut_preparation = new_status,
      status = CASE WHEN new_status = 'refusee' THEN 'annulee' ELSE status END,
      heure_acceptation = CASE WHEN new_status = 'acceptee' THEN now() ELSE heure_acceptation END,
      heure_prete = CASE WHEN new_status = 'prete' THEN now() ELSE heure_prete END,
      delai_preparation_minutes =
        CASE WHEN new_status = 'prete' AND heure_acceptation IS NOT NULL
        THEN GREATEST(0, EXTRACT(EPOCH FROM (now() - heure_acceptation))::integer / 60)
        ELSE delai_preparation_minutes END,
      estimation_preparation_minutes =
        CASE WHEN _minutes IS NOT NULL AND _minutes BETWEEN 1 AND 240
        THEN _minutes ELSE estimation_preparation_minutes END
  WHERE id = _order_id;
  RETURN true;
END;
$$;

REVOKE ALL ON FUNCTION public.expirer_commandes_restaurant() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.restaurant_action(text,uuid,text,integer) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.cloturer_commande_restaurant() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.expirer_commandes_restaurant() TO service_role;
GRANT EXECUTE ON FUNCTION public.restaurant_action(text,uuid,text,integer) TO service_role;

CREATE OR REPLACE FUNCTION public.transition_livraison_restaurant(
  _code text,
  _order_id uuid,
  _action text,
  _code_confirmation text DEFAULT NULL
)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  o public.orders%ROWTYPE;
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM public.access_codes
    WHERE code = upper(trim(_code)) AND role = 'livreur' AND active = true
  ) THEN
    RAISE EXCEPTION 'Accès livreur refusé';
  END IF;
  SELECT * INTO o FROM public.orders
  WHERE id = _order_id AND type_commande = 'restaurant'
    AND driver_code = upper(trim(_code));
  IF NOT FOUND THEN RAISE EXCEPTION 'Commande introuvable'; END IF;

  IF _action = 'retiree' AND o.statut_preparation IN ('prete', 'chauffeur_assigne') THEN
    UPDATE public.orders
    SET statut_preparation = 'retiree', status = 'retiree', heure_retrait = now()
    WHERE id = _order_id;
  ELSIF _action = 'livree'
    AND o.statut_preparation = 'retiree'
    AND o.code_confirmation_livraison = _code_confirmation THEN
    UPDATE public.orders
    SET statut_preparation = 'livree', status = 'livree'
    WHERE id = _order_id;
  ELSE
    RAISE EXCEPTION 'Transition de livraison invalide';
  END IF;
  RETURN true;
END;
$$;

REVOKE ALL ON FUNCTION public.transition_livraison_restaurant(text,uuid,text,text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.transition_livraison_restaurant(text,uuid,text,text) TO service_role;

REVOKE ALL ON TABLE public.restaurants, public.menu_categories, public.plats,
  public.plat_options, public.commande_lignes, public.reversements_restaurants
  FROM PUBLIC, anon, authenticated;
GRANT ALL ON TABLE public.restaurants, public.menu_categories, public.plats,
  public.plat_options, public.commande_lignes, public.reversements_restaurants
  TO service_role;

ALTER TABLE public.restaurants ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.menu_categories ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.plats ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.plat_options ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.commande_lignes ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.reversements_restaurants ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Service manages restaurants" ON public.restaurants;
CREATE POLICY "Service manages restaurants" ON public.restaurants
  FOR ALL TO service_role USING (true) WITH CHECK (true);
DROP POLICY IF EXISTS "Service manages menu categories" ON public.menu_categories;
CREATE POLICY "Service manages menu categories" ON public.menu_categories
  FOR ALL TO service_role USING (true) WITH CHECK (true);
DROP POLICY IF EXISTS "Service manages dishes" ON public.plats;
CREATE POLICY "Service manages dishes" ON public.plats
  FOR ALL TO service_role USING (true) WITH CHECK (true);
DROP POLICY IF EXISTS "Service manages dish options" ON public.plat_options;
CREATE POLICY "Service manages dish options" ON public.plat_options
  FOR ALL TO service_role USING (true) WITH CHECK (true);
DROP POLICY IF EXISTS "Service manages order lines" ON public.commande_lignes;
CREATE POLICY "Service manages order lines" ON public.commande_lignes
  FOR ALL TO service_role USING (true) WITH CHECK (true);
DROP POLICY IF EXISTS "Service manages restaurant settlements" ON public.reversements_restaurants;
CREATE POLICY "Service manages restaurant settlements" ON public.reversements_restaurants
  FOR ALL TO service_role USING (true) WITH CHECK (true);

INSERT INTO storage.buckets(id, name, public, file_size_limit, allowed_mime_types)
VALUES (
  'restaurant_photos',
  'restaurant_photos',
  true,
  1048576,
  ARRAY['image/jpeg','image/png','image/webp']
)
ON CONFLICT (id) DO UPDATE SET
  public = EXCLUDED.public,
  file_size_limit = EXCLUDED.file_size_limit,
  allowed_mime_types = EXCLUDED.allowed_mime_types;

DROP POLICY IF EXISTS "Service manages restaurant photos" ON storage.objects;
CREATE POLICY "Service manages restaurant photos" ON storage.objects
  FOR ALL TO service_role
  USING (bucket_id = 'restaurant_photos')
  WITH CHECK (bucket_id = 'restaurant_photos');
