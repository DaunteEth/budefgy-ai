-- 20251001_plaid_sync_runs.sql
-- Purpose: Track Plaid sync runs with audit fields

create table if not exists public.plaid_sync_runs (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  user_id uuid references auth.users (id) on delete cascade,
  item_id text,
  run_key text unique,
  started_at timestamptz default now(),
  finished_at timestamptz,
  status text check (status in ('running','success','error')) default 'running',
  stats jsonb
);

alter table public.plaid_sync_runs enable row level security;

DO $$
BEGIN
  -- SELECT for owner or service_role
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies WHERE schemaname='public' AND tablename='plaid_sync_runs' AND policyname='plaid_sync_runs_select_own'
  ) THEN
    EXECUTE 'CREATE POLICY plaid_sync_runs_select_own ON public.plaid_sync_runs FOR SELECT USING (user_id = (select auth.uid()) OR auth.role() = ''service_role'')';
  END IF;
  -- INSERT by service_role
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies WHERE schemaname='public' AND tablename='plaid_sync_runs' AND policyname='plaid_sync_runs_insert_service'
  ) THEN
    EXECUTE 'CREATE POLICY plaid_sync_runs_insert_service ON public.plaid_sync_runs FOR INSERT WITH CHECK (auth.role() = ''service_role'')';
  END IF;
  -- UPDATE by service_role
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies WHERE schemaname='public' AND tablename='plaid_sync_runs' AND policyname='plaid_sync_runs_update_service'
  ) THEN
    EXECUTE 'CREATE POLICY plaid_sync_runs_update_service ON public.plaid_sync_runs FOR UPDATE USING (auth.role() = ''service_role'') WITH CHECK (auth.role() = ''service_role'')';
  END IF;
END $$;

create index if not exists plaid_sync_runs_user_created_idx on public.plaid_sync_runs(user_id, created_at desc);
