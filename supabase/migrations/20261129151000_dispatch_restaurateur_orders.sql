BEGIN;

CREATE OR REPLACE FUNCTION public.dispatch_restaurateur_restaurant_order()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  buyer_role text;
  buyer_restaurant_id uuid;
BEGIN
  IF NEW.kind <> 'restaurant' OR NEW.type_commande <> 'restaurant' THEN
    RETURN NEW;
  END IF;

  SELECT role, restaurant_id
  INTO buyer_role, buyer_restaurant_id
  FROM public.access_codes
  WHERE code = upper(trim(NEW.client_code))
    AND active = true;

  IF buyer_role IN ('restaurateur', 'restaurateur_equipe') THEN
    IF buyer_restaurant_id IS DISTINCT FROM NEW.restaurant_id THEN
      RAISE EXCEPTION 'Un restaurateur ne peut commander que le menu de son restaurant';
    END IF;
    NEW.status := 'nouvelle';
    NEW.statut_preparation := 'prete';
    NEW.heure_prete := COALESCE(NEW.heure_prete, now());
  END IF;

  RETURN NEW;
END;
$$;

REVOKE ALL ON FUNCTION public.dispatch_restaurateur_restaurant_order()
  FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS orders_dispatch_restaurateur_order ON public.orders;
CREATE TRIGGER orders_dispatch_restaurateur_order
BEFORE INSERT ON public.orders
FOR EACH ROW EXECUTE FUNCTION public.dispatch_restaurateur_restaurant_order();

UPDATE public.orders AS o
SET status = 'nouvelle',
    statut_preparation = 'prete',
    heure_prete = COALESCE(o.heure_prete, now())
FROM public.access_codes AS c
WHERE c.code = o.client_code
  AND c.role IN ('restaurateur', 'restaurateur_equipe')
  AND c.restaurant_id = o.restaurant_id
  AND o.kind = 'restaurant'
  AND o.type_commande = 'restaurant'
  AND o.status = 'restaurant_recue'
  AND o.statut_preparation = 'recue';

COMMIT;
