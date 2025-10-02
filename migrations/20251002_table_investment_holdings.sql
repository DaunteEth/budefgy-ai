-- 20251002_table_investment_holdings.sql
-- Idempotent schema for public.investment_holdings
CREATE TABLE IF NOT EXISTS public.investment_holdings (
  user_id uuid NOT NULL,
  account_external_id text NOT NULL,
  account_id uuid,
  security_id text NOT NULL,
  quantity numeric,
  cost_basis numeric,
  price numeric,
  value numeric,
  as_of date,
  original jsonb,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, account_external_id, security_id)
);

ALTER TABLE public.investment_holdings ENABLE ROW LEVEL SECURITY;
