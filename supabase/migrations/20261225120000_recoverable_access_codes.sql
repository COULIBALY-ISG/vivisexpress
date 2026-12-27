BEGIN;

ALTER TABLE public.access_code_credentials
  ADD COLUMN IF NOT EXISTS code_ciphertext text,
  ADD COLUMN IF NOT EXISTS code_nonce text,
  ADD COLUMN IF NOT EXISTS code_auth_tag text;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_constraint
    WHERE conrelid = 'public.access_code_credentials'::regclass
      AND conname = 'access_code_credentials_encrypted_secret_check'
  ) THEN
    ALTER TABLE public.access_code_credentials
      ADD CONSTRAINT access_code_credentials_encrypted_secret_check
      CHECK (
        (code_ciphertext IS NULL AND code_nonce IS NULL AND code_auth_tag IS NULL)
        OR (
          code_ciphertext IS NOT NULL
          AND code_nonce IS NOT NULL
          AND code_auth_tag IS NOT NULL
          AND code_ciphertext ~ '^[A-Za-z0-9+/]+={0,2}$'
          AND code_nonce ~ '^[0-9a-f]{24}$'
          AND code_auth_tag ~ '^[0-9a-f]{32}$'
        )
      );
  END IF;
END;
$$;

CREATE OR REPLACE FUNCTION public.replace_access_code_credential_encrypted(
  _account_code text,
  _code_prefix text,
  _code_hash text,
  _salt text,
  _code_ciphertext text,
  _code_nonce text,
  _code_auth_tag text
)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_id uuid;
  v_active boolean;
BEGIN
  IF _code_prefix IS NULL
    OR _code_hash IS NULL
    OR _salt IS NULL
    OR _code_ciphertext IS NULL
    OR _code_nonce IS NULL
    OR _code_auth_tag IS NULL
    OR _code_prefix !~ '^VV-[A-Z]{2}[A-Z0-9]{2}$'
    OR _code_hash !~ '^[0-9a-f]{64}$'
    OR _salt !~ '^[0-9a-f]{32}$'
    OR _code_ciphertext !~ '^[A-Za-z0-9+/]+={0,2}$'
    OR _code_nonce !~ '^[0-9a-f]{24}$'
    OR _code_auth_tag !~ '^[0-9a-f]{32}$' THEN
    RAISE EXCEPTION 'Invalid access credential';
  END IF;

  PERFORM pg_advisory_xact_lock(hashtextextended(_account_code, 0));
  SELECT active INTO v_active
  FROM public.access_codes
  WHERE code = _account_code
  FOR UPDATE;
  IF NOT FOUND OR NOT v_active THEN
    RAISE EXCEPTION 'Active access account not found';
  END IF;

  UPDATE public.access_code_credentials
  SET active = false
  WHERE account_code = _account_code AND active = true;
  UPDATE public.short_sessions
  SET revoked = true
  WHERE account_code = _account_code AND revoked = false;
  INSERT INTO public.access_code_credentials(
    account_code, code_prefix, code_hash, salt, code_ciphertext, code_nonce, code_auth_tag, active
  ) VALUES (
    _account_code, _code_prefix, _code_hash, _salt, _code_ciphertext, _code_nonce, _code_auth_tag, true
  )
  RETURNING id INTO v_id;
  RETURN v_id;
END;
$$;

CREATE OR REPLACE FUNCTION public.replace_access_code_credentials_batch(_credentials jsonb)
RETURNS integer
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_total integer;
  v_unique integer;
  v_credential record;
BEGIN
  IF jsonb_typeof(_credentials) IS DISTINCT FROM 'array' THEN
    RAISE EXCEPTION 'Invalid access credential batch';
  END IF;

  SELECT count(*)::integer, count(DISTINCT item.account_code)::integer
  INTO v_total, v_unique
  FROM jsonb_to_recordset(_credentials) AS item(
    account_code text,
    code_prefix text,
    code_hash text,
    salt text,
    code_ciphertext text,
    code_nonce text,
    code_auth_tag text
  );

  IF v_total > 5000 OR v_total <> v_unique THEN
    RAISE EXCEPTION 'Invalid access credential batch';
  END IF;

  FOR v_credential IN
    SELECT *
    FROM jsonb_to_recordset(_credentials) AS item(
      account_code text,
      code_prefix text,
      code_hash text,
      salt text,
      code_ciphertext text,
      code_nonce text,
      code_auth_tag text
    )
  LOOP
    PERFORM public.replace_access_code_credential_encrypted(
      v_credential.account_code,
      v_credential.code_prefix,
      v_credential.code_hash,
      v_credential.salt,
      v_credential.code_ciphertext,
      v_credential.code_nonce,
      v_credential.code_auth_tag
    );
  END LOOP;

  RETURN v_total;
END;
$$;

REVOKE ALL ON FUNCTION public.replace_access_code_credential_encrypted(text, text, text, text, text, text, text)
  FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.replace_access_code_credential_encrypted(text, text, text, text, text, text, text)
  TO service_role;
REVOKE ALL ON FUNCTION public.replace_access_code_credentials_batch(jsonb)
  FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.replace_access_code_credentials_batch(jsonb)
  TO service_role;

NOTIFY pgrst, 'reload schema';
COMMIT;
