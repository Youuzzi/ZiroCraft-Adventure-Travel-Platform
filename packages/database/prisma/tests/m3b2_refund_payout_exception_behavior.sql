-- M3B2: payout exception facts, one-way decision, and duplicate attempt transition guards.
-- Runtime integration tests cover the full transaction; this probe verifies database-owned invariants.
BEGIN;
DO $m3b2$
DECLARE
  attempt_guard TEXT;
  exception_guard TEXT;
  upload_guard TEXT;
  source_guard TEXT;
BEGIN
  IF to_regclass('public.refund_payout_exceptions') IS NULL
     OR to_regclass('public.refund_payout_exceptions_payout_attempt_uq') IS NULL
     OR to_regclass('public.refund_payout_exceptions_external_transfer_uq') IS NULL
     OR to_regclass('public.refund_payout_attempts_one_active_per_refund_uq') IS NULL THEN
    RAISE EXCEPTION 'M3B2 required unique source and external transfer identities are missing';
  END IF;

  SELECT pg_get_functiondef('guard_refund_payout_attempt_state()'::regprocedure) INTO attempt_guard;
  SELECT pg_get_functiondef('guard_refund_payout_exception()'::regprocedure) INTO exception_guard;
  SELECT pg_get_functiondef('guard_media_asset_upload_intent_lifecycle()'::regprocedure) INTO upload_guard;
  SELECT pg_get_functiondef('assert_claimed_media_asset_upload_intent_source()'::regprocedure) INTO source_guard;

  IF attempt_guard NOT ILIKE '%EXTERNAL_DUPLICATE%'
     OR attempt_guard NOT ILIKE '%VERIFIED%'
     OR attempt_guard NOT ILIKE '%UNKNOWN%' THEN
    RAISE EXCEPTION 'M3B2 payout attempt guard does not require verified external duplicate';
  END IF;

  IF exception_guard NOT ILIKE '%PENDING_REVIEW%'
     OR exception_guard NOT ILIKE '%PAID%'
     OR exception_guard NOT ILIKE '%UNKNOWN%'
     OR exception_guard NOT ILIKE '%REFUND_PROOF%'
     OR exception_guard NOT ILIKE '%RESTRICTED%'
     OR exception_guard NOT ILIKE '%CLEAN%' THEN
    RAISE EXCEPTION 'M3B2 exception guard does not bind verified proof to a paid Refund and unknown attempt';
  END IF;

  IF upload_guard NOT ILIKE '%refund_payout_exception_id%'
     OR source_guard NOT ILIKE '%refund_payout_exceptions%'
     OR source_guard NOT ILIKE '%VERIFIED%' THEN
    RAISE EXCEPTION 'M3B2 REFUND_PROOF intent identity/claimed source guard is incomplete';
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'refund_payout_exceptions_terminal_shape_ck'
      AND pg_get_constraintdef(oid) ILIKE '%VERIFIED%'
      AND pg_get_constraintdef(oid) ILIKE '%REJECTED%'
  ) THEN
    RAISE EXCEPTION 'M3B2 exception terminal decision shape is missing';
  END IF;
END;
$m3b2$;
ROLLBACK;
