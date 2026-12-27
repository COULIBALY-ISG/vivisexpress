BEGIN;

CREATE TABLE IF NOT EXISTS public.access_code_credentials (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  account_code text NOT NULL REFERENCES public.access_codes(code) ON DELETE CASCADE,
  code_prefix text NOT NULL CHECK (code_prefix ~ '^VV-[A-Z]{2}[A-Z0-9]{2}$'),
  code_hash text NOT NULL CHECK (code_hash ~ '^[0-9a-f]{64}$'),
  salt text NOT NULL CHECK (salt ~ '^[0-9a-f]{32}$'),
  active boolean NOT NULL DEFAULT true,
  expires_at timestamptz,
  last_used_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS access_code_credentials_prefix_active_idx
  ON public.access_code_credentials(code_prefix, created_at DESC)
  WHERE active = true;

CREATE UNIQUE INDEX IF NOT EXISTS access_code_credentials_one_active_per_account
  ON public.access_code_credentials(account_code)
  WHERE active = true;

CREATE TABLE IF NOT EXISTS public.auth_audit_logs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  identifier_hash text NOT NULL,
  ip_hash text NOT NULL,
  attempt_type text NOT NULL CHECK (attempt_type IN ('code_login', 'admin_login', 'admin_mfa')),
  success boolean NOT NULL DEFAULT false,
  user_agent_hash text,
  failure_reason text,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS auth_audit_logs_ip_recent_idx
  ON public.auth_audit_logs(ip_hash, attempt_type, created_at DESC)
  WHERE success = false;
CREATE INDEX IF NOT EXISTS auth_audit_logs_identifier_recent_idx
  ON public.auth_audit_logs(identifier_hash, attempt_type, created_at DESC)
  WHERE success = false;

CREATE TABLE IF NOT EXISTS public.short_sessions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  account_code text REFERENCES public.access_codes(code) ON DELETE CASCADE,
  auth_user_id uuid,
  role text NOT NULL,
  token_hash text NOT NULL UNIQUE CHECK (token_hash ~ '^[0-9a-f]{64}$'),
  aal text NOT NULL DEFAULT 'aal1' CHECK (aal IN ('aal1', 'aal2')),
  expires_at timestamptz NOT NULL,
  revoked boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now(),
  CHECK (num_nonnulls(account_code, auth_user_id) = 1)
);

CREATE INDEX IF NOT EXISTS short_sessions_active_token_idx
  ON public.short_sessions(token_hash, expires_at)
  WHERE revoked = false;

CREATE OR REPLACE FUNCTION public.replace_access_code_credential(
  _account_code text,
  _code_prefix text,
  _code_hash text,
  _salt text
)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_id uuid;
BEGIN
  IF _code_prefix !~ '^VV-[A-Z]{2}[A-Z0-9]{2}$'
    OR _code_hash !~ '^[0-9a-f]{64}$'
    OR _salt !~ '^[0-9a-f]{32}$' THEN
    RAISE EXCEPTION 'Invalid access credential';
  END IF;
  PERFORM pg_advisory_xact_lock(hashtextextended(_account_code, 0));
  UPDATE public.access_code_credentials
  SET active = false
  WHERE account_code = _account_code AND active = true;
  UPDATE public.short_sessions
  SET revoked = true
  WHERE account_code = _account_code AND revoked = false;
  INSERT INTO public.access_code_credentials(account_code, code_prefix, code_hash, salt, active)
  VALUES (_account_code, _code_prefix, _code_hash, _salt, true)
  RETURNING id INTO v_id;
  RETURN v_id;
END;
$$;

ALTER TABLE public.access_code_credentials ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.auth_audit_logs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.short_sessions ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON TABLE public.access_code_credentials, public.auth_audit_logs, public.short_sessions
  FROM PUBLIC, anon, authenticated;
GRANT ALL ON TABLE public.access_code_credentials, public.auth_audit_logs, public.short_sessions
  TO service_role;

CREATE OR REPLACE FUNCTION public.begin_auth_attempt(
  _identifier_hash text,
  _ip_hash text,
  _attempt_type text,
  _user_agent_hash text DEFAULT NULL
)
RETURNS TABLE(attempt_id uuid, allowed boolean)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_ip_failures integer;
  v_pair_failures integer;
  v_attempt_id uuid;
BEGIN
  IF _identifier_hash !~ '^[0-9a-f]{64}$'
    OR _ip_hash !~ '^[0-9a-f]{64}$'
    OR _attempt_type NOT IN ('code_login', 'admin_login', 'admin_mfa') THEN
    RAISE EXCEPTION 'Invalid authentication attempt';
  END IF;

  PERFORM pg_advisory_xact_lock(hashtextextended(_ip_hash, 0));

  SELECT count(*)::integer INTO v_ip_failures
  FROM public.auth_audit_logs
  WHERE ip_hash = _ip_hash AND attempt_type = _attempt_type
    AND success = false AND failure_reason IS DISTINCT FROM 'rate_limit_exceeded'
    AND created_at > now() - interval '15 minutes';

  SELECT count(*)::integer INTO v_pair_failures
  FROM public.auth_audit_logs
  WHERE ip_hash = _ip_hash AND identifier_hash = _identifier_hash
    AND attempt_type = _attempt_type AND success = false
    AND failure_reason IS DISTINCT FROM 'rate_limit_exceeded'
    AND created_at > now() - interval '15 minutes';

  IF v_ip_failures >= 20 OR v_pair_failures >= 5 THEN
    RETURN QUERY SELECT NULL::uuid, false;
    RETURN;
  END IF;

  INSERT INTO public.auth_audit_logs(identifier_hash, ip_hash, attempt_type, success, user_agent_hash, failure_reason)
  VALUES (_identifier_hash, _ip_hash, _attempt_type, false, _user_agent_hash, 'pending')
  RETURNING id INTO v_attempt_id;

  RETURN QUERY SELECT v_attempt_id, true;
END;
$$;

CREATE OR REPLACE FUNCTION public.finish_auth_attempt(
  _attempt_id uuid,
  _success boolean,
  _failure_reason text DEFAULT NULL
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
BEGIN
  UPDATE public.auth_audit_logs
  SET success = _success,
      failure_reason = CASE WHEN _success THEN NULL ELSE left(COALESCE(_failure_reason, 'invalid_credentials'), 100) END
  WHERE id = _attempt_id AND failure_reason = 'pending';
  IF NOT FOUND THEN RAISE EXCEPTION 'Authentication attempt not found'; END IF;
END;
$$;

REVOKE ALL ON FUNCTION public.begin_auth_attempt(text, text, text, text)
  FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.begin_auth_attempt(text, text, text, text)
  TO service_role;
REVOKE ALL ON FUNCTION public.finish_auth_attempt(uuid, boolean, text)
  FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.finish_auth_attempt(uuid, boolean, text)
  TO service_role;
REVOKE ALL ON FUNCTION public.replace_access_code_credential(text, text, text, text)
  FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.replace_access_code_credential(text, text, text, text)
  TO service_role;

NOTIFY pgrst, 'reload schema';
COMMIT;
