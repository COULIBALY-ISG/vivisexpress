CREATE TABLE IF NOT EXISTS public.profiles (
  id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  display_name text,
  created_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.profiles FROM PUBLIC, anon, authenticated;
GRANT SELECT ON TABLE public.profiles TO authenticated;
GRANT ALL ON TABLE public.profiles TO service_role;
DROP POLICY IF EXISTS "Users read their own profile" ON public.profiles;
CREATE POLICY "Users read their own profile" ON public.profiles
  FOR SELECT TO authenticated USING (id = auth.uid());

CREATE OR REPLACE FUNCTION public.create_profile_for_auth_user()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
BEGIN
  INSERT INTO public.profiles (id, display_name)
  VALUES (
    NEW.id,
    COALESCE(
      NULLIF(BTRIM(NEW.raw_user_meta_data->>'full_name'), ''),
      NULLIF(BTRIM(NEW.raw_user_meta_data->>'name'), ''),
      NULLIF(BTRIM(NEW.email), '')
    )
  )
  ON CONFLICT (id) DO NOTHING;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS create_profile_after_auth_user_insert ON auth.users;
CREATE TRIGGER create_profile_after_auth_user_insert
  AFTER INSERT ON auth.users
  FOR EACH ROW EXECUTE FUNCTION public.create_profile_for_auth_user();
REVOKE ALL ON FUNCTION public.create_profile_for_auth_user() FROM PUBLIC, anon, authenticated;

INSERT INTO public.profiles (id, display_name)
SELECT
  users.id,
  COALESCE(
    NULLIF(BTRIM(users.raw_user_meta_data->>'full_name'), ''),
    NULLIF(BTRIM(users.raw_user_meta_data->>'name'), ''),
    NULLIF(BTRIM(users.email), '')
  )
FROM auth.users AS users
ON CONFLICT (id) DO NOTHING;

CREATE TABLE IF NOT EXISTS public.client_addresses (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  label text NOT NULL,
  icon_type text NOT NULL CHECK (icon_type IN ('home', 'work', 'other')),
  neighborhood text NOT NULL,
  landmark text NOT NULL,
  latitude double precision,
  longitude double precision,
  is_default boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT client_addresses_label_check CHECK (length(trim(label)) BETWEEN 1 AND 60),
  CONSTRAINT client_addresses_neighborhood_check CHECK (length(trim(neighborhood)) BETWEEN 1 AND 100),
  CONSTRAINT client_addresses_landmark_check CHECK (length(trim(landmark)) BETWEEN 1 AND 180),
  CONSTRAINT client_addresses_coordinates_pair_check CHECK ((latitude IS NULL) = (longitude IS NULL)),
  CONSTRAINT client_addresses_latitude_check CHECK (latitude IS NULL OR latitude BETWEEN -90 AND 90),
  CONSTRAINT client_addresses_longitude_check CHECK (longitude IS NULL OR longitude BETWEEN -180 AND 180)
);

CREATE INDEX IF NOT EXISTS client_addresses_user_created_idx
  ON public.client_addresses (user_id, created_at);
CREATE UNIQUE INDEX IF NOT EXISTS client_addresses_one_default_per_user_idx
  ON public.client_addresses (user_id) WHERE is_default;

ALTER TABLE public.client_addresses ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.client_addresses FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.client_addresses TO authenticated;
GRANT ALL ON TABLE public.client_addresses TO service_role;
DROP POLICY IF EXISTS "Clients read their own addresses" ON public.client_addresses;
DROP POLICY IF EXISTS "Clients create their own addresses" ON public.client_addresses;
DROP POLICY IF EXISTS "Clients update their own addresses" ON public.client_addresses;
DROP POLICY IF EXISTS "Clients delete their own addresses" ON public.client_addresses;
CREATE POLICY "Clients read their own addresses" ON public.client_addresses
  FOR SELECT TO authenticated USING (user_id = auth.uid());
CREATE POLICY "Clients create their own addresses" ON public.client_addresses
  FOR INSERT TO authenticated WITH CHECK (user_id = auth.uid());
CREATE POLICY "Clients update their own addresses" ON public.client_addresses
  FOR UPDATE TO authenticated USING (user_id = auth.uid()) WITH CHECK (user_id = auth.uid());
CREATE POLICY "Clients delete their own addresses" ON public.client_addresses
  FOR DELETE TO authenticated USING (user_id = auth.uid());

INSERT INTO public.client_addresses (user_id, label, icon_type, neighborhood, landmark, latitude, longitude, is_default, created_at)
SELECT
  account.auth_user_id,
  'Maison',
  'home',
  BTRIM(SPLIT_PART(SPLIT_PART(location.address, ' · ', 1), 'Quartier ', 2)),
  BTRIM(SUBSTRING(location.address FROM POSITION(' · ' IN location.address) + 3)),
  location.lat,
  location.lng,
  true,
  location.updated_at
FROM public.customer_delivery_locations AS location
JOIN public.access_codes AS account ON account.code = location.client_code
JOIN public.profiles AS profile ON profile.id = account.auth_user_id
WHERE account.role IN ('client', 'particulier')
  AND account.auth_user_id IS NOT NULL
  AND location.address LIKE 'Quartier % · %'
  AND BTRIM(SPLIT_PART(SPLIT_PART(location.address, ' · ', 1), 'Quartier ', 2)) <> ''
  AND BTRIM(SUBSTRING(location.address FROM POSITION(' · ' IN location.address) + 3)) <> ''
ON CONFLICT DO NOTHING;

ALTER TABLE public.orders
  ADD COLUMN IF NOT EXISTS delivery_address_label text,
  ADD COLUMN IF NOT EXISTS delivery_landmark text;

CREATE OR REPLACE FUNCTION public.create_restaurant_order_idempotent(
  _code text,
  _restaurant_id uuid,
  _address text,
  _coordinates jsonb,
  _delivery_contact text,
  _payment_mode text,
  _delivery_fee integer,
  _payment_method text,
  _payment_reference text,
  _lines jsonb,
  _request_key uuid,
  _calculated_delivery_fee integer,
  _delivery_quartier text,
  _delivery_zone text,
  _delivery_distance_km numeric,
  _delivery_night boolean,
  _delivery_difficult_access boolean,
  _delivery_address_label text,
  _delivery_landmark text
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  created_order jsonb;
  created_id uuid;
BEGIN
  IF length(trim(COALESCE(_delivery_address_label, ''))) NOT BETWEEN 1 AND 60
    OR length(trim(COALESCE(_delivery_landmark, ''))) NOT BETWEEN 1 AND 180
  THEN
    RAISE EXCEPTION 'Libellé et point de repère requis';
  END IF;

  created_order := public.create_restaurant_order_idempotent(
    _code, _restaurant_id, _address, _coordinates, _delivery_contact,
    _payment_mode, _delivery_fee, _payment_method, _payment_reference,
    _lines, _request_key, _calculated_delivery_fee, _delivery_quartier,
    _delivery_zone, _delivery_distance_km, _delivery_night,
    _delivery_difficult_access
  );

  IF created_order->>'reused' IS DISTINCT FROM 'true' THEN
    created_id := (created_order->>'id')::uuid;
    UPDATE public.orders
    SET delivery_quartier = COALESCE(NULLIF(BTRIM(_delivery_quartier), ''), delivery_quartier),
        delivery_address_label = BTRIM(_delivery_address_label),
        delivery_landmark = BTRIM(_delivery_landmark)
    WHERE id = created_id AND client_code = UPPER(TRIM(_code));
    IF NOT FOUND THEN RAISE EXCEPTION 'Impossible d’enregistrer l’adresse de commande'; END IF;
  END IF;

  RETURN created_order;
END;
$$;

REVOKE ALL ON FUNCTION public.create_restaurant_order_idempotent(text, uuid, text, jsonb, text, text, integer, text, text, jsonb, uuid, integer, text, text, numeric, boolean, boolean, text, text)
  FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.create_restaurant_order_idempotent(text, uuid, text, jsonb, text, text, integer, text, text, jsonb, uuid, integer, text, text, numeric, boolean, boolean, text, text)
  TO service_role;

NOTIFY pgrst, 'reload schema';
