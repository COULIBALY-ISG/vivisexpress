CREATE TABLE IF NOT EXISTS public.restaurant_reviews (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  order_id uuid NOT NULL REFERENCES public.orders(id) ON DELETE CASCADE,
  client_code text NOT NULL,
  restaurant_id uuid NOT NULL REFERENCES public.restaurants(id) ON DELETE CASCADE,
  dish_id uuid REFERENCES public.plats(id) ON DELETE CASCADE,
  rating smallint NOT NULL CHECK (rating BETWEEN 1 AND 5),
  review text CHECK (review IS NULL OR char_length(review) <= 500),
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE UNIQUE INDEX IF NOT EXISTS restaurant_reviews_order_restaurant_unique
  ON public.restaurant_reviews (order_id)
  WHERE dish_id IS NULL;

CREATE UNIQUE INDEX IF NOT EXISTS restaurant_reviews_order_dish_unique
  ON public.restaurant_reviews (order_id, dish_id)
  WHERE dish_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS restaurant_reviews_restaurant_created_idx
  ON public.restaurant_reviews (restaurant_id, created_at DESC);

CREATE INDEX IF NOT EXISTS restaurant_reviews_dish_created_idx
  ON public.restaurant_reviews (dish_id, created_at DESC)
  WHERE dish_id IS NOT NULL;

ALTER TABLE public.restaurant_reviews ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.restaurant_reviews FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT ON TABLE public.restaurant_reviews TO service_role;

NOTIFY pgrst, 'reload schema';
