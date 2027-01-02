-- Canonical Refund payout lifecycle: exact amount, one success, clean proof, and retry boundaries.
BEGIN;

DO $refund_payout_contract$
DECLARE
  payout_guard TEXT;
  refund_guard TEXT;
BEGIN
  IF to_regclass('public.refund_payouts_one_success_per_refund_uq') IS NULL
     OR to_regclass('public.refund_payout_attempts_one_active_per_refund_uq') IS NULL THEN
    RAISE EXCEPTION 'Canonical Refund payout unique indexes are missing';
  END IF;

  SELECT pg_get_functiondef('guard_canonical_refund_payout_insert()'::regprocedure) INTO payout_guard;
  SELECT pg_get_functiondef('guard_refund_payout_status_lifecycle()'::regprocedure) INTO refund_guard;

  IF payout_guard NOT ILIKE '%PROCESSING%'
     OR payout_guard NOT ILIKE '%approved_amount%'
     OR payout_guard NOT ILIKE '%refund_payout_attempt_id%'
     OR payout_guard NOT ILIKE '%RESTRICTED%'
     OR payout_guard NOT ILIKE '%CLEAN%' THEN
    RAISE EXCEPTION 'Canonical payout insert guard does not bind exact approved amount and restricted clean proof';
  END IF;

  IF refund_guard NOT ILIKE '%PENDING%'
     OR refund_guard NOT ILIKE '%UNKNOWN%'
     OR refund_guard NOT ILIKE '%APPROVED%'
     OR refund_guard NOT ILIKE '%FAILED%'
     OR refund_guard NOT ILIKE '%SUCCEEDED%'
     OR refund_guard NOT ILIKE '%PAID%' THEN
    RAISE EXCEPTION 'Refund payout status guard does not enforce the canonical lifecycle';
  END IF;

  IF EXISTS (
    SELECT 1 FROM role_permissions rp
    JOIN permissions p ON p.id = rp.permission_id
    WHERE p.code IN ('payment.refund.read', 'payment.refund.payout', 'payment.refund.payout.proof.read')
  ) THEN
    RAISE EXCEPTION 'Refund read/payout capabilities must not be granted role-wide';
  END IF;

  IF (SELECT count(*) FROM permissions
      WHERE code IN ('payment.refund.read', 'payment.refund.payout', 'payment.refund.payout.proof.read')) <> 3 THEN
    RAISE EXCEPTION 'Refund payout permission catalog is incomplete';
  END IF;
END;
$refund_payout_contract$;

DO $refund_payout_runtime$
DECLARE
  v_actor UUID := gen_random_uuid();
  v_booking UUID := gen_random_uuid();
  v_obligation UUID := gen_random_uuid();
  v_refund_success UUID := gen_random_uuid();
  v_refund_failure UUID := gen_random_uuid();
  v_refund_mismatch UUID := gen_random_uuid();
  v_refund_unknown UUID := gen_random_uuid();
  v_attempt_success UUID := gen_random_uuid();
  v_attempt_failure UUID := gen_random_uuid();
  v_attempt_mismatch UUID := gen_random_uuid();
  v_attempt_unknown UUID := gen_random_uuid();
  v_asset UUID := gen_random_uuid();
  v_asset_mismatch UUID := gen_random_uuid();
  v_asset_unknown UUID := gen_random_uuid();
  v_intent UUID := gen_random_uuid();
  v_intent_mismatch UUID := gen_random_uuid();
  v_intent_unknown UUID := gen_random_uuid();
  v_payout UUID := gen_random_uuid();
  v_payout_unknown UUID := gen_random_uuid();
  v_caught BOOLEAN;
  v_status TEXT;
BEGIN
  -- Seed only unrelated ancestry while foreign-key/legacy guards are bypassed.
  PERFORM set_config('session_replication_role', 'replica', true);

  INSERT INTO users(id, email, normalized_email, display_name, password_hash, status)
  VALUES (v_actor, 'refund-payout-fixture-' || v_actor::text || '@example.invalid',
          'refund-payout-fixture-' || v_actor::text || '@example.invalid',
          'Refund Payout Test Actor', 'fixture-password-hash', 'ACTIVE');

  INSERT INTO bookings(
    id, booking_reference, booker_id, travel_product_id, departure_id, price_package_id, price_package_tier_id, meeting_point_id,
    status, participation_type_snapshot, participant_count, currency, grand_total, checkout_intake_version,
    data_attested_by_booker, data_attested_at, attestation_text_version, confirmed_at
  ) VALUES (
    v_booking, 'RFP-' || left(v_booking::text, 12), v_actor, gen_random_uuid(),
    gen_random_uuid(), gen_random_uuid(), gen_random_uuid(), gen_random_uuid(), 'CONFIRMED', 'OPEN_TRIP', 1, 'IDR', 1000.00, 1,
    true, NOW(), 'REFUND-PAYOUT-TEST', NOW()
  );

  INSERT INTO payment_obligations(id, booking_id, obligation_code, currency, amount_due, payment_plan, status)
  VALUES (v_obligation, v_booking, 'RFP-' || left(v_obligation::text, 12), 'IDR', 1000.00, 'FULL', 'PAID');

  INSERT INTO refunds(
    id, booking_id, payment_obligation_id, requested_by_type, requested_by_user_id,
    requested_amount, approved_amount, currency, reason, status, requested_at,
    decided_by_user_id, decided_at, decision_reason
  ) VALUES
    (v_refund_success, v_booking, v_obligation, 'BOOKER', v_actor, 500.00, 500.00, 'IDR',
     'Canonical payout success fixture', 'APPROVED', NOW(), v_actor, NOW(), 'Approved test refund'),
    (v_refund_failure, v_booking, v_obligation, 'BOOKER', v_actor, 250.00, 250.00, 'IDR',
     'Canonical payout failure fixture', 'APPROVED', NOW(), v_actor, NOW(), 'Approved test refund'),
    (v_refund_mismatch, v_booking, v_obligation, 'BOOKER', v_actor, 250.00, 250.00, 'IDR',
     'Canonical payout mismatch fixture', 'APPROVED', NOW(), v_actor, NOW(), 'Approved test refund'),
    (v_refund_unknown, v_booking, v_obligation, 'BOOKER', v_actor, 100.00, 100.00, 'IDR',
     'Canonical payout unknown fixture', 'APPROVED', NOW(), v_actor, NOW(), 'Approved test refund');

  INSERT INTO refund_payout_attempts(
    id, refund_id, attempt_number, intended_amount, currency, status, attempted_at, external_reference, initiated_by_user_id
  ) VALUES
    (v_attempt_success, v_refund_success, 1, 500.00, 'IDR', 'PENDING', NOW() - INTERVAL '2 minutes', 'RFP-SUCCESS-ATTEMPT', v_actor),
    (v_attempt_failure, v_refund_failure, 1, 250.00, 'IDR', 'PENDING', NOW() - INTERVAL '2 minutes', 'RFP-FAILURE-ATTEMPT', v_actor),
    (v_attempt_mismatch, v_refund_mismatch, 1, 250.00, 'IDR', 'PENDING', NOW() - INTERVAL '2 minutes', 'RFP-MISMATCH-ATTEMPT', v_actor),
    (v_attempt_unknown, v_refund_unknown, 1, 100.00, 'IDR', 'UNKNOWN', NOW() - INTERVAL '2 minutes', 'RFP-UNKNOWN-ATTEMPT', v_actor);

  INSERT INTO media_assets(
    id, storage_key, original_filename, mime_type, size_bytes, checksum,
    purpose, visibility, scan_status, uploaded_by_user_id, storage_object_version
  ) VALUES (
    v_asset, 'private/refund-payout/' || v_asset::text, 'refund-proof.png', 'image/png', 128, repeat('a', 64),
    'REFUND_PROOF', 'RESTRICTED', 'CLEAN', v_actor, 'fixture-version-1'
  );

  INSERT INTO media_asset_upload_intents(
    id, media_asset_id, purpose, refund_payout_attempt_id, status, expires_at,
    uploaded_at, created_by_user_id, created_at, updated_at
  ) VALUES (
    v_intent, v_asset, 'REFUND_PROOF', v_attempt_success, 'UPLOADED', NOW() + INTERVAL '15 minutes',
    NOW(), v_actor, NOW(), NOW()
  );

  INSERT INTO media_assets(
    id, storage_key, original_filename, mime_type, size_bytes, checksum,
    purpose, visibility, scan_status, uploaded_by_user_id, storage_object_version
  ) VALUES (
    v_asset_mismatch, 'private/refund-payout/' || v_asset_mismatch::text, 'refund-proof-mismatch.png', 'image/png', 128, repeat('b', 64),
    'REFUND_PROOF', 'RESTRICTED', 'CLEAN', v_actor, 'fixture-version-mismatch'
  );

  INSERT INTO media_asset_upload_intents(
    id, media_asset_id, purpose, refund_payout_attempt_id, status, expires_at,
    uploaded_at, created_by_user_id, created_at, updated_at
  ) VALUES (
    v_intent_mismatch, v_asset_mismatch, 'REFUND_PROOF', v_attempt_mismatch, 'UPLOADED', NOW() + INTERVAL '15 minutes',
    NOW(), v_actor, NOW(), NOW()
  );

  INSERT INTO media_assets(
    id, storage_key, original_filename, mime_type, size_bytes, checksum,
    purpose, visibility, scan_status, uploaded_by_user_id, storage_object_version
  ) VALUES (
    v_asset_unknown, 'private/refund-payout/' || v_asset_unknown::text, 'refund-proof-unknown.png', 'image/png', 128, repeat('c', 64),
    'REFUND_PROOF', 'RESTRICTED', 'CLEAN', v_actor, 'fixture-version-unknown'
  );

  INSERT INTO media_asset_upload_intents(
    id, media_asset_id, purpose, refund_payout_attempt_id, status, expires_at,
    uploaded_at, created_by_user_id, created_at, updated_at
  ) VALUES (
    v_intent_unknown, v_asset_unknown, 'REFUND_PROOF', v_attempt_unknown, 'UPLOADED', NOW() + INTERVAL '15 minutes',
    NOW(), v_actor, NOW(), NOW()
  );

  PERFORM set_config('session_replication_role', 'origin', true);

  UPDATE refunds SET status = 'PROCESSING' WHERE id = v_refund_success;
  INSERT INTO refund_payouts(
    id, refund_id, payout_sequence, amount, currency, payout_reference, proof_media_asset_id, paid_at, recorded_by_user_id
  ) VALUES (
    v_payout, v_refund_success, 1, 500.00, 'IDR', 'RFP-PAID-' || left(v_payout::text, 8), v_asset, NOW(), v_actor
  );
  UPDATE refund_payout_attempts SET status = 'SUCCEEDED', payout_id = v_payout WHERE id = v_attempt_success;
  UPDATE refunds SET status = 'PAID' WHERE id = v_refund_success;
  SELECT status INTO v_status FROM media_asset_upload_intents WHERE id = v_intent;
  IF v_status <> 'CLAIMED' THEN RAISE EXCEPTION 'RefundPayout insert trigger must claim its exact proof intent'; END IF;

  SELECT status INTO v_status FROM refunds WHERE id = v_refund_success;
  IF v_status <> 'PAID' THEN RAISE EXCEPTION 'Exact evidenced payout did not transition Refund to PAID'; END IF;

  UPDATE refunds SET status = 'PROCESSING' WHERE id = v_refund_unknown;
  INSERT INTO refund_payouts(
    id, refund_id, payout_sequence, amount, currency, payout_reference, proof_media_asset_id, paid_at, recorded_by_user_id
  ) VALUES (
    v_payout_unknown, v_refund_unknown, 1, 100.00, 'IDR', 'RFP-UNKNOWN-PAID-' || left(v_payout_unknown::text, 8),
    v_asset_unknown, NOW(), v_actor
  );
  UPDATE refund_payout_attempts SET status = 'SUCCEEDED', payout_id = v_payout_unknown WHERE id = v_attempt_unknown;
  UPDATE refunds SET status = 'PAID' WHERE id = v_refund_unknown;
  SELECT status INTO v_status FROM media_asset_upload_intents WHERE id = v_intent_unknown;
  IF v_status <> 'CLAIMED' THEN RAISE EXCEPTION 'Verified UNKNOWN attempt must claim its proof when payout succeeds'; END IF;

  v_caught := false;
  BEGIN
    UPDATE refunds SET status = 'APPROVED' WHERE id = v_refund_success;
  EXCEPTION WHEN check_violation THEN
    v_caught := true;
  END;
  IF NOT v_caught THEN RAISE EXCEPTION 'PAID Refund must be terminal'; END IF;

  UPDATE refunds SET status = 'PROCESSING' WHERE id = v_refund_failure;
  UPDATE refund_payout_attempts
    SET status = 'FAILED', failure_code = 'BANK_REJECTED', failure_reason = 'Bank rejected before settlement'
    WHERE id = v_attempt_failure;
  UPDATE refunds SET status = 'APPROVED' WHERE id = v_refund_failure;

  SELECT status INTO v_status FROM refunds WHERE id = v_refund_failure;
  IF v_status <> 'APPROVED' THEN RAISE EXCEPTION 'Confirmed failed attempt must return Refund to APPROVED for a new attempt'; END IF;

  UPDATE refunds SET status = 'PROCESSING' WHERE id = v_refund_mismatch;
  v_caught := false;
  BEGIN
    INSERT INTO refund_payouts(
      refund_id, payout_sequence, amount, currency, payout_reference, proof_media_asset_id, paid_at
    ) VALUES (
      v_refund_mismatch, 1, 249.99, 'IDR', 'RFP-WRONG-AMOUNT', v_asset_mismatch, NOW()
    );
  EXCEPTION WHEN check_violation THEN
    v_caught := true;
  END;
  IF NOT v_caught THEN RAISE EXCEPTION 'Payout amount must equal the approved amount'; END IF;
END;
$refund_payout_runtime$;

SET CONSTRAINTS ALL IMMEDIATE;
ROLLBACK;
