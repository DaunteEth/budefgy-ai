-- 20251003_rls_cleanup.sql
-- Purpose: Consolidate multiple permissive RLS policies and wrap auth.* calls with (select ...)
-- Affected tables: recommendation_runs, accounts, transactions, recurring_transactions, assets, strategy_config
-- Idempotent via DO blocks and existence checks in pg_policies

DO $$
BEGIN
  -- recommendation_runs
  EXECUTE 'ALTER TABLE public.recommendation_runs ENABLE ROW LEVEL SECURITY';
  PERFORM 1 FROM pg_policies WHERE schemaname='public' AND tablename='recommendation_runs' AND policyname IN ('runs_owner_select','runs_owner_mod');
  IF FOUND THEN
    -- Drop known duplicates to consolidate (ignore if not present)
    FOR pol IN SELECT policyname FROM pg_policies WHERE schemaname='public' AND tablename='recommendation_runs' AND policyname NOT IN ('runs_owner_select','runs_owner_mod') LOOP
      EXECUTE format('DROP POLICY %I ON public.recommendation_runs', pol.policyname);
    END LOOP;
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies WHERE schemaname='public' AND tablename='recommendation_runs' AND policyname='runs_owner_select'
  ) THEN
    EXECUTE 'CREATE POLICY runs_owner_select ON public.recommendation_runs FOR SELECT USING (user_id = (select auth.uid()))';
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies WHERE schemaname='public' AND tablename='recommendation_runs' AND policyname='runs_owner_mod'
  ) THEN
    EXECUTE 'CREATE POLICY runs_owner_mod ON public.recommendation_runs FOR ALL USING (user_id = (select auth.uid())) WITH CHECK (user_id = (select auth.uid()))';
  END IF;

  -- accounts
  EXECUTE 'ALTER TABLE public.accounts ENABLE ROW LEVEL SECURITY';
  -- Drop commonly seen duplicates
  FOR pol IN SELECT policyname FROM pg_policies WHERE schemaname='public' AND tablename='accounts' AND policyname NOT IN ('accounts_owner_select','accounts_owner_mod') LOOP
    EXECUTE format('DROP POLICY %I ON public.accounts', pol.policyname);
  END LOOP;
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies WHERE schemaname='public' AND tablename='accounts' AND policyname='accounts_owner_select'
  ) THEN
    EXECUTE 'CREATE POLICY accounts_owner_select ON public.accounts FOR SELECT USING (user_id = (select auth.uid()))';
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies WHERE schemaname='public' AND tablename='accounts' AND policyname='accounts_owner_mod'
  ) THEN
    EXECUTE 'CREATE POLICY accounts_owner_mod ON public.accounts FOR ALL USING (user_id = (select auth.uid())) WITH CHECK (user_id = (select auth.uid()))';
  END IF;

  -- transactions
  EXECUTE 'ALTER TABLE public.transactions ENABLE ROW LEVEL SECURITY';
  FOR pol IN SELECT policyname FROM pg_policies WHERE schemaname='public' AND tablename='transactions' AND policyname NOT IN ('tx_owner_select','tx_owner_mod') LOOP
    EXECUTE format('DROP POLICY %I ON public.transactions', pol.policyname);
  END LOOP;
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies WHERE schemaname='public' AND tablename='transactions' AND policyname='tx_owner_select'
  ) THEN
    EXECUTE 'CREATE POLICY tx_owner_select ON public.transactions FOR SELECT USING (user_id = (select auth.uid()))';
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies WHERE schemaname='public' AND tablename='transactions' AND policyname='tx_owner_mod'
  ) THEN
    EXECUTE 'CREATE POLICY tx_owner_mod ON public.transactions FOR ALL USING (user_id = (select auth.uid())) WITH CHECK (user_id = (select auth.uid()))';
  END IF;

  -- recurring_transactions
  EXECUTE 'ALTER TABLE public.recurring_transactions ENABLE ROW LEVEL SECURITY';
  FOR pol IN SELECT policyname FROM pg_policies WHERE schemaname='public' AND tablename='recurring_transactions' AND policyname NOT IN ('rtx_owner_select','rtx_owner_mod') LOOP
    EXECUTE format('DROP POLICY %I ON public.recurring_transactions', pol.policyname);
  END LOOP;
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies WHERE schemaname='public' AND tablename='recurring_transactions' AND policyname='rtx_owner_select'
  ) THEN
    EXECUTE 'CREATE POLICY rtx_owner_select ON public.recurring_transactions FOR SELECT USING (user_id = (select auth.uid()))';
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies WHERE schemaname='public' AND tablename='recurring_transactions' AND policyname='rtx_owner_mod'
  ) THEN
    EXECUTE 'CREATE POLICY rtx_owner_mod ON public.recurring_transactions FOR ALL USING (user_id = (select auth.uid())) WITH CHECK (user_id = (select auth.uid()))';
  END IF;

  -- assets
  EXECUTE 'ALTER TABLE public.assets ENABLE ROW LEVEL SECURITY';
  FOR pol IN SELECT policyname FROM pg_policies WHERE schemaname='public' AND tablename='assets' AND policyname NOT IN ('assets_owner_select','assets_owner_mod') LOOP
    EXECUTE format('DROP POLICY %I ON public.assets', pol.policyname);
  END LOOP;
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies WHERE schemaname='public' AND tablename='assets' AND policyname='assets_owner_select'
  ) THEN
    EXECUTE 'CREATE POLICY assets_owner_select ON public.assets FOR SELECT USING (user_id = (select auth.uid()))';
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies WHERE schemaname='public' AND tablename='assets' AND policyname='assets_owner_mod'
  ) THEN
    EXECUTE 'CREATE POLICY assets_owner_mod ON public.assets FOR ALL USING (user_id = (select auth.uid())) WITH CHECK (user_id = (select auth.uid()))';
  END IF;

  -- strategy_config
  EXECUTE 'ALTER TABLE public.strategy_config ENABLE ROW LEVEL SECURITY';
  FOR pol IN SELECT policyname FROM pg_policies WHERE schemaname='public' AND tablename='strategy_config' AND policyname NOT IN ('strat_owner_select','strat_owner_mod') LOOP
    EXECUTE format('DROP POLICY %I ON public.strategy_config', pol.policyname);
  END LOOP;
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies WHERE schemaname='public' AND tablename='strategy_config' AND policyname='strat_owner_select'
  ) THEN
    EXECUTE 'CREATE POLICY strat_owner_select ON public.strategy_config FOR SELECT USING (user_id = (select auth.uid()))';
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies WHERE schemaname='public' AND tablename='strategy_config' AND policyname='strat_owner_mod'
  ) THEN
    EXECUTE 'CREATE POLICY strat_owner_mod ON public.strategy_config FOR ALL USING (user_id = (select auth.uid())) WITH CHECK (user_id = (select auth.uid()))';
  END IF;
END $$;
