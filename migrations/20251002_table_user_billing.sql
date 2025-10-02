-- 20251002_table_user_billing.sql
-- Idempotent schema for public.user_billing
CREATE TABLE IF NOT EXISTS public.user_billing (
  user_id uuid PRIMARY KEY,
  customer_id text UNIQUE,
  subscription_id text UNIQUE,
  status text,
  current_period_end timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.user_billing ENABLE ROW LEVEL SECURITY;
