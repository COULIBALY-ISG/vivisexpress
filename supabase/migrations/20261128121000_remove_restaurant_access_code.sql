-- Remove the redundant circular restaurant/access-code reference.
-- access_codes.restaurant_id is the canonical association.

ALTER TABLE public.restaurants DROP COLUMN IF EXISTS access_code;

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

REVOKE ALL ON FUNCTION public.restaurant_action(text,uuid,text,integer) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.restaurant_action(text,uuid,text,integer) TO service_role;
