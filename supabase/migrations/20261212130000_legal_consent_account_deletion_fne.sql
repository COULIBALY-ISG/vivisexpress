BEGIN;

ALTER TABLE public.access_codes
  ADD COLUMN IF NOT EXISTS legal_terms_version text,
  ADD COLUMN IF NOT EXISTS legal_privacy_version text,
  ADD COLUMN IF NOT EXISTS legal_consent_at timestamptz,
  ADD COLUMN IF NOT EXISTS marketing_opt_in boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS account_deletion_requested_at timestamptz;

CREATE TABLE IF NOT EXISTS public.legal_consent_events (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  access_code text,
  auth_user_id uuid,
  account_role text NOT NULL,
  terms_version text NOT NULL,
  privacy_version text NOT NULL,
  marketing_opt_in boolean NOT NULL DEFAULT false,
  accepted_at timestamptz NOT NULL DEFAULT clock_timestamp(),
  source text NOT NULL DEFAULT 'application'
    CHECK (source IN ('application', 'signup', 'code_login', 'account_settings'))
);
CREATE INDEX IF NOT EXISTS legal_consent_events_code_idx
  ON public.legal_consent_events (access_code, accepted_at DESC);

CREATE TABLE IF NOT EXISTS public.account_deletion_requests (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  account_code text,
  auth_user_id uuid,
  account_role text NOT NULL,
  status text NOT NULL DEFAULT 'completed'
    CHECK (status IN ('auth_cleanup_pending', 'completed')),
  requested_at timestamptz NOT NULL DEFAULT clock_timestamp(),
  completed_at timestamptz
);
CREATE INDEX IF NOT EXISTS account_deletion_pending_idx
  ON public.account_deletion_requests (account_code, requested_at DESC)
  WHERE status = 'auth_cleanup_pending';

CREATE TABLE IF NOT EXISTS public.fne_issuer_settings (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  issuer_type text NOT NULL CHECK (issuer_type IN ('vivis', 'restaurant')),
  restaurant_id uuid REFERENCES public.restaurants(id) ON DELETE RESTRICT,
  enabled boolean NOT NULL DEFAULT false,
  updated_by_role text NOT NULL DEFAULT 'admin',
  updated_at timestamptz NOT NULL DEFAULT clock_timestamp(),
  CONSTRAINT fne_issuer_restaurant_pair_check CHECK (
    (issuer_type = 'vivis' AND restaurant_id IS NULL)
    OR (issuer_type = 'restaurant' AND restaurant_id IS NOT NULL)
  )
);
CREATE UNIQUE INDEX IF NOT EXISTS fne_vivis_issuer_unique
  ON public.fne_issuer_settings (issuer_type) WHERE issuer_type = 'vivis';
CREATE UNIQUE INDEX IF NOT EXISTS fne_restaurant_issuer_unique
  ON public.fne_issuer_settings (restaurant_id) WHERE issuer_type = 'restaurant';

ALTER TABLE public.restaurant_order_invoices
  ADD COLUMN IF NOT EXISTS fne_status text NOT NULL DEFAULT 'disabled',
  ADD COLUMN IF NOT EXISTS fne_number text,
  ADD COLUMN IF NOT EXISTS fne_qr_code_url text,
  ADD COLUMN IF NOT EXISTS fne_certified_at timestamptz,
  DROP CONSTRAINT IF EXISTS restaurant_order_invoices_fne_status_check,
  ADD CONSTRAINT restaurant_order_invoices_fne_status_check
    CHECK (fne_status IN ('disabled', 'configuration_required', 'submitted', 'certified', 'error'));

ALTER TABLE public.legal_consent_events ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.account_deletion_requests ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.fne_issuer_settings ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.legal_consent_events, public.account_deletion_requests, public.fne_issuer_settings FROM PUBLIC, anon, authenticated;
GRANT ALL ON TABLE public.legal_consent_events, public.account_deletion_requests, public.fne_issuer_settings TO service_role;
DROP POLICY IF EXISTS "Service manages legal consent events" ON public.legal_consent_events;
CREATE POLICY "Service manages legal consent events" ON public.legal_consent_events
  FOR ALL TO service_role USING (true) WITH CHECK (true);
DROP POLICY IF EXISTS "Service manages account deletion requests" ON public.account_deletion_requests;
CREATE POLICY "Service manages account deletion requests" ON public.account_deletion_requests
  FOR ALL TO service_role USING (true) WITH CHECK (true);
DROP POLICY IF EXISTS "Service manages FNE issuer settings" ON public.fne_issuer_settings;
CREATE POLICY "Service manages FNE issuer settings" ON public.fne_issuer_settings
  FOR ALL TO service_role USING (true) WITH CHECK (true);

CREATE OR REPLACE FUNCTION public.set_internal_invoice_fne_state()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE issuer_enabled boolean := false;
BEGIN
  IF NEW.invoice_type = 'restaurant_customer' THEN
    SELECT enabled INTO issuer_enabled
    FROM public.fne_issuer_settings
    WHERE issuer_type = 'restaurant' AND restaurant_id = NEW.restaurant_id;
  ELSE
    SELECT enabled INTO issuer_enabled
    FROM public.fne_issuer_settings
    WHERE issuer_type = 'vivis' AND restaurant_id IS NULL;
  END IF;
  NEW.fne_status := CASE WHEN COALESCE(issuer_enabled, false)
    THEN 'configuration_required' ELSE 'disabled' END;
  NEW.fne_number := NULL;
  NEW.fne_qr_code_url := NULL;
  NEW.fne_certified_at := NULL;
  RETURN NEW;
END;
$$;
DROP TRIGGER IF EXISTS restaurant_invoice_fne_state ON public.restaurant_order_invoices;
CREATE TRIGGER restaurant_invoice_fne_state
BEFORE INSERT ON public.restaurant_order_invoices
FOR EACH ROW EXECUTE FUNCTION public.set_internal_invoice_fne_state();
REVOKE ALL ON FUNCTION public.set_internal_invoice_fne_state() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.set_internal_invoice_fne_state() TO service_role;

CREATE OR REPLACE FUNCTION public.record_vivis_legal_consent(
  _code text,
  _auth_user_id uuid,
  _terms_version text,
  _privacy_version text,
  _marketing_opt_in boolean,
  _source text
)
RETURNS timestamptz
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  account_row public.access_codes%ROWTYPE;
  accepted_at timestamptz := clock_timestamp();
BEGIN
  IF _terms_version IS NULL OR _privacy_version IS NULL
    OR _source NOT IN ('application', 'signup', 'code_login', 'account_settings') THEN
    RAISE EXCEPTION 'Version ou source de consentement invalide';
  END IF;
  SELECT * INTO account_row
  FROM public.access_codes
  WHERE code = upper(trim(_code)) AND active = true
  FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Compte introuvable ou désactivé'; END IF;
  IF _auth_user_id IS NOT NULL AND account_row.auth_user_id IS DISTINCT FROM _auth_user_id THEN
    RAISE EXCEPTION 'Session non liée à ce compte';
  END IF;

  UPDATE public.access_codes
  SET legal_terms_version = _terms_version,
      legal_privacy_version = _privacy_version,
      legal_consent_at = accepted_at,
      marketing_opt_in = COALESCE(_marketing_opt_in, false)
  WHERE code = account_row.code;
  INSERT INTO public.legal_consent_events(
    access_code, auth_user_id, account_role, terms_version, privacy_version,
    marketing_opt_in, source, accepted_at
  ) VALUES (
    account_row.code, account_row.auth_user_id, account_row.role,
    _terms_version, _privacy_version, COALESCE(_marketing_opt_in, false), _source, accepted_at
  );
  RETURN accepted_at;
END;
$$;
REVOKE ALL ON FUNCTION public.record_vivis_legal_consent(text, uuid, text, text, boolean, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.record_vivis_legal_consent(text, uuid, text, text, boolean, text) TO service_role;

CREATE OR REPLACE FUNCTION public.anonymize_vivis_account(_code text)
RETURNS TABLE(request_id uuid, auth_user_id uuid, account_role text)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  selected_code text := upper(trim(_code));
  account_row public.access_codes%ROWTYPE;
  request_uuid uuid;
  order_row record;
BEGIN
  SELECT * INTO account_row
  FROM public.access_codes
  WHERE code = selected_code AND active = true
  FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Compte introuvable ou déjà désactivé'; END IF;

  INSERT INTO public.account_deletion_requests(account_code, auth_user_id, account_role, status)
  VALUES (
    selected_code,
    account_row.auth_user_id,
    account_row.role,
    CASE WHEN account_row.auth_user_id IS NULL THEN 'completed' ELSE 'auth_cleanup_pending' END
  )
  RETURNING id INTO request_uuid;

  DELETE FROM public.driver_push_queue q
  USING public.push_tokens p
  WHERE p.owner = selected_code AND p.token = q.token;
  DELETE FROM public.push_tokens WHERE owner = selected_code;
  DELETE FROM public.account_push_queue WHERE owner_code = selected_code;
  DELETE FROM public.notification_read_state WHERE owner_code = selected_code;
  DELETE FROM public.driver_push_queue WHERE target_driver_code = selected_code;
  DELETE FROM public.customer_delivery_locations WHERE client_code = selected_code;
  DELETE FROM public.restaurant_dish_likes WHERE client_code = selected_code;

  UPDATE public.restaurant_reviews
  SET client_code = 'SUPPRIME-' || replace(order_id::text, '-', ''), review = NULL
  WHERE client_code = selected_code;

  UPDATE public.orders
  SET client_code = CASE WHEN client_code = selected_code THEN 'SUPPRIME-' || replace(id::text, '-', '') ELSE client_code END,
      client_name = CASE WHEN client_code = selected_code THEN 'Compte supprimé' ELSE client_name END,
      delivery_contact = CASE WHEN client_code = selected_code THEN NULL ELSE delivery_contact END,
      address = CASE WHEN client_code = selected_code THEN NULL ELSE address END,
      lat = CASE WHEN client_code = selected_code THEN NULL ELSE lat END,
      lng = CASE WHEN client_code = selected_code THEN NULL ELSE lng END,
      driver_lat = CASE WHEN driver_code = selected_code OR client_code = selected_code THEN NULL ELSE driver_lat END,
      driver_lng = CASE WHEN driver_code = selected_code OR client_code = selected_code THEN NULL ELSE driver_lng END,
      driver_location_updated_at = CASE WHEN driver_code = selected_code OR client_code = selected_code THEN NULL ELSE driver_location_updated_at END,
      gps_tracking_enabled = CASE WHEN client_code = selected_code OR driver_code = selected_code THEN false ELSE gps_tracking_enabled END,
      driver_name = CASE WHEN driver_code = selected_code THEN 'Livreur supprimé' ELSE driver_name END,
      review = CASE WHEN client_code = selected_code OR driver_code = selected_code THEN NULL ELSE review END
  WHERE client_code = selected_code OR driver_code = selected_code;

  UPDATE public.admin_order_events event
  SET client_name = orders.client_name,
      client_code = orders.client_code,
      driver_code = orders.driver_code
  FROM public.orders
  WHERE event.order_id = orders.id
    AND (orders.client_code = 'SUPPRIME-' || replace(orders.id::text, '-', '')
      OR orders.driver_code = selected_code);

  UPDATE public.restaurant_order_invoices invoice
  SET recipient_name = 'Compte supprimé', recipient_phone = NULL
  WHERE invoice.invoice_type = 'restaurant_customer'
    AND invoice.order_id IN (
      SELECT orders.id FROM public.orders
      WHERE orders.client_code = 'SUPPRIME-' || replace(orders.id::text, '-', '')
    );

  IF account_row.role IN ('restaurant', 'restaurateur', 'restaurateur_equipe')
    AND account_row.restaurant_id IS NOT NULL THEN
    UPDATE public.restaurants
    SET statut = 'suspendu', ouvert = false, telephone = NULL,
        postal_address = NULL, manager_name = NULL, repere = NULL,
        adresse = NULL, quartier = NULL, latitude = NULL, longitude = NULL,
        updated_at = clock_timestamp()
    WHERE id = account_row.restaurant_id;
    UPDATE public.fne_issuer_settings SET enabled = false, updated_at = clock_timestamp()
    WHERE issuer_type = 'restaurant' AND restaurant_id = account_row.restaurant_id;
  END IF;

  UPDATE public.order_refusals
  SET driver_name = 'Livreur supprimé'
  WHERE driver_code = selected_code AND account_row.role = 'livreur';

  UPDATE public.legal_consent_events
  SET access_code = NULL, auth_user_id = NULL
  WHERE access_code = selected_code;

  UPDATE public.access_codes
  SET active = false,
      available = false,
      name = 'Compte supprimé',
      auth_user_id = NULL,
      account_email = NULL,
      account_phone = NULL,
      postal_address = NULL,
      customer_profile_photo_path = NULL,
      driver_legal_name = NULL,
      driver_birth_date = NULL,
      driver_nationality = NULL,
      driver_phone = NULL,
      driver_identity_type = NULL,
      driver_identity_number = NULL,
      driver_identity_expires_at = NULL,
      driver_license_number = NULL,
      driver_license_category = NULL,
      driver_license_expires_at = NULL,
      driver_vehicle_type = NULL,
      driver_vehicle_model = NULL,
      driver_vehicle_registration = NULL,
      driver_emergency_name = NULL,
      driver_emergency_phone = NULL,
      driver_profile_photo_path = NULL,
      driver_identity_document_path = NULL,
      driver_license_document_path = NULL,
      manager_name = NULL,
      marketing_opt_in = false,
      legal_consent_version = NULL,
      legal_privacy_version = NULL,
      legal_consent_at = NULL,
      account_deletion_requested_at = clock_timestamp()
  WHERE code = selected_code;

  UPDATE public.wallet_accounts
  SET owner_name = 'Compte supprimé'
  WHERE owner_code = selected_code;

  IF account_row.auth_user_id IS NULL THEN
    UPDATE public.account_deletion_requests
    SET account_code = NULL, completed_at = clock_timestamp()
    WHERE id = request_uuid;
  END IF;

  RETURN QUERY SELECT request_uuid, account_row.auth_user_id, account_row.role;
END;
$$;

REVOKE ALL ON FUNCTION public.anonymize_vivis_account(text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.anonymize_vivis_account(text) TO service_role;

NOTIFY pgrst, 'reload schema';
COMMIT;
