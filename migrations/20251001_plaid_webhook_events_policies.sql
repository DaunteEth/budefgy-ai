-- 20251001_plaid_webhook_events_policies.sql
-- Purpose: Idempotent RLS policies for plaid_webhook_events via DO-block checks

DO $$
BEGIN
  EXECUTE 'ALTER TABLE public.plaid_webhook_events ENABLE ROW LEVEL SECURITY';

  IF NOT EXISTS (
    SELECT 1 FROM pg_policies WHERE schemaname = ''public'' AND tablename = ''plaid_webhook_events'' AND policyname = ''plaid_webhook_events_read''
  ) THEN
    EXECUTE 'CREATE POLICY plaid_webhook_events_read ON public.plaid_webhook_events FOR SELECT USING (auth.role() = ''service_role'')';
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_policies WHERE schemaname = ''public'' AND tablename = ''plaid_webhook_events'' AND policyname = ''plaid_webhook_events_write''
  ) THEN
    EXECUTE 'CREATE POLICY plaid_webhook_events_write ON public.plaid_webhook_events FOR INSERT WITH CHECK (auth.role() = ''service_role'')';
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_policies WHERE schemaname = ''public'' AND tablename = ''plaid_webhook_events'' AND policyname = ''plaid_webhook_events_update''
  ) THEN
    EXECUTE 'CREATE POLICY plaid_webhook_events_update ON public.plaid_webhook_events FOR UPDATE USING (auth.role() = ''service_role'') WITH CHECK (auth.role() = ''service_role'')';
  END IF;
END $$;
