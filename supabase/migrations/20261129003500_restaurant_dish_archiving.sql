BEGIN;

ALTER TABLE public.plats
  ADD COLUMN IF NOT EXISTS archived_at timestamptz;

COMMIT;
