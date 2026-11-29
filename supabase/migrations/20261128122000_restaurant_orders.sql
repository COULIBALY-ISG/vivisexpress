ALTER TABLE public.orders
  ADD COLUMN IF NOT EXISTS payment_reference text;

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
BEGIN
  SELECT restaurant_id INTO r_id
  FROM public.access_codes
  WHERE code = upper(trim(_code))
    AND active = true
    AND role IN ('restaurant', 'restaurateur', 'restaurateur_equipe');
  IF r_id IS NULL THEN RAISE EXCEPTION 'Accès restaurateur refusé'; END IF;
  IF NOT EXISTS (
    SELECT 1 FROM public.restaurants
    WHERE id = r_id AND statut = 'actif'
  ) THEN RAISE EXCEPTION 'Restaurant inactif'; END IF;

  SELECT statut_preparation INTO current_status
  FROM public.orders
  WHERE id = _order_id AND restaurant_id = r_id AND type_commande = 'restaurant'
  FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Commande introuvable'; END IF;

  IF _action = 'accepter' AND current_status = 'recue' THEN new_status := 'acceptee';
  ELSIF _action = 'refuser' AND current_status = 'recue' THEN new_status := 'refusee';
  ELSIF _action = 'preparer' AND current_status = 'acceptee' THEN new_status := 'en_preparation';
  ELSIF _action = 'prete' AND current_status IN ('acceptee', 'en_preparation') THEN new_status := 'prete';
  ELSE RAISE EXCEPTION 'Transition invalide'; END IF;

  UPDATE public.orders
  SET statut_preparation = new_status,
      status = CASE
        WHEN new_status = 'refusee' THEN 'annulee'
        WHEN new_status = 'prete' THEN 'nouvelle'
        ELSE status
      END,
      motif_annulation = CASE WHEN new_status = 'refusee' THEN 'Refus restaurant' ELSE motif_annulation END,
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

REVOKE ALL ON FUNCTION public.restaurant_action(text,uuid,text,integer) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.restaurant_action(text,uuid,text,integer) TO service_role;

CREATE OR REPLACE FUNCTION public.creer_commande_restaurant(
  _code text,
  _restaurant_id uuid,
  _address text,
  _lat double precision,
  _lng double precision,
  _delivery_contact text,
  _payment_mode text,
  _lines jsonb
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  customer record;
  restaurant record;
  line jsonb;
  dish record;
  qty integer;
  option_ids jsonb;
  option_price integer;
  option_snapshot jsonb;
  subtotal integer := 0;
  line_total integer;
  line_items jsonb := '[]'::jsonb;
  saved_line jsonb;
  order_id uuid;
  order_ref text;
  delivery_fee integer;
  confirmation text;
BEGIN
  SELECT code, role, name INTO customer
  FROM public.access_codes
  WHERE code = upper(trim(_code)) AND active = true;
  IF NOT FOUND OR customer.role NOT IN ('client', 'restaurant') THEN
    RAISE EXCEPTION 'Accès client refusé';
  END IF;
  IF _payment_mode NOT IN ('prepayes', 'livraison') THEN RAISE EXCEPTION 'Mode de paiement invalide'; END IF;
  IF COALESCE(length(trim(_address)), 0) = 0 OR COALESCE(length(trim(_delivery_contact)), 0) < 5 THEN
    RAISE EXCEPTION 'Adresse et téléphone requis';
  END IF;
  IF jsonb_typeof(_lines) <> 'array' OR jsonb_array_length(_lines) NOT BETWEEN 1 AND 50 THEN
    RAISE EXCEPTION 'Panier invalide';
  END IF;

  SELECT id, nom, adresse, repere, telephone, statut, ouvert, taux_commission_bps
  INTO restaurant
  FROM public.restaurants
  WHERE id = _restaurant_id;
  IF NOT FOUND OR restaurant.statut <> 'actif' OR NOT restaurant.ouvert THEN
    RAISE EXCEPTION 'Ce restaurant est fermé';
  END IF;

  order_id := gen_random_uuid();
  order_ref := 'REST-' || upper(substr(replace(order_id::text, '-', ''), 1, 8));
  confirmation := lpad((floor(random() * 9000)::integer + 1000)::text, 4, '0');

  FOR line IN SELECT value FROM jsonb_array_elements(_lines)
  LOOP
    IF jsonb_typeof(line) <> 'object' THEN RAISE EXCEPTION 'Ligne de panier invalide'; END IF;
    qty := (line->>'quantity')::integer;
    IF qty NOT BETWEEN 1 AND 100 THEN RAISE EXCEPTION 'Quantité invalide'; END IF;

    SELECT id, nom, prix, disponible INTO dish
    FROM public.plats
    WHERE id = (line->>'plat_id')::uuid
      AND restaurant_id = _restaurant_id
      AND disponible = true;
    IF NOT FOUND THEN RAISE EXCEPTION 'Un plat n est plus disponible'; END IF;

    option_ids := COALESCE(line->'option_ids', '[]'::jsonb);
    IF jsonb_typeof(option_ids) <> 'array' OR jsonb_array_length(option_ids) > 20 THEN
      RAISE EXCEPTION 'Options invalides';
    END IF;
    SELECT COALESCE(SUM(prix_additionnel), 0)::integer,
      COALESCE(jsonb_agg(jsonb_build_object(
        'id', id, 'type', type, 'nom', nom, 'prix_additionnel', prix_additionnel
      ) ORDER BY ordre), '[]'::jsonb)
    INTO option_price, option_snapshot
    FROM public.plat_options
    WHERE plat_id = dish.id AND actif = true
      AND id::text IN (SELECT jsonb_array_elements_text(option_ids));
    IF (SELECT count(*) FROM public.plat_options
        WHERE plat_id = dish.id AND actif = true
          AND id::text IN (SELECT jsonb_array_elements_text(option_ids)))
       <> jsonb_array_length(option_ids) THEN
      RAISE EXCEPTION 'Une option est invalide';
    END IF;

    line_total := (dish.prix + option_price) * qty;
    subtotal := subtotal + line_total;
    line_items := line_items || jsonb_build_array(jsonb_build_object(
      'plat_id', dish.id,
      'nom_plat', dish.nom,
      'options', option_snapshot,
      'quantite', qty,
      'prix_unitaire_fige', dish.prix,
      'prix_options', option_price,
      'note_client', NULLIF(left(trim(COALESCE(line->>'note', '')), 300), '')
    ));
  END LOOP;

  delivery_fee := CASE
    WHEN subtotal <= 25000 THEN 1000
    WHEN subtotal <= 75000 THEN 2000
    WHEN subtotal <= 150000 THEN 3000
    ELSE 5000
  END;

  INSERT INTO public.orders(
    id, ref, client_code, client_name, kind, type_commande, restaurant_id,
    status, statut_preparation, lines, goods, fee, address, lat, lng,
    pickup_address, pickup_contact, delivery_contact, paiement_mode, paiement_statut,
    commission_vivis, part_restaurant, code_confirmation_livraison
  ) VALUES (
    order_id, order_ref, customer.code, customer.name, 'restaurant', 'restaurant', _restaurant_id,
    'restaurant_recue', 'recue', '[]'::jsonb, subtotal, delivery_fee, trim(_address), _lat, _lng,
    COALESCE(NULLIF(trim(restaurant.repere), ''), NULLIF(trim(restaurant.adresse), '')),
    restaurant.telephone, trim(_delivery_contact), _payment_mode, 'en_attente',
    round(subtotal * restaurant.taux_commission_bps / 10000.0)::integer,
    subtotal - round(subtotal * restaurant.taux_commission_bps / 10000.0)::integer,
    confirmation
  );
  FOR saved_line IN SELECT value FROM jsonb_array_elements(line_items)
  LOOP
    INSERT INTO public.commande_lignes(
      order_id, plat_id, nom_plat, options, quantite,
      prix_unitaire_fige, prix_options, note_client
    ) VALUES (
      order_id,
      (saved_line->>'plat_id')::uuid,
      saved_line->>'nom_plat',
      saved_line->'options',
      (saved_line->>'quantite')::integer,
      (saved_line->>'prix_unitaire_fige')::integer,
      (saved_line->>'prix_options')::integer,
      saved_line->>'note_client'
    );
  END LOOP;
  RETURN jsonb_build_object('id', order_id, 'ref', order_ref, 'goods', subtotal, 'fee', delivery_fee);
END;
$$;

REVOKE ALL ON FUNCTION public.creer_commande_restaurant(text,uuid,text,double precision,double precision,text,text,jsonb)
  FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.creer_commande_restaurant(text,uuid,text,double precision,double precision,text,text,jsonb)
  TO service_role;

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
      status = 'annulee',
      motif_annulation = 'Délai d acceptation de 3 minutes dépassé'
  WHERE type_commande = 'restaurant'
    AND statut_preparation = 'recue'
    AND status = 'restaurant_recue'
    AND created_at < now() - interval '3 minutes';
  GET DIAGNOSTICS affected = ROW_COUNT;
  RETURN affected;
END;
$$;
REVOKE ALL ON FUNCTION public.expirer_commandes_restaurant() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.expirer_commandes_restaurant() TO service_role;

CREATE OR REPLACE FUNCTION public.cloturer_commande_restaurant()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  restaurant_settings record;
  gross_sales integer;
  commission_amount integer;
  period_start date;
  period_end date;
BEGIN
  IF NEW.type_commande <> 'restaurant'
    OR NEW.restaurant_id IS NULL
    OR NEW.status <> 'payee'
    OR NEW.statut_preparation <> 'livree'
    OR (TG_OP = 'UPDATE' AND OLD.status IS NOT DISTINCT FROM NEW.status) THEN
    RETURN NEW;
  END IF;

  SELECT taux_commission_bps, mode_reversement
  INTO restaurant_settings
  FROM public.restaurants
  WHERE id = NEW.restaurant_id;
  IF NOT FOUND THEN RAISE EXCEPTION 'Restaurant introuvable pour le reversement'; END IF;

  gross_sales := COALESCE(NEW.goods, 0);
  commission_amount := round(gross_sales * restaurant_settings.taux_commission_bps / 10000.0)::integer;
  NEW.commission_vivis := commission_amount;
  NEW.part_restaurant := gross_sales - commission_amount;
  NEW.heure_cloture := COALESCE(NEW.heure_cloture, now());
  NEW.paiement_statut := 'payes';

  IF restaurant_settings.mode_reversement = 'quotidien' THEN
    period_start := NEW.heure_cloture::date;
    period_end := period_start;
  ELSE
    period_start := NEW.heure_cloture::date
      - ((EXTRACT(DOW FROM NEW.heure_cloture::date)::integer + 6) % 7);
    period_end := period_start + 6;
  END IF;

  INSERT INTO public.reversements_restaurants(
    restaurant_id, periode_debut, periode_fin, ventes_brutes, commission, net_a_verser
  ) VALUES (
    NEW.restaurant_id, period_start, period_end,
    gross_sales, commission_amount, gross_sales - commission_amount
  )
  ON CONFLICT (restaurant_id, periode_debut, periode_fin)
  DO UPDATE SET
    ventes_brutes = public.reversements_restaurants.ventes_brutes + EXCLUDED.ventes_brutes,
    commission = public.reversements_restaurants.commission + EXCLUDED.commission,
    net_a_verser = public.reversements_restaurants.net_a_verser + EXCLUDED.net_a_verser;
  RETURN NEW;
END;
$$;

REVOKE ALL ON FUNCTION public.cloturer_commande_restaurant() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.cloturer_commande_restaurant() TO service_role;
