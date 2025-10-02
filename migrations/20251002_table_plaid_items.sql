-- 20251002_table_plaid_items.sql
-- Idempotent schema for public.plaid_items
CREATE TABLE IF NOT EXISTS public.plaid_items (
  user_id uuid NOT NULL,
  item_id text PRIMARY KEY,
  access_token text NOT NULL,
  cursor text,
  status text NOT NULL DEFAULT 'active',
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.plaid_items ENABLE ROW LEVEL SECURITY;
