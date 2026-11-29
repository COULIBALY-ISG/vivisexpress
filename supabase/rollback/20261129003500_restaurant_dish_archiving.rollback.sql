BEGIN;

ALTER TABLE public.plats
  DROP COLUMN IF EXISTS archived_at;

COMMIT;
