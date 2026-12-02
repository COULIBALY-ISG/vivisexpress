CREATE TABLE IF NOT EXISTS public.access_code_counters (
  code_year integer PRIMARY KEY CHECK (code_year BETWEEN 2000 AND 9999),
  last_number integer NOT NULL CHECK (last_number > 0)
);

REVOKE ALL ON TABLE public.access_code_counters FROM PUBLIC, anon, authenticated;
GRANT ALL ON TABLE public.access_code_counters TO service_role;

ALTER TABLE public.access_code_counters ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Service manages access code counters" ON public.access_code_counters;
CREATE POLICY "Service manages access code counters" ON public.access_code_counters
  FOR ALL TO service_role USING (true) WITH CHECK (true);

CREATE OR REPLACE FUNCTION public.create_access_code(
  _role text,
  _name text,
  _initials text,
  _restaurant_id uuid DEFAULT NULL
)
RETURNS text
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_now timestamptz := clock_timestamp();
  v_year integer;
  v_month integer;
  v_month_code text;
  v_role_prefix text;
  v_number integer;
  v_code text;
BEGIN
  v_role_prefix := CASE _role
    WHEN 'livreur' THEN 'LV'
    WHEN 'distributeur' THEN 'DI'
    WHEN 'fournisseur' THEN 'FO'
    WHEN 'client' THEN 'CL'
    WHEN 'restaurant' THEN 'RE'
    WHEN 'restaurateur' THEN 'RS'
    WHEN 'particulier' THEN 'PA'
    ELSE NULL
  END;

  IF v_role_prefix IS NULL THEN
    RAISE EXCEPTION 'Unsupported access-code role';
  END IF;
  IF _initials !~ '^[A-Z0-9]{2}$' THEN
    RAISE EXCEPTION 'Access-code initials must contain two uppercase letters or digits';
  END IF;
  IF length(trim(_name)) NOT BETWEEN 2 AND 80 THEN
    RAISE EXCEPTION 'Access-code name must contain between 2 and 80 characters';
  END IF;
  IF (_role = 'restaurateur') IS DISTINCT FROM (_restaurant_id IS NOT NULL) THEN
    RAISE EXCEPTION 'Only restaurateur access codes may be linked to a restaurant';
  END IF;

  v_year := extract(year FROM (v_now AT TIME ZONE 'UTC'))::integer;
  v_month := extract(month FROM (v_now AT TIME ZONE 'UTC'))::integer;
  v_month_code := CASE v_month
    WHEN 1 THEN 'JA'
    WHEN 2 THEN 'FE'
    WHEN 3 THEN 'MA'
    WHEN 4 THEN 'AV'
    WHEN 5 THEN 'MA'
    WHEN 6 THEN 'JU'
    WHEN 7 THEN 'JU'
    WHEN 8 THEN 'AO'
    WHEN 9 THEN 'SE'
    WHEN 10 THEN 'OC'
    WHEN 11 THEN 'NO'
    WHEN 12 THEN 'DE'
  END;

  LOOP
    INSERT INTO public.access_code_counters(code_year, last_number)
    VALUES (v_year, 1)
    ON CONFLICT (code_year)
    DO UPDATE SET last_number = public.access_code_counters.last_number + 1
    RETURNING last_number INTO v_number;

    v_code := format(
      'VV-%s%s%s%s%s',
      v_role_prefix,
      _initials,
      lpad((v_year % 100)::text, 2, '0'),
      v_month_code,
      lpad(v_number::text, 2, '0')
    );

    INSERT INTO public.access_codes(code, role, name, restaurant_id)
    VALUES (v_code, _role, trim(_name), _restaurant_id)
    ON CONFLICT (code) DO NOTHING;

    IF FOUND THEN
      RETURN v_code;
    END IF;
  END LOOP;
END;
$$;

REVOKE ALL ON FUNCTION public.create_access_code(text, text, text, uuid)
  FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.create_access_code(text, text, text, uuid)
  TO service_role;

NOTIFY pgrst, 'reload schema';
