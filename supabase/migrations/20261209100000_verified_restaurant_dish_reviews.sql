ALTER TABLE public.orders
  ADD COLUMN IF NOT EXISTS restaurant_delivered_at timestamptz;

ALTER TABLE public.restaurant_reviews
  ADD COLUMN IF NOT EXISTS client_code text;

UPDATE public.restaurant_reviews rr
SET client_code = o.client_code
FROM public.orders o
WHERE o.id = rr.order_id
  AND rr.client_code IS NULL;

ALTER TABLE public.restaurant_reviews
  ALTER COLUMN client_code SET NOT NULL;

CREATE OR REPLACE FUNCTION public.record_restaurant_delivery_time()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public, pg_temp
AS $$
BEGIN
  IF NEW.type_commande = 'restaurant'
    AND NEW.statut_preparation = 'livree'
    AND NEW.restaurant_delivered_at IS NULL
    AND (TG_OP = 'INSERT' OR OLD.statut_preparation IS DISTINCT FROM 'livree') THEN
    NEW.restaurant_delivered_at := now();
  END IF;
  RETURN NEW;
END;
$$;

REVOKE ALL ON FUNCTION public.record_restaurant_delivery_time() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS orders_record_restaurant_delivery_time ON public.orders;
CREATE TRIGGER orders_record_restaurant_delivery_time
BEFORE INSERT OR UPDATE OF statut_preparation ON public.orders
FOR EACH ROW
EXECUTE FUNCTION public.record_restaurant_delivery_time();

CREATE TABLE IF NOT EXISTS public.restaurant_dish_likes (
  client_code text NOT NULL REFERENCES public.access_codes(code) ON DELETE CASCADE,
  dish_id uuid NOT NULL REFERENCES public.plats(id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (client_code, dish_id)
);

CREATE INDEX IF NOT EXISTS restaurant_dish_likes_dish_idx
  ON public.restaurant_dish_likes (dish_id, created_at DESC);

ALTER TABLE public.restaurant_dish_likes ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.restaurant_dish_likes FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT, DELETE ON TABLE public.restaurant_dish_likes TO service_role;

CREATE OR REPLACE FUNCTION public.get_restaurant_dish_stats(
  _restaurant_id uuid DEFAULT NULL,
  _client_code text DEFAULT NULL
)
RETURNS TABLE (
  dish_id uuid,
  order_count bigint,
  rating_count bigint,
  average_rating numeric,
  like_count bigint,
  liked_by_me boolean,
  category_rank bigint
)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
  WITH dishes AS (
    SELECT p.id, p.restaurant_id, p.categorie_id
    FROM public.plats p
    WHERE p.archived_at IS NULL
      AND (_restaurant_id IS NULL OR p.restaurant_id = _restaurant_id)
  ),
  order_counts AS (
    SELECT cl.plat_id AS dish_id, count(DISTINCT o.id)::bigint AS order_count
    FROM public.commande_lignes cl
    JOIN dishes d ON d.id = cl.plat_id
    JOIN public.orders o ON o.id = cl.order_id AND o.restaurant_id = d.restaurant_id
    WHERE o.kind = 'restaurant'
      AND o.type_commande = 'restaurant'
      AND o.statut_preparation = 'livree'
      AND o.status IN ('livree', 'payee')
    GROUP BY cl.plat_id
  ),
  rating_counts AS (
    SELECT rr.dish_id,
      count(*)::bigint AS rating_count,
      avg(rr.rating)::numeric(5, 2) AS average_rating
    FROM public.restaurant_reviews rr
    JOIN dishes d ON d.id = rr.dish_id AND d.restaurant_id = rr.restaurant_id
    JOIN public.orders o ON o.id = rr.order_id
      AND o.restaurant_id = rr.restaurant_id
      AND o.kind = 'restaurant'
      AND o.type_commande = 'restaurant'
      AND o.statut_preparation = 'livree'
      AND o.status IN ('livree', 'payee')
      AND rr.client_code = o.client_code
    WHERE rr.dish_id IS NOT NULL
    GROUP BY rr.dish_id
  ),
  like_counts AS (
    SELECT likes.dish_id,
      count(*)::bigint AS like_count,
      bool_or(likes.client_code = _client_code) AS liked_by_me
    FROM public.restaurant_dish_likes likes
    JOIN dishes d ON d.id = likes.dish_id
    GROUP BY likes.dish_id
  ),
  scored AS (
    SELECT d.id AS dish_id,
      d.restaurant_id,
      d.categorie_id,
      coalesce(oc.order_count, 0)::bigint AS order_count,
      coalesce(rc.rating_count, 0)::bigint AS rating_count,
      rc.average_rating,
      coalesce(lc.like_count, 0)::bigint AS like_count,
      coalesce(lc.liked_by_me, false) AS liked_by_me,
      ln(1::numeric + coalesce(oc.order_count, 0)::numeric) * 0.50
        + coalesce(rc.average_rating, 0)::numeric / 5 * 0.30
        + ln(1::numeric + coalesce(lc.like_count, 0)::numeric) * 0.20 AS popularity_score
    FROM dishes d
    LEFT JOIN order_counts oc ON oc.dish_id = d.id
    LEFT JOIN rating_counts rc ON rc.dish_id = d.id
    LEFT JOIN like_counts lc ON lc.dish_id = d.id
  )
  SELECT s.dish_id,
    s.order_count,
    s.rating_count,
    s.average_rating,
    s.like_count,
    s.liked_by_me,
    row_number() OVER (
      PARTITION BY s.restaurant_id, s.categorie_id
      ORDER BY s.popularity_score DESC, s.order_count DESC,
        s.average_rating DESC NULLS LAST, s.like_count DESC, s.dish_id
    )::bigint AS category_rank
  FROM scored s;
$$;

REVOKE ALL ON FUNCTION public.get_restaurant_dish_stats(uuid, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.get_restaurant_dish_stats(uuid, text) TO service_role;

CREATE OR REPLACE FUNCTION public.toggle_restaurant_dish_like(
  _client_code text,
  _dish_id uuid
)
RETURNS TABLE (liked boolean, like_count bigint)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM public.access_codes c
    WHERE c.code = upper(trim(_client_code))
      AND c.active = true
      AND c.role IN ('client', 'restaurant', 'particulier')
  ) THEN
    RAISE EXCEPTION 'Code client invalide';
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM public.plats p
    WHERE p.id = _dish_id AND p.archived_at IS NULL
  ) THEN
    RAISE EXCEPTION 'Plat indisponible';
  END IF;

  PERFORM pg_advisory_xact_lock(hashtext(upper(trim(_client_code))), hashtext(_dish_id::text));

  IF EXISTS (
    SELECT 1 FROM public.restaurant_dish_likes likes
    WHERE likes.client_code = upper(trim(_client_code)) AND likes.dish_id = _dish_id
  ) THEN
    DELETE FROM public.restaurant_dish_likes likes
    WHERE likes.client_code = upper(trim(_client_code)) AND likes.dish_id = _dish_id;
  ELSE
    INSERT INTO public.restaurant_dish_likes (client_code, dish_id)
    VALUES (upper(trim(_client_code)), _dish_id)
    ON CONFLICT (client_code, dish_id) DO NOTHING;
  END IF;

  RETURN QUERY
    SELECT EXISTS (
      SELECT 1 FROM public.restaurant_dish_likes likes
      WHERE likes.client_code = upper(trim(_client_code)) AND likes.dish_id = _dish_id
    ),
    count(*)::bigint
    FROM public.restaurant_dish_likes likes
    WHERE likes.dish_id = _dish_id;
END;
$$;

REVOKE ALL ON FUNCTION public.toggle_restaurant_dish_like(text, uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.toggle_restaurant_dish_like(text, uuid) TO service_role;

NOTIFY pgrst, 'reload schema';
