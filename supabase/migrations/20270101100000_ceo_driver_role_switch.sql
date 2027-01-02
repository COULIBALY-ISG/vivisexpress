BEGIN;

ALTER TABLE public.access_codes
  ADD COLUMN IF NOT EXISTS allowed_roles text[] NOT NULL DEFAULT '{}'::text[],
  ADD COLUMN IF NOT EXISTS linked_driver_code text REFERENCES public.access_codes(code) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS linked_restaurant_code text REFERENCES public.access_codes(code) ON DELETE SET NULL;

UPDATE public.access_codes
SET allowed_roles = CASE
  WHEN role = 'livreur' THEN ARRAY['driver']::text[]
  ELSE ARRAY[role]::text[]
END
WHERE cardinality(allowed_roles) = 0;

CREATE OR REPLACE FUNCTION public.default_access_code_allowed_roles()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public, pg_temp
AS $$
BEGIN
  IF TG_OP = 'INSERT' OR NEW.role IS DISTINCT FROM OLD.role OR cardinality(NEW.allowed_roles) = 0 THEN
    NEW.allowed_roles := CASE
      WHEN NEW.role = 'livreur' THEN ARRAY['driver']::text[]
      WHEN NEW.role = 'restaurateur' THEN ARRAY['restaurant']::text[]
      ELSE ARRAY[NEW.role]::text[]
    END;
  ELSIF NEW.role = 'ceo' THEN
    IF NEW.linked_driver_code IS NULL THEN NEW.allowed_roles := array_remove(NEW.allowed_roles, 'driver'); END IF;
    IF NEW.linked_restaurant_code IS NULL THEN NEW.allowed_roles := array_remove(NEW.allowed_roles, 'restaurant'); END IF;
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS access_codes_default_allowed_roles ON public.access_codes;
CREATE TRIGGER access_codes_default_allowed_roles
  BEFORE INSERT OR UPDATE OF role, allowed_roles, linked_driver_code, linked_restaurant_code ON public.access_codes
  FOR EACH ROW EXECUTE FUNCTION public.default_access_code_allowed_roles();

ALTER TABLE public.access_codes
  DROP CONSTRAINT IF EXISTS access_codes_allowed_roles_check,
  DROP CONSTRAINT IF EXISTS access_codes_linked_driver_role_check,
  DROP CONSTRAINT IF EXISTS access_codes_linked_restaurant_role_check,
  DROP CONSTRAINT IF EXISTS access_codes_ceo_driver_link_check;

ALTER TABLE public.access_codes
  ADD CONSTRAINT access_codes_allowed_roles_check
    CHECK (cardinality(allowed_roles) > 0 AND allowed_roles <@ ARRAY[
      'ceo', 'admin', 'driver', 'distributeur', 'fournisseur', 'client', 'restaurant',
      'restaurateur', 'restaurateur_equipe', 'particulier'
    ]::text[]),
  ADD CONSTRAINT access_codes_linked_driver_role_check
    CHECK (linked_driver_code IS NULL OR role = 'ceo'),
  ADD CONSTRAINT access_codes_linked_restaurant_role_check
    CHECK (linked_restaurant_code IS NULL OR role = 'ceo'),
  ADD CONSTRAINT access_codes_ceo_driver_link_check
    CHECK (role <> 'ceo' OR (
      'ceo' = ANY(allowed_roles)
      AND ('driver' = ANY(allowed_roles)) = (linked_driver_code IS NOT NULL)
      AND ('restaurant' = ANY(allowed_roles)) = (linked_restaurant_code IS NOT NULL)
    ));

CREATE UNIQUE INDEX IF NOT EXISTS access_codes_unique_ceo_driver_link_idx
  ON public.access_codes(linked_driver_code)
  WHERE role = 'ceo' AND linked_driver_code IS NOT NULL;

CREATE UNIQUE INDEX IF NOT EXISTS access_codes_unique_ceo_restaurant_link_idx
  ON public.access_codes(linked_restaurant_code)
  WHERE role = 'ceo' AND linked_restaurant_code IS NOT NULL;

ALTER TABLE public.short_sessions
  ADD COLUMN IF NOT EXISTS active_view text,
  ADD COLUMN IF NOT EXISTS verified_admin_user_id uuid REFERENCES auth.users(id) ON DELETE SET NULL;

ALTER TABLE public.short_sessions
  DROP CONSTRAINT IF EXISTS short_sessions_active_view_check,
  DROP CONSTRAINT IF EXISTS short_sessions_verified_admin_user_check,
  ADD CONSTRAINT short_sessions_active_view_check
    CHECK (active_view IS NULL OR active_view IN ('ceo', 'driver', 'admin', 'restaurant')),
  ADD CONSTRAINT short_sessions_verified_admin_user_check
    CHECK (verified_admin_user_id IS NULL OR account_code IS NOT NULL);

COMMIT;
