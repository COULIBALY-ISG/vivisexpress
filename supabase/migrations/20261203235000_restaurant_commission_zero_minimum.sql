ALTER TABLE public.restaurants
  DROP CONSTRAINT IF EXISTS restaurants_taux_commission_bps_check;

ALTER TABLE public.restaurants
  ADD CONSTRAINT restaurants_taux_commission_bps_check
  CHECK (taux_commission_bps BETWEEN 0 AND 1500);
