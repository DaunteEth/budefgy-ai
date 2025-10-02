-- 20251002_table_debts.sql
-- Idempotent schema for public.debts
CREATE TABLE IF NOT EXISTS public.debts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL,
  account_id uuid,
  name text NOT NULL,
  balance numeric NOT NULL DEFAULT 0,
  apr numeric NOT NULL DEFAULT 0,
  min_payment_method text NOT NULL DEFAULT 'PERCENT_OF_BALANCE',
  min_payment_amount numeric,
  opened_date date,
  maturity_date date,
  term_months int4,
  payment_frequency text NOT NULL DEFAULT 'monthly',
  metadata jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname='debts_user_id_fkey') THEN
    ALTER TABLE public.debts
      ADD CONSTRAINT debts_user_id_fkey FOREIGN KEY (user_id) REFERENCES auth.users(id);
  END IF;
END $$;

DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname='debts_account_id_fkey') THEN
    ALTER TABLE public.debts
      ADD CONSTRAINT debts_account_id_fkey FOREIGN KEY (account_id) REFERENCES public.accounts(id);
  END IF;
END $$;

ALTER TABLE public.debts ENABLE ROW LEVEL SECURITY;
