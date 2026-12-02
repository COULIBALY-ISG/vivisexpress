CREATE TABLE IF NOT EXISTS public.delivery_settings (
  id text PRIMARY KEY CHECK (id = 'global'),
  driver_share_percent smallint NOT NULL DEFAULT 70
    CHECK (driver_share_percent BETWEEN 0 AND 100),
  updated_at timestamptz NOT NULL DEFAULT now()
);

INSERT INTO public.delivery_settings (id, driver_share_percent)
VALUES ('global', 70)
ON CONFLICT (id) DO NOTHING;

ALTER TABLE public.orders
  ADD COLUMN IF NOT EXISTS delivery_driver_amount integer,
  ADD COLUMN IF NOT EXISTS delivery_vivis_amount integer,
  ADD COLUMN IF NOT EXISTS delivery_distributor_amount integer,
  ADD COLUMN IF NOT EXISTS delivery_driver_share_percent smallint;

UPDATE public.orders
SET delivery_distributor_amount = CASE
      WHEN kind = 'bon' THEN round(COALESCE(fee, 0) * 0.1)::integer
      ELSE 0
    END,
    delivery_driver_amount = CASE
      WHEN kind = 'bon' THEN round((COALESCE(fee, 0) - round(COALESCE(fee, 0) * 0.1)) * 0.7)::integer
      ELSE round(COALESCE(fee, 0) * 0.8)::integer
    END,
    delivery_vivis_amount = COALESCE(fee, 0)
      - CASE WHEN kind = 'bon' THEN round(COALESCE(fee, 0) * 0.1)::integer ELSE 0 END
      - CASE
          WHEN kind = 'bon' THEN round((COALESCE(fee, 0) - round(COALESCE(fee, 0) * 0.1)) * 0.7)::integer
          ELSE round(COALESCE(fee, 0) * 0.8)::integer
        END,
    delivery_driver_share_percent = CASE WHEN kind = 'bon' THEN 70 ELSE 80 END
WHERE status = 'payee'
  AND delivery_driver_amount IS NULL;

CREATE OR REPLACE FUNCTION public.enregistrer_repartition_livraison()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  driver_share smallint;
  delivery_total integer;
  distributor_amount integer;
  driver_amount integer;
BEGIN
  IF NEW.status <> 'payee'
    OR (TG_OP = 'UPDATE' AND OLD.status IS NOT DISTINCT FROM NEW.status) THEN
    RETURN NEW;
  END IF;

  SELECT driver_share_percent
  INTO driver_share
  FROM public.delivery_settings
  WHERE id = 'global';
  IF NOT FOUND THEN RAISE EXCEPTION 'Répartition des frais de livraison non configurée'; END IF;

  delivery_total := COALESCE(NEW.fee, 0);
  IF NEW.kind = 'bon' THEN
    distributor_amount := round(delivery_total * 0.1)::integer;
    driver_amount := round((delivery_total - distributor_amount) * driver_share / 100.0)::integer;
  ELSE
    distributor_amount := 0;
    driver_amount := round(delivery_total * driver_share / 100.0)::integer;
  END IF;

  NEW.delivery_driver_amount := driver_amount;
  NEW.delivery_vivis_amount := delivery_total - distributor_amount - driver_amount;
  NEW.delivery_distributor_amount := distributor_amount;
  NEW.delivery_driver_share_percent := driver_share;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS orders_delivery_split ON public.orders;
CREATE TRIGGER orders_delivery_split
BEFORE UPDATE OF status ON public.orders
FOR EACH ROW EXECUTE FUNCTION public.enregistrer_repartition_livraison();

REVOKE ALL ON FUNCTION public.enregistrer_repartition_livraison() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.enregistrer_repartition_livraison() TO service_role;

ALTER TABLE public.delivery_settings ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.delivery_settings FROM PUBLIC, anon, authenticated;
GRANT ALL ON TABLE public.delivery_settings TO service_role;
