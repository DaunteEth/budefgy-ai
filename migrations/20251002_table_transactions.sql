-- 20251002_table_transactions.sql
-- Idempotent schema for public.transactions
CREATE TABLE IF NOT EXISTS public.transactions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL,
  account_id uuid NOT NULL,
  posted_at timestamptz NOT NULL,
  description text,
  merchant text,
  category text,
  txn_type public.txn_type NOT NULL DEFAULT 'debit',
  amount numeric NOT NULL,
  pending boolean NOT NULL DEFAULT false,
  source public.account_source NOT NULL DEFAULT 'manual',
  external_id text,
  original jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now(),
  occurred_at timestamptz
);

DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname='transactions_user_id_fkey') THEN
    ALTER TABLE public.transactions
      ADD CONSTRAINT transactions_user_id_fkey FOREIGN KEY (user_id) REFERENCES auth.users(id);
  END IF;
END $$;

DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname='transactions_account_id_fkey') THEN
    ALTER TABLE public.transactions
      ADD CONSTRAINT transactions_account_id_fkey FOREIGN KEY (account_id) REFERENCES public.accounts(id);
  END IF;
END $$;

ALTER TABLE public.transactions ENABLE ROW LEVEL SECURITY;
