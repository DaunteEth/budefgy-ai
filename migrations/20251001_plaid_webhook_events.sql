-- 20251001_plaid_webhook_events.sql
-- Purpose: Persist Plaid webhook deliveries for idempotency/audit
-- Idempotent creation of table and policies (policies via DO blocks as CREATE POLICY IF NOT EXISTS is unsupported)

create table if not exists public.plaid_webhook_events (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  item_id text,
  webhook_type text,
  webhook_code text,
  delivery_id text unique,
  payload jsonb,
  processed_at timestamptz,
  status text check (status in ('pending','processed','error')) default 'pending',
  error text
);

alter table public.plaid_webhook_events enable row level security;
