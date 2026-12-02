BEGIN;

DROP FUNCTION IF EXISTS public.creer_commande_restaurant(
  text, uuid, text, jsonb, text, text, jsonb
);

CREATE OR REPLACE FUNCTION public.creer_commande_restaurant(
  _code text,
  _restaurant_id uuid,
  _address text,
  _coordinates jsonb,
  _delivery_contact text,
  _payment_mode text,
  _delivery_fee integer,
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
  unit_price integer;
  subtotal integer := 0;
  line_total integer;
  line_items jsonb := '[]'::jsonb;
  saved_line jsonb;
  order_id uuid;
  order_ref text;
  delivery_fee integer;
  confirmation text;
  latitude double precision;
  longitude double precision;
BEGIN
  SELECT code, role, name, restaurant_id INTO customer
  FROM public.access_codes
  WHERE code = upper(trim(_code)) AND active = true;
  IF NOT FOUND OR customer.role NOT IN (
    'client', 'restaurant', 'restaurateur', 'restaurateur_equipe'
  ) THEN
    RAISE EXCEPTION 'Accès client refusé';
  END IF;
  IF customer.role IN ('restaurateur', 'restaurateur_equipe')
    AND customer.restaurant_id IS DISTINCT FROM _restaurant_id THEN
    RAISE EXCEPTION 'Un restaurateur ne peut commander que le menu de son restaurant';
  END IF;
  IF _payment_mode NOT IN ('prepayes', 'livraison') THEN RAISE EXCEPTION 'Mode de paiement invalide'; END IF;
  IF COALESCE(length(trim(_address)), 0) = 0 OR COALESCE(length(trim(_delivery_contact)), 0) < 5 THEN
    RAISE EXCEPTION 'Adresse et téléphone requis';
  END IF;
  IF jsonb_typeof(_lines) <> 'array' OR jsonb_array_length(_lines) NOT BETWEEN 1 AND 50 THEN
    RAISE EXCEPTION 'Panier invalide';
  END IF;
  IF _coordinates IS NOT NULL AND jsonb_typeof(_coordinates) <> 'object' THEN
    RAISE EXCEPTION 'Coordonnées invalides';
  END IF;
  IF _coordinates ? 'lat' AND jsonb_typeof(_coordinates->'lat') NOT IN ('number', 'null') THEN
    RAISE EXCEPTION 'Latitude invalide';
  END IF;
  IF _coordinates ? 'lng' AND jsonb_typeof(_coordinates->'lng') NOT IN ('number', 'null') THEN
    RAISE EXCEPTION 'Longitude invalide';
  END IF;
  latitude := nullif(_coordinates->>'lat', '')::double precision;
  longitude := nullif(_coordinates->>'lng', '')::double precision;
  IF latitude IS NOT NULL AND latitude NOT BETWEEN -90 AND 90 THEN RAISE EXCEPTION 'Latitude invalide'; END IF;
  IF longitude IS NOT NULL AND longitude NOT BETWEEN -180 AND 180 THEN RAISE EXCEPTION 'Longitude invalide'; END IF;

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

    SELECT id, nom, prix, prix_promo, promotion_debut, promotion_fin, disponible INTO dish
    FROM public.plats
    WHERE id = (line->>'plat_id')::uuid
      AND restaurant_id = _restaurant_id
      AND disponible = true;
    IF NOT FOUND THEN RAISE EXCEPTION 'Un plat n est plus disponible'; END IF;

    unit_price := dish.prix;
    IF dish.prix_promo IS NOT NULL
      AND (dish.promotion_debut IS NULL OR dish.promotion_debut <= now())
      AND (dish.promotion_fin IS NULL OR now() < dish.promotion_fin) THEN
      unit_price := dish.prix_promo;
    END IF;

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

    line_total := (unit_price + option_price) * qty;
    subtotal := subtotal + line_total;
    line_items := line_items || jsonb_build_array(jsonb_build_object(
      'plat_id', dish.id,
      'nom_plat', dish.nom,
      'options', option_snapshot,
      'quantite', qty,
      'prix_unitaire_fige', unit_price,
      'prix_options', option_price,
      'note_client', NULLIF(left(trim(COALESCE(line->>'note', '')), 300), '')
    ));
  END LOOP;

  IF customer.role IN ('restaurateur', 'restaurateur_equipe') THEN
    IF _delivery_fee IS NULL OR _delivery_fee NOT BETWEEN 0 AND 100000 THEN
      RAISE EXCEPTION 'Frais de livraison invalides';
    END IF;
    delivery_fee := _delivery_fee;
  ELSE
    delivery_fee := CASE
      WHEN subtotal <= 25000 THEN 1000
      WHEN subtotal <= 75000 THEN 2000
      WHEN subtotal <= 150000 THEN 3000
      ELSE 5000
    END;
  END IF;

  INSERT INTO public.orders(
    id, ref, client_code, client_name, kind, type_commande, restaurant_id,
    status, statut_preparation, lines, goods, fee, address, lat, lng,
    pickup_address, pickup_contact, delivery_contact, paiement_mode, paiement_statut,
    commission_vivis, part_restaurant, code_confirmation_livraison
  ) VALUES (
    order_id, order_ref, customer.code, customer.name, 'restaurant', 'restaurant', _restaurant_id,
    'restaurant_recue', 'recue', '[]'::jsonb, subtotal, delivery_fee, trim(_address), latitude, longitude,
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

REVOKE ALL ON FUNCTION public.creer_commande_restaurant(text,uuid,text,jsonb,text,text,integer,jsonb)
  FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.creer_commande_restaurant(text,uuid,text,jsonb,text,text,integer,jsonb)
  TO service_role;

NOTIFY pgrst, 'reload schema';

COMMIT;
