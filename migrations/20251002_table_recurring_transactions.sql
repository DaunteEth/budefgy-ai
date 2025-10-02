-- 20251002_table_recurring_transactions.sql
-- Idempotent schema for public.recurring_transactions
CREATE TABLE IF NOT EXISTS public.recurring_transactions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL,
  name text NOT NULL,
  account_id uuid,
  direction public.txn_type NOT NULL DEFAULT 'debit',
  amount_estimate numeric,
  cadence text NOT NULL DEFAULT 'monthly',
  interval_days int4,
  next_due_date date,
  last_seen_at timestamptz,
  matcher jsonb NOT NULL DEFAULT '{}'::jsonb,
  active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  next_due_date_estimated date
);

DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname='recurring_transactions_user_id_fkey') THEN
    ALTER TABLE public.recurring_transactions
      ADD CONSTRAINT recurring_transactions_user_id_fkey FOREIGN KEY (user_id) REFERENCES auth.users(id);
  END IF;
END $$;

DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname='recurring_transactions_account_id_fkey') THEN
    ALTER TABLE public.recurring_transactions
      ADD CONSTRAINT recurring_transactions_account_id_fkey FOREIGN KEY (account_id) REFERENCES public.accounts(id);
  END IF;
END $$;

ALTER TABLE public.recurring_transactions ENABLE ROW LEVEL SECURITY;
