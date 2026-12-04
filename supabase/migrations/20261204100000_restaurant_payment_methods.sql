BEGIN;

ALTER TABLE public.orders
  ADD COLUMN IF NOT EXISTS payment_method text;

ALTER TABLE public.orders
  DROP CONSTRAINT IF EXISTS orders_payment_method_check,
  ADD CONSTRAINT orders_payment_method_check
    CHECK (payment_method IS NULL OR payment_method IN (
      'especes', 'wave', 'orange_money', 'mtn_momo', 'moov_money'
    ));

CREATE OR REPLACE FUNCTION public.creer_commande_restaurant_avec_paiement(
  _code text,
  _restaurant_id uuid,
  _address text,
  _coordinates jsonb,
  _delivery_contact text,
  _payment_mode text,
  _delivery_fee integer,
  _payment_method text,
  _payment_reference text,
  _lines jsonb
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  customer record;
  restaurant record;
  created_order jsonb;
  reference text := nullif(trim(_payment_reference), '');
BEGIN
  SELECT code, role INTO customer
  FROM public.access_codes
  WHERE code = upper(trim(_code)) AND active = true;
  IF NOT FOUND OR customer.role NOT IN (
    'client', 'restaurant', 'restaurateur', 'restaurateur_equipe'
  ) THEN
    RAISE EXCEPTION 'Accès client refusé';
  END IF;

  IF _payment_mode = 'prepayes' THEN
    IF customer.role <> 'client' THEN
      RAISE EXCEPTION 'Le paiement direct au restaurant est réservé aux clients';
    END IF;
    IF _payment_method IS NULL OR _payment_method NOT IN ('wave', 'orange_money', 'mtn_momo', 'moov_money') THEN
      RAISE EXCEPTION 'Moyen de paiement direct invalide';
    END IF;
    IF reference IS NULL OR length(reference) NOT BETWEEN 2 AND 100 THEN
      RAISE EXCEPTION 'Référence du transfert requise';
    END IF;

    SELECT mobile_money_fournisseur, mobile_money_numero
    INTO restaurant
    FROM public.restaurants
    WHERE id = _restaurant_id;
    IF NOT FOUND OR nullif(trim(restaurant.mobile_money_numero), '') IS NULL THEN
      RAISE EXCEPTION 'Le restaurant n a pas configuré de paiement mobile direct';
    END IF;
    IF NOT (
      (restaurant.mobile_money_fournisseur = 'Wave' AND _payment_method = 'wave') OR
      (restaurant.mobile_money_fournisseur = 'Orange Money' AND _payment_method = 'orange_money') OR
      (restaurant.mobile_money_fournisseur = 'MTN MoMo' AND _payment_method = 'mtn_momo') OR
      (restaurant.mobile_money_fournisseur = 'Moov Money' AND _payment_method = 'moov_money')
    ) THEN
      RAISE EXCEPTION 'Choisissez le moyen de paiement configuré par le restaurant';
    END IF;
  ELSIF _payment_mode = 'livraison' THEN
    IF _payment_method IS NULL OR _payment_method NOT IN ('especes', 'wave') THEN
      RAISE EXCEPTION 'À la livraison, choisissez les espèces ou Wave';
    END IF;
    IF reference IS NOT NULL THEN
      RAISE EXCEPTION 'La référence Wave sera saisie après paiement à la livraison';
    END IF;
  ELSE
    RAISE EXCEPTION 'Mode de paiement invalide';
  END IF;

  created_order := public.creer_commande_restaurant(
    _code, _restaurant_id, _address, _coordinates, _delivery_contact,
    _payment_mode, _delivery_fee, _lines
  );
  UPDATE public.orders
  SET payment_method = _payment_method,
      payment_reference = reference
  WHERE id = (created_order->>'id')::uuid;
  IF NOT FOUND THEN RAISE EXCEPTION 'Commande restaurant introuvable'; END IF;
  RETURN created_order;
END;
$$;

REVOKE ALL ON FUNCTION public.creer_commande_restaurant_avec_paiement(
  text, uuid, text, jsonb, text, text, integer, text, text, jsonb
) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.creer_commande_restaurant_avec_paiement(
  text, uuid, text, jsonb, text, text, integer, text, text, jsonb
) TO service_role;

CREATE OR REPLACE FUNCTION public.verifier_paiement_restaurant_avant_preparation()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public, pg_temp
AS $$
BEGIN
  IF NEW.type_commande = 'restaurant'
    AND NEW.statut_preparation = 'prete'
    AND NEW.paiement_mode = 'prepayes'
    AND NEW.payment_method IS NOT NULL
    AND NEW.paiement_statut IS DISTINCT FROM 'payes' THEN
    RAISE EXCEPTION 'Le responsable du restaurant doit confirmer le paiement direct avant de marquer la commande prête';
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS orders_restaurant_payment_before_ready ON public.orders;
CREATE TRIGGER orders_restaurant_payment_before_ready
BEFORE UPDATE OF statut_preparation ON public.orders
FOR EACH ROW EXECUTE FUNCTION public.verifier_paiement_restaurant_avant_preparation();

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
  direct_payment boolean;
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM public.access_codes
    WHERE code = upper(trim(_code)) AND role = 'livreur' AND active = true
  ) THEN
    RAISE EXCEPTION 'Accès livreur refusé';
  END IF;

  SELECT * INTO o FROM public.orders
  WHERE id = _order_id AND type_commande = 'restaurant'
    AND driver_code = upper(trim(_code))
  FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Commande introuvable'; END IF;

  direct_payment := o.paiement_mode = 'prepayes' AND o.payment_method IS NOT NULL;
  IF direct_payment AND o.paiement_statut IS DISTINCT FROM 'payes' THEN
    RAISE EXCEPTION 'Le restaurant doit confirmer le paiement direct avant la livraison';
  END IF;

  IF _action = 'retiree' AND o.statut_preparation IN ('prete', 'chauffeur_assigne') THEN
    UPDATE public.orders
    SET statut_preparation = 'retiree', status = 'retiree', heure_retrait = now()
    WHERE id = _order_id;
  ELSIF _action = 'livree' AND o.statut_preparation = 'retiree' THEN
    UPDATE public.orders
    SET statut_preparation = 'livree',
        status = CASE WHEN direct_payment THEN 'payee' ELSE 'livree' END,
        paid_at = CASE WHEN direct_payment THEN COALESCE(paid_at, now()) ELSE paid_at END
    WHERE id = _order_id;
  ELSE
    RAISE EXCEPTION 'Transition de livraison invalide';
  END IF;
  RETURN true;
END;
$$;

REVOKE ALL ON FUNCTION public.transition_livraison_restaurant(text,uuid,text,text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.transition_livraison_restaurant(text,uuid,text,text) TO service_role;

COMMIT;
