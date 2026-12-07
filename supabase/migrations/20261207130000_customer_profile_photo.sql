ALTER TABLE public.access_codes
  ADD COLUMN IF NOT EXISTS customer_profile_photo_path text;

NOTIFY pgrst, 'reload schema';
