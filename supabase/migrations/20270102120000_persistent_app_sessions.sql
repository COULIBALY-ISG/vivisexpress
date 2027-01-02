BEGIN;

UPDATE public.short_sessions
SET expires_at = GREATEST(expires_at, now() + interval '10 years')
WHERE revoked = false
  AND expires_at > now();

COMMIT;
