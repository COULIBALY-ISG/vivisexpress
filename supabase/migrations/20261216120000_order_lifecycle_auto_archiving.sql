BEGIN;

CREATE INDEX IF NOT EXISTS orders_restaurant_active_day_idx
  ON public.orders (restaurant_id, created_at DESC, id)
  WHERE type_commande = 'restaurant' AND archived_at IS NULL
    AND status IN ('restaurant_recue', 'nouvelle', 'acceptee', 'en_preparation', 'chauffeur_assigne', 'retiree', 'en_livraison');

CREATE INDEX IF NOT EXISTS orders_driver_active_idx
  ON public.orders (driver_code, status, created_at DESC, id)
  WHERE driver_code IS NOT NULL AND archived_at IS NULL
    AND status IN ('acceptee', 'en_preparation', 'prete', 'chauffeur_assigne', 'retiree', 'en_livraison');

CREATE INDEX IF NOT EXISTS orders_driver_completion_history_idx
  ON public.orders (driver_code, delivered_at DESC, paid_at DESC, id)
  WHERE driver_code IS NOT NULL AND status IN ('livree', 'payee');

CREATE OR REPLACE FUNCTION public.set_order_auto_archived_at()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public, pg_temp
AS $$
BEGIN
  IF NEW.status IN ('payee', 'livree', 'annulee', 'cloturee', 'refusee', 'expiree')
     OR (NEW.type_commande = 'restaurant' AND NEW.statut_preparation = 'livree') THEN
    NEW.archived_at := COALESCE(
      NEW.archived_at,
      NEW.restaurant_delivered_at,
      NEW.delivered_at,
      NEW.paid_at,
      NEW.heure_cloture,
      now()
    );
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS orders_auto_archive_completed ON public.orders;
CREATE TRIGGER orders_auto_archive_completed
  BEFORE INSERT OR UPDATE OF status, statut_preparation ON public.orders
  FOR EACH ROW
  EXECUTE FUNCTION public.set_order_auto_archived_at();

UPDATE public.orders
SET archived_at = COALESCE(restaurant_delivered_at, delivered_at, paid_at, heure_cloture, created_at, now())
WHERE archived_at IS NULL
  AND (
    status IN ('payee', 'livree', 'annulee', 'cloturee', 'refusee', 'expiree')
    OR (type_commande = 'restaurant' AND statut_preparation = 'livree')
  );

NOTIFY pgrst, 'reload schema';
COMMIT;
