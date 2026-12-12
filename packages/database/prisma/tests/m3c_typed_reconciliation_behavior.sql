-- M3C: typed source, statement identity, append-only match, and full reversal guards.
BEGIN;
DO $m3c$
DECLARE
  source_guard TEXT;
  reversal_guard TEXT;
BEGIN
  IF to_regclass('public.reconciliation_reversals') IS NULL
     OR to_regclass('public.reconciliation_records_statement_line_uq') IS NULL
     OR to_regclass('public.reconciliation_records_source_created_idx') IS NULL
     OR to_regclass('public.reconciliation_reversals_one_per_record_uq') IS NULL THEN
    RAISE EXCEPTION 'M3C required reconciliation/reversal tables or unique indexes are missing';
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'reconciliation_records_one_typed_source_ck'
      AND pg_get_constraintdef(oid) ILIKE '%PAYMENT_TRANSACTION%'
      AND pg_get_constraintdef(oid) ILIKE '%REFUND_PAYOUT%'
      AND pg_get_constraintdef(oid) ILIKE '%REFUND_PAYOUT_EXCEPTION%'
      AND pg_get_constraintdef(oid) ILIKE '%PAYMENT_EXCEPTION_RETURN%'
  ) THEN
    RAISE EXCEPTION 'M3C exactly-one typed source constraint is missing';
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'reconciliation_records_creation_channel_ck'
      AND pg_get_constraintdef(oid) ILIKE '%SYSTEM_IMPORT%'
      AND pg_get_constraintdef(oid) ILIKE '%created_by_workload_id%'
  ) THEN
    RAISE EXCEPTION 'M3C Admin/SYSTEM_IMPORT provenance constraint is missing';
  END IF;

  SELECT pg_get_functiondef('guard_reconciliation_record_insert()'::regprocedure) INTO source_guard;
  SELECT pg_get_functiondef('guard_reconciliation_reversal_insert()'::regprocedure) INTO reversal_guard;

  IF source_guard NOT ILIKE '%FOR UPDATE%'
     OR source_guard NOT ILIKE '%VERIFIED%'
     OR source_guard NOT ILIKE '%RETURN_FUNDS%'
     OR source_guard NOT ILIKE '%Reconciliation exceeds net canonical source amount%' THEN
    RAISE EXCEPTION 'M3C source eligibility, locking, or cumulative ceiling guard is incomplete';
  END IF;

  IF reversal_guard NOT ILIKE '%FOR UPDATE%'
     OR reversal_guard NOT ILIKE '%full original match amount%' THEN
    RAISE EXCEPTION 'M3C reversal guard does not lock and require exact full reversal';
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_trigger WHERE tgname = 'reconciliation_records_append_only' AND NOT tgisinternal)
     OR NOT EXISTS (SELECT 1 FROM pg_trigger WHERE tgname = 'reconciliation_records_source_guard' AND NOT tgisinternal)
     OR NOT EXISTS (SELECT 1 FROM pg_trigger WHERE tgname = 'reconciliation_reversals_source_guard' AND NOT tgisinternal)
     OR NOT EXISTS (SELECT 1 FROM pg_trigger WHERE tgname = 'reconciliation_reversals_no_update' AND NOT tgisinternal) THEN
    RAISE EXCEPTION 'M3C append-only/source/reversal triggers are missing';
  END IF;
END;
$m3c$;
ROLLBACK;
