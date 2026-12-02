ALTER TABLE public.access_codes
  ADD COLUMN IF NOT EXISTS auth_user_id uuid,
  ADD COLUMN IF NOT EXISTS account_email text,
  ADD COLUMN IF NOT EXISTS account_phone text;

CREATE UNIQUE INDEX IF NOT EXISTS access_codes_auth_user_id_unique
  ON public.access_codes(auth_user_id)
  WHERE auth_user_id IS NOT NULL;

CREATE OR REPLACE FUNCTION public.create_customer_access_code(
  _auth_user_id uuid,
  _name text,
  _initials text,
  _email text,
  _phone text
)
RETURNS text
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, auth, pg_temp
AS $$
DECLARE
  v_code text;
BEGIN
  IF _auth_user_id IS NULL
    OR _name IS NULL
    OR length(trim(_name)) NOT BETWEEN 2 AND 80
    OR _initials IS NULL
    OR _initials !~ '^[A-Z0-9]{2}$'
    OR _phone IS NULL
    OR length(trim(_phone)) NOT BETWEEN 8 AND 30
  THEN
    RAISE EXCEPTION 'Invalid customer account details';
  END IF;

  PERFORM 1 FROM auth.users WHERE id = _auth_user_id FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Customer auth user not found';
  END IF;

  SELECT code INTO v_code
  FROM public.access_codes
  WHERE auth_user_id = _auth_user_id;

  IF FOUND THEN
    UPDATE public.access_codes
    SET name = trim(_name),
        account_email = NULLIF(trim(COALESCE(_email, '')), ''),
        account_phone = trim(_phone)
    WHERE code = v_code;
    RETURN v_code;
  END IF;

  v_code := public.create_access_code('client', trim(_name), _initials, NULL);

  UPDATE public.access_codes
  SET auth_user_id = _auth_user_id,
      account_email = NULLIF(trim(COALESCE(_email, '')), ''),
      account_phone = trim(_phone)
  WHERE code = v_code;

  RETURN v_code;
END;
$$;

REVOKE ALL ON FUNCTION public.create_customer_access_code(uuid, text, text, text, text)
  FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.create_customer_access_code(uuid, text, text, text, text)
  TO service_role;

NOTIFY pgrst, 'reload schema';
