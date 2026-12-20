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

  IF EXISTS (
    SELECT 1 FROM pg_trigger
    WHERE tgrelid = 'refund_payout_attempts'::regclass
      AND tgname = 'refund_payout_attempt_finalize_once'
      AND NOT tgisinternal
  ) THEN
    RAISE EXCEPTION 'M3B2 legacy PENDING-only finalizer must be replaced';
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

-- Exercise real PostgreSQL transitions with minimal fixtures. Unrelated booking ancestry
-- is seeded with FK triggers disabled; M3B2/SG-008 guards are restored before the behavior under test.
DO $m3b2_runtime$
DECLARE
  v_actor UUID := gen_random_uuid();
  v_booking UUID := gen_random_uuid();
  v_obligation UUID := gen_random_uuid();
  v_refund1 UUID := gen_random_uuid();
  v_refund2 UUID := gen_random_uuid();
  v_refund3 UUID := gen_random_uuid();
  v_payout1 UUID := gen_random_uuid();
  v_payout2 UUID := gen_random_uuid();
  v_payout3 UUID := gen_random_uuid();
  v_attempt1 UUID := gen_random_uuid();
  v_attempt2 UUID := gen_random_uuid();
  v_attempt3 UUID := gen_random_uuid();
  v_canonical_asset1 UUID := gen_random_uuid();
  v_canonical_asset2 UUID := gen_random_uuid();
  v_canonical_asset3 UUID := gen_random_uuid();
  v_exception1 UUID := gen_random_uuid();
  v_exception2 UUID := gen_random_uuid();
  v_exception3 UUID := gen_random_uuid();
  v_proof_asset1 UUID := gen_random_uuid();
  v_proof_asset3 UUID := gen_random_uuid();
  v_intent1 UUID := gen_random_uuid();
  v_intent3 UUID := gen_random_uuid();
  v_caught BOOLEAN;
  v_status TEXT;
  v_count BIGINT;
BEGIN
  PERFORM set_config('session_replication_role', 'replica', true);

  INSERT INTO users(id, email, normalized_email, display_name, password_hash, status)
  VALUES (v_actor, 'm3b2-fixture-' || v_actor::text || '@example.invalid',
          'm3b2-fixture-' || v_actor::text || '@example.invalid',
          'M3B2 Test Actor', 'fixture-password-hash', 'ACTIVE');

  INSERT INTO bookings(
    id, booking_reference, booker_id, travel_product_id, departure_id, price_package_id, price_package_tier_id, meeting_point_id,
    status, participation_type_snapshot, participant_count, currency, grand_total, checkout_intake_version,
    data_attested_by_booker, data_attested_at, attestation_text_version, confirmed_at
  ) VALUES (
    v_booking, 'M3B2-' || left(v_booking::text, 12), v_actor, gen_random_uuid(),
    gen_random_uuid(), gen_random_uuid(), gen_random_uuid(), gen_random_uuid(), 'CONFIRMED', 'OPEN_TRIP', 1, 'IDR', 100.00, 1,
    true, NOW(), 'M3B2-TEST', NOW()
  );

  INSERT INTO payment_obligations(
    id, booking_id, obligation_code, currency, amount_due, payment_plan, status
  ) VALUES (v_obligation, v_booking, 'M3B2-' || left(v_obligation::text, 12), 'IDR', 100.00, 'FULL', 'PAID');

  INSERT INTO refunds(
    id, booking_id, payment_obligation_id, requested_by_type, requested_by_user_id,
    requested_amount, approved_amount, currency, reason, status, requested_at,
    decided_by_user_id, decided_at, decision_reason
  ) VALUES
    (v_refund1, v_booking, v_obligation, 'BOOKER', v_actor, 100.00, 100.00, 'IDR', 'M3B2 fixture refund one', 'PAID', NOW(), v_actor, NOW(), 'Approved fixture refund'),
    (v_refund2, v_booking, v_obligation, 'BOOKER', v_actor, 100.00, 100.00, 'IDR', 'M3B2 fixture refund two', 'PAID', NOW(), v_actor, NOW(), 'Approved fixture refund'),
    (v_refund3, v_booking, v_obligation, 'BOOKER', v_actor, 100.00, 100.00, 'IDR', 'M3B2 fixture refund three', 'PAID', NOW(), v_actor, NOW(), 'Approved fixture refund');

  INSERT INTO media_assets(
    id, storage_key, original_filename, mime_type, size_bytes, checksum,
    purpose, visibility, scan_status, uploaded_by_user_id
  ) VALUES
    (v_canonical_asset1, 'fixture/canonical/' || v_canonical_asset1::text, 'canonical-1.pdf', 'application/pdf', 100, repeat('a',64), 'REFUND_PROOF', 'RESTRICTED', 'CLEAN', v_actor),
    (v_canonical_asset2, 'fixture/canonical/' || v_canonical_asset2::text, 'canonical-2.pdf', 'application/pdf', 100, repeat('b',64), 'REFUND_PROOF', 'RESTRICTED', 'CLEAN', v_actor),
    (v_canonical_asset3, 'fixture/canonical/' || v_canonical_asset3::text, 'canonical-3.pdf', 'application/pdf', 100, repeat('c',64), 'REFUND_PROOF', 'RESTRICTED', 'CLEAN', v_actor);

  INSERT INTO refund_payouts(
    id, refund_id, payout_sequence, amount, currency, payout_reference, proof_media_asset_id, paid_at, recorded_by_user_id
  ) VALUES
    (v_payout1, v_refund1, 1, 100.00, 'IDR', 'M3B2-PAYOUT-1-' || left(v_payout1::text,8), v_canonical_asset1, '2026-12-12T09:00:00Z', v_actor),
    (v_payout2, v_refund2, 1, 100.00, 'IDR', 'M3B2-PAYOUT-2-' || left(v_payout2::text,8), v_canonical_asset2, '2026-12-12T09:00:00Z', v_actor),
    (v_payout3, v_refund3, 1, 100.00, 'IDR', 'M3B2-PAYOUT-3-' || left(v_payout3::text,8), v_canonical_asset3, '2026-12-12T09:00:00Z', v_actor);

  INSERT INTO refund_payout_attempts(
    id, refund_id, attempt_number, intended_amount, currency, status, attempted_at, external_reference, initiated_by_user_id
  ) VALUES
    (v_attempt1, v_refund1, 1, 100.00, 'IDR', 'UNKNOWN', '2026-12-12T09:30:00Z', 'M3B2-ATTEMPT-1', v_actor),
    (v_attempt2, v_refund2, 1, 100.00, 'IDR', 'UNKNOWN', '2026-12-12T09:30:00Z', 'M3B2-ATTEMPT-2', v_actor),
    (v_attempt3, v_refund3, 1, 100.00, 'IDR', 'UNKNOWN', '2026-12-12T09:30:00Z', 'M3B2-ATTEMPT-3', v_actor);

  PERFORM set_config('session_replication_role', 'origin', true);

  INSERT INTO refund_payout_exceptions(
    id, refund_id, payout_attempt_id, external_provider, settlement_account_reference,
    external_transfer_reference, amount, currency, transferred_at, reason, recorded_by_user_id
  ) VALUES
    (v_exception1, v_refund1, v_attempt1, 'BANK_X', 'SETTLEMENT-1', 'BANK-TRANSFER-1', 100.00, 'IDR',
     '2026-12-12T10:00:00Z', 'External duplicate transfer evidence', v_actor),
    (v_exception3, v_refund3, v_attempt3, 'BANK_X', 'SETTLEMENT-1', 'BANK-TRANSFER-3', 100.00, 'IDR',
     '2026-12-12T10:00:00Z', 'External duplicate transfer evidence', v_actor);

  v_caught := false;
  BEGIN
    INSERT INTO refund_payout_exceptions(
      refund_id, payout_attempt_id, external_provider, settlement_account_reference,
      external_transfer_reference, amount, currency, transferred_at, reason, recorded_by_user_id
    ) VALUES (
      v_refund2, v_attempt2, 'BANK_X', 'SETTLEMENT-1', 'BANK-TRANSFER-1', 100.00, 'IDR',
      '2026-12-12T10:00:00Z', 'Duplicate external reference probe', v_actor
    );
  EXCEPTION WHEN unique_violation THEN
    v_caught := true;
  END;
  IF NOT v_caught THEN RAISE EXCEPTION 'M3B2 must reject duplicate provider/account/transfer identity'; END IF;

  v_caught := false;
  BEGIN
    INSERT INTO refund_payout_attempts(
      refund_id, attempt_number, intended_amount, currency, status, attempted_at, external_reference
    ) VALUES (v_refund2, 2, 100.00, 'IDR', 'PENDING', NOW(), 'M3B2-SECOND-ACTIVE');
  EXCEPTION WHEN unique_violation THEN
    v_caught := true;
  END;
  IF NOT v_caught THEN RAISE EXCEPTION 'M3B2 must allow only one active payout attempt per Refund'; END IF;

  v_caught := false;
  BEGIN
    INSERT INTO refund_payout_attempts(
      refund_id, attempt_number, intended_amount, currency, status, attempted_at, external_reference
    ) VALUES (v_refund2, 3, 100.00, 'IDR', 'EXTERNAL_DUPLICATE', NOW(), 'M3B2-DIRECT-EXTERNAL');
  EXCEPTION WHEN raise_exception THEN
    v_caught := true;
  END;
  IF NOT v_caught THEN RAISE EXCEPTION 'M3B2 must prevent direct EXTERNAL_DUPLICATE insertion'; END IF;

  v_caught := false;
  BEGIN
    UPDATE refund_payout_attempts
    SET status = 'EXTERNAL_DUPLICATE', external_reference = 'BANK-TRANSFER-2'
    WHERE id = v_attempt2;
  EXCEPTION WHEN raise_exception THEN
    v_caught := true;
  END;
  IF NOT v_caught THEN RAISE EXCEPTION 'M3B2 must reject EXTERNAL_DUPLICATE without a VERIFIED exception'; END IF;

  INSERT INTO media_assets(
    id, storage_key, original_filename, mime_type, size_bytes, checksum,
    purpose, visibility, scan_status, uploaded_by_user_id
  ) VALUES
    (v_proof_asset1, 'fixture/exception/' || v_proof_asset1::text, 'exception-1.pdf', 'application/pdf', 100, repeat('d',64), 'REFUND_PROOF', 'RESTRICTED', 'CLEAN', v_actor),
    (v_proof_asset3, 'fixture/exception/' || v_proof_asset3::text, 'exception-3.pdf', 'application/pdf', 100, repeat('e',64), 'REFUND_PROOF', 'RESTRICTED', 'CLEAN', v_actor);

  INSERT INTO media_asset_upload_intents(
    id, media_asset_id, purpose, refund_payout_exception_id, status, expires_at,
    created_by_user_id, created_at, updated_at
  ) VALUES
    (v_intent1, v_proof_asset1, 'REFUND_PROOF', v_exception1, 'AUTHORIZED', NOW() + INTERVAL '15 minutes', v_actor, NOW(), NOW()),
    (v_intent3, v_proof_asset3, 'REFUND_PROOF', v_exception3, 'AUTHORIZED', NOW() + INTERVAL '15 minutes', v_actor, NOW(), NOW());

  UPDATE media_asset_upload_intents
  SET status = 'UPLOADED', uploaded_at = NOW(), updated_at = NOW()
  WHERE id IN (v_intent1, v_intent3);

  UPDATE media_asset_upload_intents
  SET status = 'CLAIMED', claimed_at = NOW(), updated_at = NOW()
  WHERE id IN (v_intent1, v_intent3);

  UPDATE refund_payout_exceptions
  SET status = 'VERIFIED', proof_media_asset_id = v_proof_asset1,
      verified_by_user_id = v_actor, verified_at = NOW()
  WHERE id = v_exception1;

  UPDATE refund_payout_attempts
  SET status = 'EXTERNAL_DUPLICATE', external_reference = 'BANK-TRANSFER-1'
  WHERE id = v_attempt1;

  UPDATE refund_payout_exceptions
  SET status = 'REJECTED', proof_media_asset_id = v_proof_asset3,
      verified_by_user_id = v_actor, verified_at = NOW()
  WHERE id = v_exception3;

  UPDATE refund_payout_attempts
  SET status = 'FAILED', failure_code = 'EXTERNAL_DUPLICATE_NOT_CONFIRMED',
      failure_reason = 'Bank record did not confirm a duplicate transfer'
  WHERE id = v_attempt3;

  v_caught := false;
  BEGIN
    UPDATE refund_payout_exceptions
    SET status = 'REJECTED'
    WHERE id = v_exception1;
  EXCEPTION WHEN raise_exception THEN
    v_caught := true;
  END;
  IF NOT v_caught THEN RAISE EXCEPTION 'M3B2 exception terminal decision must be immutable'; END IF;

  v_caught := false;
  BEGIN
    UPDATE refund_payout_attempts
    SET status = 'FAILED', failure_code = 'LATE-CHANGE', failure_reason = 'Must remain terminal'
    WHERE id = v_attempt1;
  EXCEPTION WHEN raise_exception THEN
    v_caught := true;
  END;
  IF NOT v_caught THEN RAISE EXCEPTION 'M3B2 EXTERNAL_DUPLICATE attempt must be terminal'; END IF;

  SELECT status INTO v_status FROM refund_payout_exceptions WHERE id = v_exception1;
  IF v_status <> 'VERIFIED' THEN RAISE EXCEPTION 'M3B2 VERIFIED exception state was not retained'; END IF;
  SELECT status INTO v_status FROM refund_payout_attempts WHERE id = v_attempt1;
  IF v_status <> 'EXTERNAL_DUPLICATE' THEN RAISE EXCEPTION 'M3B2 duplicate attempt state was not retained'; END IF;
  SELECT status INTO v_status FROM refund_payout_exceptions WHERE id = v_exception3;
  IF v_status <> 'REJECTED' THEN RAISE EXCEPTION 'M3B2 REJECTED exception state was not retained'; END IF;
  SELECT status INTO v_status FROM refund_payout_attempts WHERE id = v_attempt3;
  IF v_status <> 'FAILED' THEN RAISE EXCEPTION 'M3B2 rejected exception must leave the attempt FAILED'; END IF;
  SELECT count(*) INTO v_count FROM refund_payouts WHERE refund_id = v_refund1;
  IF v_count <> 1 THEN RAISE EXCEPTION 'M3B2 must preserve one canonical RefundPayout'; END IF;
  SELECT status INTO v_status FROM refunds WHERE id = v_refund1;
  IF v_status <> 'PAID' THEN RAISE EXCEPTION 'M3B2 must not mutate Refund PAID status'; END IF;
END;
$m3b2_runtime$;

SET CONSTRAINTS ALL IMMEDIATE;
ROLLBACK;
