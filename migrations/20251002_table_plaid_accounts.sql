-- 20251002_table_plaid_accounts.sql
-- Idempotent schema for public.plaid_accounts
CREATE TABLE IF NOT EXISTS public.plaid_accounts (
  user_id uuid NOT NULL,
  item_id text NOT NULL,
  account_id text PRIMARY KEY,
  name text,
  mask text,
  official_name text,
  type text,
  subtype text,
  balances jsonb NOT NULL DEFAULT '{}'::jsonb,
  raw jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.plaid_accounts ENABLE ROW LEVEL SECURITY;
