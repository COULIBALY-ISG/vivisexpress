CREATE OR REPLACE FUNCTION public.assign_order_to_driver(
  _order_id uuid,
  _driver_code text
)
RETURNS TABLE (ref text, driver_name text)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  current_order public.orders%ROWTYPE;
  selected_code text := upper(trim(_driver_code));
  selected_name text;
  assigned_status text;
BEGIN
  SELECT name INTO selected_name
  FROM public.access_codes
  WHERE code = selected_code
    AND role = 'livreur'
    AND active = true
    AND available = true
  FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Livreur introuvable, inactif ou indisponible'; END IF;

  SELECT * INTO current_order
  FROM public.orders
  WHERE id = _order_id
  FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Commande introuvable'; END IF;
  IF current_order.status <> 'nouvelle' OR current_order.driver_code IS NOT NULL THEN
    RAISE EXCEPTION 'Cette course a déjà été prise ou attribuée';
  END IF;

  assigned_status := CASE
    WHEN current_order.type_commande = 'restaurant' OR current_order.kind = 'restaurant'
      THEN 'chauffeur_assigne'
    ELSE 'acceptee'
  END;

  RETURN QUERY
  UPDATE public.orders o
  SET status = assigned_status,
      statut_preparation = CASE
        WHEN assigned_status = 'chauffeur_assigne' THEN 'chauffeur_assigne'
        ELSE o.statut_preparation
      END,
      driver_code = selected_code,
      driver_name = selected_name,
      accepted_at = now(),
      admin_assigned_at = now(),
      admin_assigned_by = 'ADMIN'
  WHERE o.id = current_order.id
    AND o.status = 'nouvelle'
    AND o.driver_code IS NULL
  RETURNING o.ref, o.driver_name;
  IF NOT FOUND THEN RAISE EXCEPTION 'La course a changé, actualisez la liste'; END IF;
END;
$$;

REVOKE ALL ON FUNCTION public.assign_order_to_driver(uuid, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.assign_order_to_driver(uuid, text) TO service_role;

NOTIFY pgrst, 'reload schema';
