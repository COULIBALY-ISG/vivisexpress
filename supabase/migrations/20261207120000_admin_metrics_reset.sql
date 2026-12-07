CREATE TABLE IF NOT EXISTS public.admin_counter_resets (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  admin_code text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS admin_counter_resets_created_at_idx
  ON public.admin_counter_resets(created_at DESC);

ALTER TABLE public.admin_counter_resets ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.admin_counter_resets FROM PUBLIC, anon, authenticated, service_role;
GRANT SELECT, INSERT ON TABLE public.admin_counter_resets TO service_role;

DROP POLICY IF EXISTS "Service manages admin counter resets" ON public.admin_counter_resets;
CREATE POLICY "Service reads admin counter resets"
  ON public.admin_counter_resets FOR SELECT TO service_role USING (true);
CREATE POLICY "Service appends admin counter resets"
  ON public.admin_counter_resets FOR INSERT TO service_role WITH CHECK (true);

INSERT INTO public.admin_counter_resets(admin_code)
SELECT 'SYSTEM'
WHERE NOT EXISTS (SELECT 1 FROM public.admin_counter_resets);

CREATE OR REPLACE FUNCTION public.admin_wallet_reset_since_metrics(
  _owner_code text,
  _reason text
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
  metrics_reset_at timestamptz;
  current_balance bigint;
  adjustment_amount bigint;
BEGIN
  IF selected_owner = '__ADMIN__' THEN
    selected_name := 'Administrateur';
    selected_role := 'admin';
  ELSE
    SELECT name INTO selected_name
    FROM public.access_codes
    WHERE code = selected_owner AND role = 'livreur';
    IF NOT FOUND THEN
      SELECT COALESCE(MAX(driver_name), 'Ancien livreur') INTO selected_name
      FROM public.orders WHERE driver_code = selected_owner;
      IF NOT FOUND OR NOT EXISTS (SELECT 1 FROM public.orders WHERE driver_code = selected_owner) THEN
        RAISE EXCEPTION 'Livreur introuvable';
      END IF;
    END IF;
    selected_role := 'livreur';
  END IF;

  IF _reason IS NULL OR length(trim(_reason)) = 0 OR length(trim(_reason)) > 200 THEN
    RAISE EXCEPTION 'Indiquez un motif de 1 à 200 caractères';
  END IF;

  INSERT INTO public.wallet_accounts(owner_code, owner_role, owner_name)
  VALUES (selected_owner, selected_role, selected_name)
  ON CONFLICT (owner_code) DO UPDATE
    SET owner_name = EXCLUDED.owner_name, owner_role = EXCLUDED.owner_role;
  PERFORM 1 FROM public.wallet_accounts WHERE owner_code = selected_owner FOR UPDATE;

  SELECT max(created_at) INTO metrics_reset_at FROM public.admin_counter_resets;
  IF selected_owner = '__ADMIN__' THEN
    SELECT COALESCE(sum(amount), 0)::bigint INTO current_balance
    FROM public.wallet_adjustments
    WHERE owner_code = selected_owner
      AND (metrics_reset_at IS NULL OR created_at >= metrics_reset_at);
  ELSE
    PERFORM id FROM public.orders
    WHERE driver_code = selected_owner AND status = 'payee'
      AND (metrics_reset_at IS NULL OR paid_at >= metrics_reset_at)
    FOR UPDATE;
    SELECT (
      COALESCE(sum(delivery_driver_amount), 0)
      + COALESCE((
        SELECT sum(amount) FROM public.wallet_adjustments
        WHERE owner_code = selected_owner
          AND (metrics_reset_at IS NULL OR created_at >= metrics_reset_at)
      ), 0)
    )::bigint INTO current_balance
    FROM public.orders
    WHERE driver_code = selected_owner AND status = 'payee'
      AND (metrics_reset_at IS NULL OR paid_at >= metrics_reset_at);
  END IF;

  adjustment_amount := -current_balance;
  IF adjustment_amount = 0 THEN RETURN 0; END IF;
  INSERT INTO public.wallet_adjustments(owner_code, actor_code, action, amount, reason)
  VALUES (selected_owner, 'ADMIN', 'reset', adjustment_amount, trim(_reason));
  RETURN adjustment_amount;
END;
$$;

REVOKE ALL ON FUNCTION public.admin_wallet_reset_since_metrics(text, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.admin_wallet_reset_since_metrics(text, text) TO service_role;
