BEGIN;

ALTER TABLE public.plats
  ADD COLUMN IF NOT EXISTS ingredients text,
  ADD COLUMN IF NOT EXISTS portion text;

COMMIT;
