-- 20251002_table_strategy_config.sql
-- Idempotent schema for public.strategy_config
CREATE TABLE IF NOT EXISTS public.strategy_config (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL,
  vehicle_prefs jsonb NOT NULL DEFAULT '{}'::jsonb,
  routing_prefs jsonb NOT NULL DEFAULT '{}'::jsonb,
  risk_guardrails jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

-- unique(user_id)
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname='strategy_config_user_id_key') THEN
    ALTER TABLE public.strategy_config
      ADD CONSTRAINT strategy_config_user_id_key UNIQUE (user_id);
  END IF;
END $$;

-- FK: strategy_config.user_id -> auth.users(id)
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname='strategy_config_user_id_fkey') THEN
    ALTER TABLE public.strategy_config
      ADD CONSTRAINT strategy_config_user_id_fkey FOREIGN KEY (user_id) REFERENCES auth.users(id);
  END IF;
END $$;

ALTER TABLE public.strategy_config ENABLE ROW LEVEL SECURITY;
