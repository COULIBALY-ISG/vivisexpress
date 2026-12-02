ALTER TABLE public.access_codes
  ADD COLUMN IF NOT EXISTS driver_legal_name text,
  ADD COLUMN IF NOT EXISTS driver_birth_date date,
  ADD COLUMN IF NOT EXISTS driver_nationality text,
  ADD COLUMN IF NOT EXISTS driver_phone text,
  ADD COLUMN IF NOT EXISTS driver_identity_type text,
  ADD COLUMN IF NOT EXISTS driver_identity_number text,
  ADD COLUMN IF NOT EXISTS driver_identity_expires_at date,
  ADD COLUMN IF NOT EXISTS driver_license_number text,
  ADD COLUMN IF NOT EXISTS driver_license_category text,
  ADD COLUMN IF NOT EXISTS driver_license_expires_at date,
  ADD COLUMN IF NOT EXISTS driver_vehicle_type text,
  ADD COLUMN IF NOT EXISTS driver_vehicle_registration text,
  ADD COLUMN IF NOT EXISTS driver_emergency_name text,
  ADD COLUMN IF NOT EXISTS driver_emergency_phone text,
  ADD COLUMN IF NOT EXISTS driver_profile_photo_path text,
  ADD COLUMN IF NOT EXISTS driver_identity_document_path text,
  ADD COLUMN IF NOT EXISTS driver_license_document_path text;

INSERT INTO storage.buckets(id, name, public, file_size_limit, allowed_mime_types)
VALUES (
  'driver_private_files',
  'driver_private_files',
  false,
  8388608,
  ARRAY['image/jpeg','image/png','image/webp','application/pdf']
)
ON CONFLICT (id) DO UPDATE SET
  public = false,
  file_size_limit = EXCLUDED.file_size_limit,
  allowed_mime_types = EXCLUDED.allowed_mime_types;

DROP POLICY IF EXISTS "Service manages driver private files" ON storage.objects;
CREATE POLICY "Service manages driver private files" ON storage.objects
  FOR ALL TO service_role
  USING (bucket_id = 'driver_private_files')
  WITH CHECK (bucket_id = 'driver_private_files');
