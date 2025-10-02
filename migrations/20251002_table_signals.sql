-- 20251002_table_signals.sql
-- Idempotent schema for public.signals
CREATE TABLE IF NOT EXISTS public.signals (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL,
  kind text NOT NULL,
  entity_type text,
  entity_id uuid,
  severity public.signal_severity NOT NULL DEFAULT 'info',
  score numeric NOT NULL DEFAULT 0,
  cycle_window daterange,
  time_relevance jsonb NOT NULL DEFAULT '{}'::jsonb,
  context jsonb NOT NULL DEFAULT '{}'::jsonb,
  status text NOT NULL DEFAULT 'open',
  created_at timestamptz NOT NULL DEFAULT now(),
  expires_at timestamptz
);

DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname='signals_user_id_fkey') THEN
    ALTER TABLE public.signals
      ADD CONSTRAINT signals_user_id_fkey FOREIGN KEY (user_id) REFERENCES auth.users(id);
  END IF;
END $$;

ALTER TABLE public.signals ENABLE ROW LEVEL SECURITY;
