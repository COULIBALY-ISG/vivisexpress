CREATE OR REPLACE FUNCTION public.transition_livraison_restaurant(
  _code text,
  _order_id uuid,
  _action text,
  _code_confirmation text DEFAULT NULL
)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  o public.orders%ROWTYPE;
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM public.access_codes
    WHERE code = upper(trim(_code)) AND role = 'livreur' AND active = true
  ) THEN
    RAISE EXCEPTION 'Accès livreur refusé';
  END IF;

  SELECT * INTO o FROM public.orders
  WHERE id = _order_id AND type_commande = 'restaurant'
    AND driver_code = upper(trim(_code));
  IF NOT FOUND THEN RAISE EXCEPTION 'Commande introuvable'; END IF;

  IF _action = 'retiree' AND o.statut_preparation IN ('prete', 'chauffeur_assigne') THEN
    UPDATE public.orders
    SET statut_preparation = 'retiree', status = 'retiree', heure_retrait = now()
    WHERE id = _order_id;
  ELSIF _action = 'livree'
    AND o.statut_preparation = 'retiree' THEN
    UPDATE public.orders
    SET statut_preparation = 'livree', status = 'livree'
    WHERE id = _order_id;
  ELSE
    RAISE EXCEPTION 'Transition de livraison invalide';
  END IF;
  RETURN true;
END;
$$;

REVOKE ALL ON FUNCTION public.transition_livraison_restaurant(text,uuid,text,text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.transition_livraison_restaurant(text,uuid,text,text) TO service_role;
