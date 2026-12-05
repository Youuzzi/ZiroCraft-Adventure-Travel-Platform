-- Catalog assertions for the canonical 95-table PostgreSQL schema.
-- Run only after prisma migrate deploy against a clean test database.

DO $assert$
DECLARE
  table_count integer;
  primary_key_count integer;
  foreign_key_count integer;
  composite_foreign_key_count integer;
  unique_index_count integer;
  partial_or_expression_unique_count integer;
  operational_index_count integer;
  check_count integer;
  trigger_count integer;
BEGIN
  SELECT count(*) INTO table_count
  FROM information_schema.tables
  WHERE table_schema = 'public'
    AND table_type = 'BASE TABLE'
    AND table_name <> '_prisma_migrations';

  SELECT count(*) INTO primary_key_count
  FROM pg_constraint c
  JOIN pg_class t ON t.oid = c.conrelid
  JOIN pg_namespace n ON n.oid = t.relnamespace
  WHERE n.nspname = 'public' AND t.relname <> '_prisma_migrations' AND c.contype = 'p';

  SELECT count(*) INTO foreign_key_count
  FROM pg_constraint c
  JOIN pg_class t ON t.oid = c.conrelid
  JOIN pg_namespace n ON n.oid = t.relnamespace
  WHERE n.nspname = 'public' AND t.relname <> '_prisma_migrations' AND c.contype = 'f';

  SELECT count(*) INTO composite_foreign_key_count
  FROM pg_constraint c
  JOIN pg_class t ON t.oid = c.conrelid
  JOIN pg_namespace n ON n.oid = t.relnamespace
  WHERE n.nspname = 'public' AND t.relname <> '_prisma_migrations' AND c.contype = 'f' AND cardinality(c.conkey) > 1;

  SELECT count(*) INTO unique_index_count
  FROM pg_index i
  JOIN pg_class t ON t.oid = i.indrelid
  JOIN pg_namespace n ON n.oid = t.relnamespace
  WHERE n.nspname = 'public' AND t.relname <> '_prisma_migrations' AND i.indisunique AND NOT i.indisprimary;

  SELECT count(*) INTO partial_or_expression_unique_count
  FROM pg_index i
  JOIN pg_class t ON t.oid = i.indrelid
  JOIN pg_namespace n ON n.oid = t.relnamespace
  WHERE n.nspname = 'public'
    AND t.relname <> '_prisma_migrations'
    AND i.indisunique
    AND NOT i.indisprimary
    AND (
      pg_get_indexdef(i.indexrelid) LIKE '% WHERE %'
      OR pg_get_indexdef(i.indexrelid) LIKE '%lower(%'
    );

  SELECT count(*) INTO operational_index_count
  FROM pg_index i
  JOIN pg_class t ON t.oid = i.indrelid
  JOIN pg_namespace n ON n.oid = t.relnamespace
  WHERE n.nspname = 'public' AND t.relname <> '_prisma_migrations' AND NOT i.indisunique AND NOT i.indisprimary;

  SELECT count(*) INTO check_count
  FROM pg_constraint c
  JOIN pg_class t ON t.oid = c.conrelid
  JOIN pg_namespace n ON n.oid = t.relnamespace
  WHERE n.nspname = 'public' AND t.relname <> '_prisma_migrations' AND c.contype = 'c';

  SELECT count(*) INTO trigger_count
  FROM pg_trigger tr
  JOIN pg_class t ON t.oid = tr.tgrelid
  JOIN pg_namespace n ON n.oid = t.relnamespace
  WHERE n.nspname = 'public' AND t.relname <> '_prisma_migrations' AND NOT tr.tgisinternal;

  RAISE NOTICE 'Observed catalog: tables %, PK %, FK %, composite FK %, unique indexes %, partial/expression unique %, operational indexes %, CHECK %, triggers %',
    table_count, primary_key_count, foreign_key_count, composite_foreign_key_count,
    unique_index_count, partial_or_expression_unique_count, operational_index_count,
    check_count, trigger_count;

  IF table_count <> 96 THEN
    RAISE EXCEPTION 'expected 96 application tables, found %', table_count;
  END IF;
  IF primary_key_count <> 96 THEN
    RAISE EXCEPTION 'expected 96 primary keys, found %', primary_key_count;
  END IF;
  IF foreign_key_count <> 173 THEN
    RAISE EXCEPTION 'expected 173 foreign keys, found %', foreign_key_count;
  END IF;
  IF composite_foreign_key_count <> 30 THEN
    RAISE EXCEPTION 'expected 30 composite foreign keys, found %', composite_foreign_key_count;
  END IF;
  IF unique_index_count <> 105 THEN
    RAISE EXCEPTION 'expected 105 non-primary unique indexes, found %', unique_index_count;
  END IF;
  IF partial_or_expression_unique_count <> 20 THEN
    RAISE EXCEPTION 'expected 20 partial/expression unique indexes, found %', partial_or_expression_unique_count;
  END IF;
  IF operational_index_count <> 38 THEN
    RAISE EXCEPTION 'expected 38 operational indexes, found %', operational_index_count;
  END IF;
  IF check_count <> 169 THEN
    RAISE EXCEPTION 'expected 169 CHECK constraints, found %', check_count;
  END IF;
  IF to_regclass('public.rate_limit_buckets_expires_at_idx') IS NULL THEN
    RAISE EXCEPTION 'durable rate-limit expiry index is missing';
  END IF;
  IF to_regclass('public.sessions_pending_challenge_expiry_idx') IS NOT NULL THEN
    RAISE EXCEPTION 'unused MFA challenge expiry index must not be present';
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = 'mfa_credentials' AND column_name = 'last_accepted_counter'
  ) OR NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = 'sessions' AND column_name = 'challenge_expires_at'
  ) OR NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = 'recovery_codes' AND column_name = 'revoked_at'
  ) THEN
    RAISE EXCEPTION 'MFA replay/challenge/recovery lifecycle columns are missing';
  END IF;

  IF trigger_count <> 31 THEN
    RAISE EXCEPTION 'expected 31 user triggers, found %', trigger_count;
  END IF;

  IF to_regclass('public.capacity_allocations_one_active_per_booking_uq') IS NULL
     OR to_regclass('public.booking_cancellation_requests_one_active_per_booking_uq') IS NULL
     OR to_regclass('public.page_revisions_one_draft_per_page_uq') IS NULL
     OR to_regclass('public.private_trip_offers_one_accepted_per_request_uq') IS NULL THEN
    RAISE EXCEPTION 'one or more critical partial unique indexes are missing';
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_trigger
    WHERE tgname = 'audit_events_append_only' AND NOT tgisinternal
  ) OR NOT EXISTS (
    SELECT 1 FROM pg_trigger
    WHERE tgname = 'private_trip_offer_snapshot_immutable_after_sent' AND NOT tgisinternal
  ) OR NOT EXISTS (
    SELECT 1 FROM pg_trigger
    WHERE tgname = 'page_revision_public_media_check' AND NOT tgisinternal
  ) THEN
    RAISE EXCEPTION 'one or more critical integrity triggers are missing';
  END IF;

  RAISE NOTICE 'Schema catalog assertions passed: tables %, PK %, FK %, composite FK %, unique indexes %, partial/expression unique %, operational indexes %, CHECK %, triggers %',
    table_count, primary_key_count, foreign_key_count, composite_foreign_key_count,
    unique_index_count, partial_or_expression_unique_count, operational_index_count,
    check_count, trigger_count;
END;
$assert$;
