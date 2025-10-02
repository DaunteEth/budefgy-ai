-- 20251001_index_cleanup.sql
-- Purpose: remove duplicate indexes reported by advisors while retaining canonical/unique ones
-- Safe/idempotent: only drop when both duplicates exist

-- accounts: keep accounts_user_id_idx, drop idx_accounts_user if both exist
DO $$
BEGIN
  IF to_regclass('public.accounts_user_id_idx') IS NOT NULL
     AND to_regclass('public.idx_accounts_user') IS NOT NULL THEN
    EXECUTE 'DROP INDEX IF EXISTS public.idx_accounts_user';
  END IF;
END$$;

-- plaid_webhook_events: keep plaid_webhook_events_delivery_id_key (unique), drop idx_plaid_webhook_events_delivery_id if both exist
DO $$
BEGIN
  IF to_regclass('public.plaid_webhook_events_delivery_id_key') IS NOT NULL
     AND to_regclass('public.idx_plaid_webhook_events_delivery_id') IS NOT NULL THEN
    EXECUTE 'DROP INDEX IF EXISTS public.idx_plaid_webhook_events_delivery_id';
  END IF;
END$$;

-- strategy_config: keep strategy_config_user_id_key (unique), drop idx_strategy_config_user if both exist
DO $$
BEGIN
  IF to_regclass('public.strategy_config_user_id_key') IS NOT NULL
     AND to_regclass('public.idx_strategy_config_user') IS NOT NULL THEN
    EXECUTE 'DROP INDEX IF EXISTS public.idx_strategy_config_user';
  END IF;
END$$;

-- transactions: prefer idx_transactions_user_posted, drop idx_transactions_user_posted_at if both exist
DO $$
BEGIN
  IF to_regclass('public.idx_transactions_user_posted') IS NOT NULL
     AND to_regclass('public.idx_transactions_user_posted_at') IS NOT NULL THEN
    EXECUTE 'DROP INDEX IF EXISTS public.idx_transactions_user_posted_at';
  END IF;
END$$;
