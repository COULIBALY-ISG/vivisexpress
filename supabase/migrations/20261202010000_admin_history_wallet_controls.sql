CREATE TABLE IF NOT EXISTS public.order_history_action_events (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  order_id uuid NOT NULL REFERENCES public.orders(id) ON DELETE CASCADE,
  target_code text NOT NULL,
  actor_code text NOT NULL,
  action text NOT NULL CHECK (action IN ('active', 'archived', 'deleted')),
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS order_history_action_events_target_created_idx
  ON public.order_history_action_events(target_code, created_at DESC);

ALTER TABLE public.order_history_action_events ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.order_history_action_events FROM PUBLIC, anon, authenticated;
GRANT ALL ON TABLE public.order_history_action_events TO service_role;

DROP POLICY IF EXISTS "Service manages order history action events" ON public.order_history_action_events;
CREATE POLICY "Service manages order history action events"
  ON public.order_history_action_events FOR ALL TO service_role
  USING (true) WITH CHECK (true);

CREATE OR REPLACE FUNCTION public.save_order_history_action(
  _order_id uuid,
  _target_code text,
  _actor_code text,
  _action text
)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
BEGIN
  IF _action NOT IN ('active', 'archived', 'deleted') THEN
    RAISE EXCEPTION 'Action d''historique invalide';
  END IF;

  INSERT INTO public.order_history_actions(order_id, access_code, action, updated_at)
  VALUES (_order_id, _target_code, _action, now())
  ON CONFLICT (order_id, access_code) DO UPDATE
    SET action = EXCLUDED.action, updated_at = EXCLUDED.updated_at;

  INSERT INTO public.order_history_action_events(order_id, target_code, actor_code, action)
  VALUES (_order_id, _target_code, _actor_code, _action);
  RETURN true;
END;
$$;

REVOKE ALL ON FUNCTION public.save_order_history_action(uuid, text, text, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.save_order_history_action(uuid, text, text, text) TO service_role;

CREATE TABLE IF NOT EXISTS public.wallet_accounts (
  owner_code text PRIMARY KEY,
  owner_role text NOT NULL CHECK (owner_role IN ('admin', 'livreur')),
  owner_name text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

INSERT INTO public.wallet_accounts(owner_code, owner_role, owner_name)
VALUES ('__ADMIN__', 'admin', 'Administrateur')
ON CONFLICT (owner_code) DO UPDATE SET owner_name = EXCLUDED.owner_name;

INSERT INTO public.wallet_accounts(owner_code, owner_role, owner_name)
SELECT code, 'livreur', name
FROM public.access_codes
WHERE role = 'livreur'
ON CONFLICT (owner_code) DO UPDATE
  SET owner_name = EXCLUDED.owner_name, owner_role = EXCLUDED.owner_role;

INSERT INTO public.wallet_accounts(owner_code, owner_role, owner_name)
SELECT DISTINCT driver_code, 'livreur', COALESCE(MAX(driver_name), 'Ancien livreur')
FROM public.orders
WHERE driver_code IS NOT NULL
GROUP BY driver_code
ON CONFLICT (owner_code) DO NOTHING;

ALTER TABLE public.wallet_accounts ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.wallet_accounts FROM PUBLIC, anon, authenticated;
GRANT ALL ON TABLE public.wallet_accounts TO service_role;

DROP POLICY IF EXISTS "Service manages wallet accounts" ON public.wallet_accounts;
CREATE POLICY "Service manages wallet accounts"
  ON public.wallet_accounts FOR ALL TO service_role
  USING (true) WITH CHECK (true);

CREATE TABLE IF NOT EXISTS public.wallet_adjustments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_code text NOT NULL,
  actor_code text NOT NULL,
  action text NOT NULL CHECK (action IN ('credit', 'debit', 'reset', 'reversal')),
  amount bigint NOT NULL CHECK (amount <> 0),
  source_order_id uuid REFERENCES public.orders(id) ON DELETE RESTRICT,
  source_adjustment_id uuid REFERENCES public.wallet_adjustments(id) ON DELETE RESTRICT,
  reason text NOT NULL CHECK (length(trim(reason)) BETWEEN 1 AND 200),
  created_at timestamptz NOT NULL DEFAULT now(),
  CHECK (
    (action = 'reversal' AND num_nonnulls(source_order_id, source_adjustment_id) = 1)
    OR (action <> 'reversal' AND source_order_id IS NULL AND source_adjustment_id IS NULL)
  ),
  CHECK (
    (action = 'credit' AND amount > 0)
    OR (action = 'debit' AND amount < 0)
    OR action IN ('reset', 'reversal')
  )
);

CREATE INDEX IF NOT EXISTS wallet_adjustments_owner_created_idx
  ON public.wallet_adjustments(owner_code, created_at DESC);

CREATE UNIQUE INDEX IF NOT EXISTS wallet_adjustments_order_reversal_unique
  ON public.wallet_adjustments(owner_code, source_order_id)
  WHERE action = 'reversal' AND source_order_id IS NOT NULL;

CREATE UNIQUE INDEX IF NOT EXISTS wallet_adjustments_entry_reversal_unique
  ON public.wallet_adjustments(owner_code, source_adjustment_id)
  WHERE action = 'reversal' AND source_adjustment_id IS NOT NULL;

ALTER TABLE public.wallet_adjustments ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.wallet_adjustments FROM PUBLIC, anon, authenticated;
GRANT ALL ON TABLE public.wallet_adjustments TO service_role;

DROP POLICY IF EXISTS "Service manages wallet adjustments" ON public.wallet_adjustments;
CREATE POLICY "Service manages wallet adjustments"
  ON public.wallet_adjustments FOR ALL TO service_role
  USING (true) WITH CHECK (true);

CREATE OR REPLACE FUNCTION public.admin_wallet_adjustment(
  _owner_code text,
  _action text,
  _amount bigint DEFAULT NULL,
  _reason text DEFAULT NULL,
  _source_order_id uuid DEFAULT NULL,
  _source_adjustment_id uuid DEFAULT NULL
)
RETURNS bigint
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  selected_owner text := upper(trim(_owner_code));
  selected_name text;
  selected_role text;
  current_balance bigint;
  adjustment_amount bigint;
  source_amount bigint;
  source_paid_at timestamptz;
  source_created_at timestamptz;
BEGIN
  IF selected_owner = '__ADMIN__' THEN
    selected_name := 'Administrateur';
    selected_role := 'admin';
  ELSE
    SELECT name INTO selected_name
    FROM public.access_codes
    WHERE code = selected_owner AND role = 'livreur';

    IF NOT FOUND THEN
      IF NOT EXISTS (SELECT 1 FROM public.orders WHERE driver_code = selected_owner) THEN
        RAISE EXCEPTION 'Livreur introuvable';
      END IF;
      SELECT COALESCE(MAX(driver_name), 'Ancien livreur') INTO selected_name
      FROM public.orders WHERE driver_code = selected_owner;
    END IF;
    selected_role := 'livreur';
  END IF;

  INSERT INTO public.wallet_accounts(owner_code, owner_role, owner_name)
  VALUES (selected_owner, selected_role, selected_name)
  ON CONFLICT (owner_code) DO UPDATE
    SET owner_name = EXCLUDED.owner_name, owner_role = EXCLUDED.owner_role;

  PERFORM 1 FROM public.wallet_accounts WHERE owner_code = selected_owner FOR UPDATE;

  IF _reason IS NULL OR length(trim(_reason)) = 0 OR length(trim(_reason)) > 200 THEN
    RAISE EXCEPTION 'Indiquez un motif de 1 à 200 caractères';
  END IF;

  IF _action IN ('credit', 'debit') THEN
    IF selected_owner <> '__ADMIN__' THEN
      RAISE EXCEPTION 'Les crédits manuels sont réservés au portefeuille personnel admin';
    END IF;
    IF _amount IS NULL OR _amount <= 0 THEN RAISE EXCEPTION 'Le montant doit être positif'; END IF;
    adjustment_amount := CASE WHEN _action = 'credit' THEN _amount ELSE -_amount END;
  ELSIF _action = 'reset' THEN
    IF selected_owner = '__ADMIN__' THEN
      SELECT COALESCE(SUM(amount), 0)::bigint INTO current_balance
      FROM public.wallet_adjustments
      WHERE owner_code = selected_owner;
    ELSE
      PERFORM id
      FROM public.orders
      WHERE driver_code = selected_owner AND status = 'payee'
      FOR UPDATE;
      SELECT (
        COALESCE(SUM(delivery_driver_amount), 0)
        + COALESCE((
          SELECT SUM(amount) FROM public.wallet_adjustments WHERE owner_code = selected_owner
        ), 0)
      )::bigint INTO current_balance
      FROM public.orders
      WHERE driver_code = selected_owner AND status = 'payee';
    END IF;
    adjustment_amount := -current_balance;
    IF adjustment_amount = 0 THEN RETURN 0; END IF;
  ELSIF _action = 'reversal' THEN
    IF (_source_order_id IS NULL) = (_source_adjustment_id IS NULL) THEN
      RAISE EXCEPTION 'Sélectionnez une seule écriture à corriger';
    END IF;

    IF _source_order_id IS NOT NULL THEN
      IF selected_owner = '__ADMIN__' THEN RAISE EXCEPTION 'Une commande ne crédite pas le portefeuille personnel admin'; END IF;
      SELECT delivery_driver_amount, paid_at INTO source_amount, source_paid_at
      FROM public.orders
      WHERE id = _source_order_id
        AND driver_code = selected_owner
        AND status = 'payee';
      IF NOT FOUND OR source_amount IS NULL OR source_amount <= 0 THEN
        RAISE EXCEPTION 'Crédit de commande introuvable ou déjà corrigé';
      END IF;
      IF EXISTS (
        SELECT 1 FROM public.wallet_adjustments
        WHERE owner_code = selected_owner AND action = 'reset'
          AND (source_paid_at IS NULL OR created_at >= source_paid_at)
      ) THEN
        RAISE EXCEPTION 'Ce crédit est déjà neutralisé par une réinitialisation';
      END IF;
      adjustment_amount := -source_amount;
    ELSE
      SELECT amount, created_at INTO source_amount, source_created_at
      FROM public.wallet_adjustments
      WHERE id = _source_adjustment_id AND owner_code = selected_owner;
      IF NOT FOUND THEN RAISE EXCEPTION 'Écriture introuvable dans ce portefeuille'; END IF;
      IF EXISTS (
        SELECT 1 FROM public.wallet_adjustments
        WHERE owner_code = selected_owner AND action = 'reset' AND created_at > source_created_at
      ) THEN
        RAISE EXCEPTION 'Cette écriture est déjà neutralisée par une réinitialisation';
      END IF;
      adjustment_amount := -source_amount;
    END IF;
  ELSE
    RAISE EXCEPTION 'Action de portefeuille invalide';
  END IF;

  INSERT INTO public.wallet_adjustments(
    owner_code, actor_code, action, amount, source_order_id, source_adjustment_id, reason
  )
  VALUES (
    selected_owner, 'ADMIN', _action, adjustment_amount, _source_order_id, _source_adjustment_id, trim(_reason)
  );
  RETURN adjustment_amount;
EXCEPTION
  WHEN unique_violation THEN
    RAISE EXCEPTION 'Cette écriture a déjà été corrigée';
END;
$$;

REVOKE ALL ON FUNCTION public.admin_wallet_adjustment(text, text, bigint, text, uuid, uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.admin_wallet_adjustment(text, text, bigint, text, uuid, uuid) TO service_role;
