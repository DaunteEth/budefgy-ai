-- 20251002_table_recommendation_runs.sql
-- Idempotent schema for public.recommendation_runs
CREATE TABLE IF NOT EXISTS public.recommendation_runs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid,
  status text NOT NULL DEFAULT 'queued',
  meta jsonb NOT NULL DEFAULT '{}'::jsonb,
  started_at timestamptz NOT NULL DEFAULT now(),
  finished_at timestamptz
);

DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname='recommendation_runs_user_id_fkey') THEN
    ALTER TABLE public.recommendation_runs
      ADD CONSTRAINT recommendation_runs_user_id_fkey FOREIGN KEY (user_id) REFERENCES auth.users(id);
  END IF;
END $$;

ALTER TABLE public.recommendation_runs ENABLE ROW LEVEL SECURITY;
