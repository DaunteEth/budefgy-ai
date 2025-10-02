-- 20251001_set_updated_at_search_path.sql
-- Pin a fixed search_path for public.set_updated_at() to satisfy advisor
-- Idempotent: ALTER FUNCTION ... SET will overwrite safely if already set

DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM pg_proc p
    JOIN pg_namespace n ON n.oid = p.pronamespace
    WHERE n.nspname = 'public' AND p.proname = 'set_updated_at' AND pg_get_function_identity_arguments(p.oid) = ''
  ) THEN
    EXECUTE 'ALTER FUNCTION public.set_updated_at() SET search_path = public';
  END IF;
END$$;
