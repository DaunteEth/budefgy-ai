-- 20251002_table_plaid_transactions.sql
-- Idempotent schema for public.plaid_transactions
CREATE TABLE IF NOT EXISTS public.plaid_transactions (
  user_id uuid NOT NULL,
  item_id text NOT NULL,
  account_id text NOT NULL,
  transaction_id text PRIMARY KEY,
  amount numeric NOT NULL,
  name text,
  merchant_name text,
  date date,
  pending boolean NOT NULL DEFAULT false,
  original jsonb NOT NULL DEFAULT '{}'::jsonb,
  posted_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.plaid_transactions ENABLE ROW LEVEL SECURITY;
