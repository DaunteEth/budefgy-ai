-- 20251002_enums.sql
-- Idempotent creation of enum types used across tables

DO $$ BEGIN
  PERFORM 1 FROM pg_type t JOIN pg_namespace n ON n.oid=t.typnamespace WHERE t.typname='account_class' AND n.nspname='public';
  IF NOT FOUND THEN
    CREATE TYPE public.account_class AS ENUM ('depository','investment','credit','loan','debt','cash','other');
  END IF;
END $$;

DO $$ BEGIN
  PERFORM 1 FROM pg_type t JOIN pg_namespace n ON n.oid=t.typnamespace WHERE t.typname='account_source' AND n.nspname='public';
  IF NOT FOUND THEN
    CREATE TYPE public.account_source AS ENUM ('plaid','manual','system');
  END IF;
END $$;

DO $$ BEGIN
  PERFORM 1 FROM pg_type t JOIN pg_namespace n ON n.oid=t.typnamespace WHERE t.typname='txn_type' AND n.nspname='public';
  IF NOT FOUND THEN
    CREATE TYPE public.txn_type AS ENUM ('credit','debit','transfer','fee','interest','dividend','payment','refund');
  END IF;
END $$;

DO $$ BEGIN
  PERFORM 1 FROM pg_type t JOIN pg_namespace n ON n.oid=t.typnamespace WHERE t.typname='signal_severity' AND n.nspname='public';
  IF NOT FOUND THEN
    CREATE TYPE public.signal_severity AS ENUM ('info','low','medium','high','critical');
  END IF;
END $$;

DO $$ BEGIN
  PERFORM 1 FROM pg_type t JOIN pg_namespace n ON n.oid=t.typnamespace WHERE t.typname='recommendation_status' AND n.nspname='public';
  IF NOT FOUND THEN
    CREATE TYPE public.recommendation_status AS ENUM ('pending','shown','accepted','dismissed','expired');
  END IF;
END $$;
