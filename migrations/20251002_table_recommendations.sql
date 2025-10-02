-- 20251002_table_recommendations.sql
-- Idempotent schema for public.recommendations
CREATE TABLE IF NOT EXISTS public.recommendations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL,
  signal_id uuid,
  title text NOT NULL,
  body text,
  action text,
  target_type text,
  target_id uuid,
  status public.recommendation_status NOT NULL DEFAULT 'pending',
  priority int4 NOT NULL DEFAULT 100,
  engagement jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  expires_at timestamptz,
  reco_hash text
);

DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname='recommendations_user_id_fkey') THEN
    ALTER TABLE public.recommendations
      ADD CONSTRAINT recommendations_user_id_fkey FOREIGN KEY (user_id) REFERENCES auth.users(id);
  END IF;
END $$;

DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname='recommendations_signal_id_fkey') THEN
    ALTER TABLE public.recommendations
      ADD CONSTRAINT recommendations_signal_id_fkey FOREIGN KEY (signal_id) REFERENCES public.signals(id);
  END IF;
END $$;

ALTER TABLE public.recommendations ENABLE ROW LEVEL SECURITY;
