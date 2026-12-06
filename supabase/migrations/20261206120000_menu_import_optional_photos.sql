BEGIN;

CREATE OR REPLACE FUNCTION public.publish_imported_menu(
  _code text,
  _draft_id uuid,
  _categories jsonb
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  actor record;
  draft public.menu_import_drafts%ROWTYPE;
  category_entry record;
  item_entry record;
  category_id uuid;
  stored_item jsonb;
  image_path text;
  image_url text;
  category_name text;
  dish_name text;
  dish_description text;
  dish_price integer;
  dish_count integer := 0;
  saved_categories integer := 0;
  result jsonb;
BEGIN
  SELECT code, restaurant_id INTO actor
  FROM public.access_codes
  WHERE code = upper(trim(_code))
    AND active = true
    AND role = 'restaurateur';
  IF NOT FOUND OR actor.restaurant_id IS NULL THEN
    RAISE EXCEPTION 'Accès restaurateur refusé';
  END IF;

  SELECT * INTO draft
  FROM public.menu_import_drafts
  WHERE id = _draft_id AND restaurant_id = actor.restaurant_id
  FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Import de menu introuvable'; END IF;
  IF draft.created_by_code <> actor.code THEN RAISE EXCEPTION 'Import de menu introuvable'; END IF;
  IF draft.status = 'published' THEN RETURN COALESCE(draft.published_result, '{}'::jsonb); END IF;
  IF draft.expires_at <= now() THEN RAISE EXCEPTION 'Cet aperçu de menu a expiré'; END IF;
  IF jsonb_typeof(_categories) <> 'array'
    OR jsonb_array_length(_categories) < 1
    OR jsonb_array_length(_categories) > 20
    OR jsonb_typeof(draft.menu_json->'categories') <> 'array'
    OR jsonb_array_length(_categories) <> jsonb_array_length(draft.menu_json->'categories') THEN
    RAISE EXCEPTION 'Catégories de menu invalides';
  END IF;

  FOR category_entry IN
    SELECT value, ordinality FROM jsonb_array_elements(_categories) WITH ORDINALITY
  LOOP
    category_name := left(trim(COALESCE(category_entry.value->>'name', '')), 80);
    IF category_name = '' OR jsonb_typeof(category_entry.value->'items') <> 'array'
      OR jsonb_array_length(category_entry.value->'items') < 1
      OR jsonb_array_length(category_entry.value->'items') > 60 THEN
      RAISE EXCEPTION 'Catégorie de menu invalide';
    END IF;
    IF jsonb_array_length(category_entry.value->'items') <>
      jsonb_array_length(draft.menu_json->'categories'->((category_entry.ordinality - 1)::integer)->'items') THEN
      RAISE EXCEPTION 'La structure du menu a changé pendant la validation';
    END IF;

    INSERT INTO public.menu_categories (restaurant_id, nom, ordre, actif)
    VALUES (actor.restaurant_id, category_name, (category_entry.ordinality - 1)::integer * 10, true)
    ON CONFLICT (restaurant_id, nom) DO UPDATE SET actif = true
    RETURNING id INTO category_id;
    saved_categories := saved_categories + 1;

    FOR item_entry IN
      SELECT value, ordinality FROM jsonb_array_elements(category_entry.value->'items') WITH ORDINALITY
    LOOP
      dish_name := left(trim(COALESCE(item_entry.value->>'name', '')), 80);
      dish_description := left(trim(COALESCE(item_entry.value->>'description', '')), 500);
      IF dish_name = '' OR dish_description = '' THEN RAISE EXCEPTION 'Nom ou description de plat invalide'; END IF;
      IF jsonb_typeof(item_entry.value->'price') <> 'number'
        OR (item_entry.value->>'price')::numeric < 0
        OR (item_entry.value->>'price')::numeric > 10000000
        OR trunc((item_entry.value->>'price')::numeric) <> (item_entry.value->>'price')::numeric THEN
        RAISE EXCEPTION 'Prix de plat invalide';
      END IF;
      dish_price := (item_entry.value->>'price')::integer;

      stored_item := draft.menu_json->'categories'->((category_entry.ordinality - 1)::integer)->'items'->((item_entry.ordinality - 1)::integer);
      image_path := NULLIF(stored_item->>'image_path', '');
      image_url := NULLIF(stored_item->>'image_url', '');
      IF (image_path IS NULL) <> (image_url IS NULL)
        OR image_path IS NOT NULL AND (
          left(image_path, length(actor.restaurant_id::text || '/imports/' || draft.id::text || '/'))
            <> (actor.restaurant_id::text || '/imports/' || draft.id::text || '/')
          OR right(image_url, length('/storage/v1/object/public/restaurant_photos/' || image_path))
            <> ('/storage/v1/object/public/restaurant_photos/' || image_path)
        ) THEN
        RAISE EXCEPTION 'Photo de plat invalide';
      END IF;

      INSERT INTO public.plats (
        restaurant_id, categorie_id, nom, description, prix, photo_url,
        disponible, temps_preparation
      ) VALUES (
        actor.restaurant_id, category_id, dish_name, dish_description, dish_price,
        image_url, true, 20
      );
      dish_count := dish_count + 1;
    END LOOP;
  END LOOP;

  IF dish_count < 1 OR dish_count > 60 THEN RAISE EXCEPTION 'Le menu doit contenir entre 1 et 60 plats'; END IF;
  result := jsonb_build_object('categories', saved_categories, 'dishes', dish_count);
  UPDATE public.menu_import_drafts
  SET status = 'published', published_result = result, menu_json = '{}'::jsonb, updated_at = now()
  WHERE id = _draft_id;
  RETURN result;
END;
$$;

REVOKE ALL ON FUNCTION public.publish_imported_menu(text, uuid, jsonb) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.publish_imported_menu(text, uuid, jsonb) TO service_role;

COMMIT;
