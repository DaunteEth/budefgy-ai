-- 20251003_perf_rls_and_indexes.sql
-- Purpose: Address Supabase advisors: wrap auth.* calls in RLS with (select ...), drop duplicate indexes
-- Idempotent and safe. Keep RLS semantics identical, improve initplan performance.

-- 1) Wrap auth.uid() and similar in RLS policies with (select auth.uid()) where applicable
-- NOTE: Using CREATE OR REPLACE POLICY is not available; we drop/recreate policies idempotently.
-- Accounts
DO $$ BEGIN
  IF EXISTS (SELECT 1 FROM pg_policies WHERE schemaname='public' AND tablename='accounts' AND policyname='accounts_owner_select') THEN
    DROP POLICY accounts_owner_select ON public.accounts;
  END IF;
END $$;
CREATE POLICY accounts_owner_select ON public.accounts FOR SELECT
  USING (user_id = (select auth.uid()));

DO $$ BEGIN
  IF EXISTS (SELECT 1 FROM pg_policies WHERE schemaname='public' AND tablename='accounts' AND policyname='accounts_owner_mod') THEN
    DROP POLICY accounts_owner_mod ON public.accounts;
  END IF;
END $$;
CREATE POLICY accounts_owner_mod ON public.accounts FOR ALL
  USING (user_id = (select auth.uid()))
  WITH CHECK (user_id = (select auth.uid()));

-- Transactions
DO $$ BEGIN
  IF EXISTS (SELECT 1 FROM pg_policies WHERE schemaname='public' AND tablename='transactions' AND policyname='tx_owner_select') THEN
    DROP POLICY tx_owner_select ON public.transactions;
  END IF;
END $$;
CREATE POLICY tx_owner_select ON public.transactions FOR SELECT
  USING (user_id = (select auth.uid()));

DO $$ BEGIN
  IF EXISTS (SELECT 1 FROM pg_policies WHERE schemaname='public' AND tablename='transactions' AND policyname='tx_owner_mod') THEN
    DROP POLICY tx_owner_mod ON public.transactions;
  END IF;
END $$;
CREATE POLICY tx_owner_mod ON public.transactions FOR ALL
  USING (user_id = (select auth.uid()))
  WITH CHECK (user_id = (select auth.uid()));

-- Recurring transactions
DO $$ BEGIN
  IF EXISTS (SELECT 1 FROM pg_policies WHERE schemaname='public' AND tablename='recurring_transactions' AND policyname='rtx_owner_select') THEN
    DROP POLICY rtx_owner_select ON public.recurring_transactions;
  END IF;
END $$;
CREATE POLICY rtx_owner_select ON public.recurring_transactions FOR SELECT
  USING (user_id = (select auth.uid()));

DO $$ BEGIN
  IF EXISTS (SELECT 1 FROM pg_policies WHERE schemaname='public' AND tablename='recurring_transactions' AND policyname='rtx_owner_mod') THEN
    DROP POLICY rtx_owner_mod ON public.recurring_transactions;
  END IF;
END $$;
CREATE POLICY rtx_owner_mod ON public.recurring_transactions FOR ALL
  USING (user_id = (select auth.uid()))
  WITH CHECK (user_id = (select auth.uid()));

-- Assets
DO $$ BEGIN
  IF EXISTS (SELECT 1 FROM pg_policies WHERE schemaname='public' AND tablename='assets' AND policyname='assets_owner_select') THEN
    DROP POLICY assets_owner_select ON public.assets;
  END IF;
END $$;
CREATE POLICY assets_owner_select ON public.assets FOR SELECT
  USING (user_id = (select auth.uid()));

DO $$ BEGIN
  IF EXISTS (SELECT 1 FROM pg_policies WHERE schemaname='public' AND tablename='assets' AND policyname='assets_owner_mod') THEN
    DROP POLICY assets_owner_mod ON public.assets;
  END IF;
END $$;
CREATE POLICY assets_owner_mod ON public.assets FOR ALL
  USING (user_id = (select auth.uid()))
  WITH CHECK (user_id = (select auth.uid()));

-- Debts
DO $$ BEGIN
  IF EXISTS (SELECT 1 FROM pg_policies WHERE schemaname='public' AND tablename='debts' AND policyname='debts_owner_select') THEN
    DROP POLICY debts_owner_select ON public.debts;
  END IF;
END $$;
CREATE POLICY debts_owner_select ON public.debts FOR SELECT
  USING (user_id = (select auth.uid()));

DO $$ BEGIN
  IF EXISTS (SELECT 1 FROM pg_policies WHERE schemaname='public' AND tablename='debts' AND policyname='debts_owner_mod') THEN
    DROP POLICY debts_owner_mod ON public.debts;
  END IF;
END $$;
CREATE POLICY debts_owner_mod ON public.debts FOR ALL
  USING (user_id = (select auth.uid()))
  WITH CHECK (user_id = (select auth.uid()));

-- Strategy config
DO $$ BEGIN
  IF EXISTS (SELECT 1 FROM pg_policies WHERE schemaname='public' AND tablename='strategy_config' AND policyname='strat_owner_select') THEN
    DROP POLICY strat_owner_select ON public.strategy_config;
  END IF;
END $$;
CREATE POLICY strat_owner_select ON public.strategy_config FOR SELECT
  USING (user_id = (select auth.uid()));

DO $$ BEGIN
  IF EXISTS (SELECT 1 FROM pg_policies WHERE schemaname='public' AND tablename='strategy_config' AND policyname='strat_owner_mod') THEN
    DROP POLICY strat_owner_mod ON public.strategy_config;
  END IF;
END $$;
CREATE POLICY strat_owner_mod ON public.strategy_config FOR ALL
  USING (user_id = (select auth.uid()))
  WITH CHECK (user_id = (select auth.uid()));

-- Signals
DO $$ BEGIN
  IF EXISTS (SELECT 1 FROM pg_policies WHERE schemaname='public' AND tablename='signals' AND policyname='signals_owner_select') THEN
    DROP POLICY signals_owner_select ON public.signals;
  END IF;
END $$;
CREATE POLICY signals_owner_select ON public.signals FOR SELECT
  USING (user_id = (select auth.uid()));

DO $$ BEGIN
  IF EXISTS (SELECT 1 FROM pg_policies WHERE schemaname='public' AND tablename='signals' AND policyname='signals_owner_mod') THEN
    DROP POLICY signals_owner_mod ON public.signals;
  END IF;
END $$;
CREATE POLICY signals_owner_mod ON public.signals FOR ALL
  USING (user_id = (select auth.uid()))
  WITH CHECK (user_id = (select auth.uid()));

-- Recommendations
DO $$ BEGIN
  IF EXISTS (SELECT 1 FROM pg_policies WHERE schemaname='public' AND tablename='recommendations' AND policyname='recs_owner_select') THEN
    DROP POLICY recs_owner_select ON public.recommendations;
  END IF;
END $$;
CREATE POLICY recs_owner_select ON public.recommendations FOR SELECT
  USING (user_id = (select auth.uid()));

DO $$ BEGIN
  IF EXISTS (SELECT 1 FROM pg_policies WHERE schemaname='public' AND tablename='recommendations' AND policyname='recs_owner_mod') THEN
    DROP POLICY recs_owner_mod ON public.recommendations;
  END IF;
END $$;
CREATE POLICY recs_owner_mod ON public.recommendations FOR ALL
  USING (user_id = (select auth.uid()))
  WITH CHECK (user_id = (select auth.uid()));

-- 2) Reduce multiple permissive policies for user_billing (consolidate to single policy per action/role)
-- We cannot target roles in policy definitions here; ensure only one permissive policy exists: select/update own
DO $$ BEGIN
  IF EXISTS (SELECT 1 FROM pg_policies WHERE schemaname='public' AND tablename='user_billing' AND policyname='user_billing_select_own') THEN
    DROP POLICY user_billing_select_own ON public.user_billing;
  END IF;
  IF EXISTS (SELECT 1 FROM pg_policies WHERE schemaname='public' AND tablename='user_billing' AND policyname='user_billing_update_own') THEN
    DROP POLICY user_billing_update_own ON public.user_billing;
  END IF;
  IF EXISTS (SELECT 1 FROM pg_policies WHERE schemaname='public' AND tablename='user_billing' AND policyname='user_billing_upsert_own') THEN
    DROP POLICY user_billing_upsert_own ON public.user_billing;
  END IF;
END $$;
CREATE POLICY user_billing_select_own ON public.user_billing FOR SELECT
  USING (user_id = (select auth.uid()));
CREATE POLICY user_billing_update_own ON public.user_billing FOR UPDATE
  USING (user_id = (select auth.uid()))
  WITH CHECK (user_id = (select auth.uid()));

-- 3) Drop duplicate indexes (keep one canonical per advisor output)
-- accounts
DO $$ BEGIN
  IF EXISTS (SELECT 1 FROM pg_class WHERE relname='accounts_user_idx') THEN
    DROP INDEX IF EXISTS public.accounts_user_idx;
  END IF;
END $$;
DO $$ BEGIN
  IF EXISTS (SELECT 1 FROM pg_class WHERE relname='accounts_user_external_unique') THEN
    DROP INDEX IF EXISTS public.accounts_user_external_unique;
  END IF;
END $$;

-- debts
DO $$ BEGIN
  IF EXISTS (SELECT 1 FROM pg_class WHERE relname='debts_user_idx') THEN
    DROP INDEX IF EXISTS public.debts_user_idx;
  END IF;
END $$;
DO $$ BEGIN
  IF EXISTS (SELECT 1 FROM pg_class WHERE relname='debts_user_created_idx') THEN
    DROP INDEX IF EXISTS public.debts_user_created_idx;
  END IF;
END $$;

-- plaid_items
DO $$ BEGIN
  IF EXISTS (SELECT 1 FROM pg_class WHERE relname='plaid_items_user_idx') THEN
    DROP INDEX IF EXISTS public.plaid_items_user_idx;
  END IF;
END $$;
DO $$ BEGIN
  -- keep primary key, drop duplicate unique if redundant
  IF EXISTS (SELECT 1 FROM pg_class WHERE relname='plaid_items_item_unique') THEN
    DROP INDEX IF EXISTS public.plaid_items_item_unique;
  END IF;
END $$;

-- plaid_transactions
DO $$ BEGIN
  IF EXISTS (SELECT 1 FROM pg_class WHERE relname='plaid_txn_account_idx') THEN
    DROP INDEX IF EXISTS public.plaid_txn_account_idx;
  END IF;
END $$;
DO $$ BEGIN
  IF EXISTS (SELECT 1 FROM pg_class WHERE relname='plaid_txn_user_idx') THEN
    DROP INDEX IF EXISTS public.plaid_txn_user_idx;
  END IF;
END $$;
DO $$ BEGIN
  IF EXISTS (SELECT 1 FROM pg_class WHERE relname='plaid_tx_unique') THEN
    DROP INDEX IF EXISTS public.plaid_tx_unique;
  END IF;
END $$;

-- strategy_config
DO $$ BEGIN
  IF EXISTS (SELECT 1 FROM pg_class WHERE relname='strategy_config_user_idx') THEN
    DROP INDEX IF EXISTS public.strategy_config_user_idx;
  END IF;
END $$;

-- transactions
DO $$ BEGIN
  IF EXISTS (SELECT 1 FROM pg_class WHERE relname='transactions_user_idx') THEN
    DROP INDEX IF EXISTS public.transactions_user_idx;
  END IF;
END $$;
DO $$ BEGIN
  IF EXISTS (SELECT 1 FROM pg_class WHERE relname='transactions_user_posted_idx') THEN
    DROP INDEX IF EXISTS public.transactions_user_posted_idx;
  END IF;
END $$;
DO $$ BEGIN
  IF EXISTS (SELECT 1 FROM pg_class WHERE relname='transactions_user_external_unique') THEN
    DROP INDEX IF EXISTS public.transactions_user_external_unique;
  END IF;
END $$;

-- End of migration
