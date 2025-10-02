-- 20251003_views_recommendations_support.sql
-- Purpose: Provide views used by recommendations engine: upcoming_recurring, accounts_view, monthly_spend_total
-- Idempotent and safe. Views use SECURITY INVOKER to respect RLS on base tables.

-- upcoming_recurring: expose next due dates (actual or estimated) for active recurring items
DO $$ BEGIN
  IF EXISTS (
    SELECT 1 FROM pg_views WHERE schemaname='public' AND viewname='upcoming_recurring'
  ) THEN
    DROP VIEW public.upcoming_recurring;
  END IF;
END $$;
CREATE VIEW public.upcoming_recurring WITH (security_invoker=true) AS
SELECT
  r.user_id,
  r.id AS recurring_id,
  r.name,
  r.amount_estimate,
  r.cadence,
  r.interval_days,
  r.next_due_date,
  r.next_due_date_estimated,
  COALESCE(r.next_due_date, r.next_due_date_estimated) AS next_due
FROM public.recurring_transactions r
WHERE r.active = true;

-- accounts_view: passthrough of accounts essential fields
DO $$ BEGIN
  IF EXISTS (
    SELECT 1 FROM pg_views WHERE schemaname='public' AND viewname='accounts_view'
  ) THEN
    DROP VIEW public.accounts_view;
  END IF;
END $$;
CREATE VIEW public.accounts_view WITH (security_invoker=true) AS
SELECT
  a.id,
  a.user_id,
  a.balance,
  a.available,
  a.class,
  a.source,
  a.metadata,
  a.updated_at
FROM public.accounts a;

-- monthly_spend_total: monthly inflow/outflow aggregates from transactions
DO $$ BEGIN
  IF EXISTS (
    SELECT 1 FROM pg_views WHERE schemaname='public' AND viewname='monthly_spend_total'
  ) THEN
    DROP VIEW public.monthly_spend_total;
  END IF;
END $$;
CREATE VIEW public.monthly_spend_total WITH (security_invoker=true) AS
SELECT
  t.user_id,
  date_trunc('month', COALESCE(t.posted_at::timestamptz, t.occurred_at::timestamptz))::date AS month,
  SUM(CASE WHEN t.amount > 0 THEN t.amount ELSE 0 END) AS outflow,
  SUM(CASE WHEN t.amount < 0 THEN -t.amount ELSE 0 END) AS inflow,
  COUNT(*) AS txn_count
FROM public.transactions t
GROUP BY 1,2;

-- Helpful indexes for aggregate reads (idempotent via names)
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_class WHERE relname='transactions_user_month_idx') THEN
    CREATE INDEX transactions_user_month_idx ON public.transactions (user_id, date_trunc('month', COALESCE(posted_at, occurred_at)));
  END IF;
END $$;
