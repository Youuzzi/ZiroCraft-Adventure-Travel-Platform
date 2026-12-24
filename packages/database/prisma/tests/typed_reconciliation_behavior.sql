-- M3C: typed source, statement identity, append-only match, and full reversal guards.
-- Run against the migrated PostgreSQL database. All fixtures are rolled back.
BEGIN;
DO $m3c_catalog$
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
$m3c_catalog$;

-- Exercise actual PostgreSQL inserts, source ceilings, full reversal, statement identity,
-- and append-only behavior using an isolated canonical PaymentTransaction fixture.
DO $m3c_runtime$
DECLARE
  v_actor UUID := gen_random_uuid();
  v_obligation UUID := gen_random_uuid();
  v_source_booking UUID := gen_random_uuid();
  v_source UUID := gen_random_uuid();
  v_match1 UUID := gen_random_uuid();
  v_match2 UUID := gen_random_uuid();
  v_reversal UUID := gen_random_uuid();
  v_idem1 UUID := gen_random_uuid();
  v_idem2 UUID := gen_random_uuid();
  v_idem3 UUID := gen_random_uuid();
  v_idem4 UUID := gen_random_uuid();
  v_idem5 UUID := gen_random_uuid();
  v_idem6 UUID := gen_random_uuid();
  v_idem7 UUID := gen_random_uuid();
  v_idem8 UUID := gen_random_uuid();
  v_idem9 UUID := gen_random_uuid();
  v_idem10 UUID := gen_random_uuid();
  v_idem11 UUID := gen_random_uuid();
  v_return_idem UUID := gen_random_uuid();
  v_refund_id UUID := gen_random_uuid();
  v_payout_source UUID := gen_random_uuid();
  v_refund_attempt UUID := gen_random_uuid();
  v_verified_exception UUID := gen_random_uuid();
  v_pending_refund_id UUID := gen_random_uuid();
  v_pending_attempt UUID := gen_random_uuid();
  v_pending_exception UUID := gen_random_uuid();
  v_return_booking UUID := gen_random_uuid();
  v_return_obligation UUID := gen_random_uuid();
  v_payment_exception UUID := gen_random_uuid();
  v_return_attempt UUID := gen_random_uuid();
  v_return_resolution UUID := gen_random_uuid();
  v_match_payout UUID := gen_random_uuid();
  v_match_exception UUID := gen_random_uuid();
  v_match_return UUID := gen_random_uuid();
  v_caught BOOLEAN;
  v_count BIGINT;
BEGIN
  -- Only fixture ancestry FKs are bypassed. M3C constraints/triggers remain active
  -- after switching back to origin before any reconciliation behavior is exercised.
  PERFORM set_config('session_replication_role', 'replica', true);

  INSERT INTO users(id, email, normalized_email, display_name, password_hash, status)
  VALUES (v_actor, 'm3c-fixture-' || v_actor::text || '@example.invalid',
          'm3c-fixture-' || v_actor::text || '@example.invalid',
          'M3C Test Actor', 'fixture-password-hash', 'ACTIVE');

  INSERT INTO payment_obligations(
    id, booking_id, obligation_code, currency, amount_due, payment_plan, status
  ) VALUES (
    v_obligation, v_source_booking, 'M3C-SOURCE-' || left(v_obligation::text, 8),
    'IDR', 100.00, 'FULL', 'PAID'
  );

  INSERT INTO payment_transactions(
    id, transaction_reference, payment_obligation_id, booking_id, payment_stage,
    amount, currency, received_at, recorded_by_user_id
  ) VALUES (
    v_source, 'M3C-' || left(v_source::text, 24), v_obligation, v_source_booking, 'FULL',
    100.00, 'IDR', NOW(), v_actor
  );

  -- Additional typed canonical sources are seeded with their FK ancestry bypassed;
  -- their source eligibility checks run normally when reconciliation rows are inserted.
  INSERT INTO refunds(
    id, booking_id, payment_obligation_id, requested_by_type, requested_by_user_id,
    requested_amount, approved_amount, currency, reason, status, requested_at,
    decided_by_user_id, decided_at, decision_reason
  ) VALUES
    (v_refund_id, gen_random_uuid(), v_obligation, 'BOOKER', v_actor, 40.00, 40.00,
     'IDR', 'M3C canonical payout source', 'PAID', NOW(), v_actor, NOW(), 'Fixture approved'),
    (v_pending_refund_id, gen_random_uuid(), v_obligation, 'BOOKER', v_actor, 20.00, 20.00,
     'IDR', 'M3C pending exception source', 'PAID', NOW(), v_actor, NOW(), 'Fixture approved');

  INSERT INTO refund_payouts(
    id, refund_id, payout_sequence, amount, currency, payout_reference,
    proof_media_asset_id, paid_at, recorded_by_user_id
  ) VALUES (
    v_payout_source, v_refund_id, 1, 40.00, 'IDR', 'M3C-PAYOUT-' || left(v_payout_source::text, 8),
    gen_random_uuid(), NOW(), v_actor
  );

  INSERT INTO refund_payout_attempts(
    id, refund_id, attempt_number, intended_amount, currency, status,
    attempted_at, external_reference, initiated_by_user_id
  ) VALUES
    (v_refund_attempt, v_refund_id, 2, 20.00, 'IDR', 'EXTERNAL_DUPLICATE', NOW(), 'M3C-VERIFIED-DUP', v_actor),
    (v_pending_attempt, v_pending_refund_id, 2, 20.00, 'IDR', 'EXTERNAL_DUPLICATE', NOW(), 'M3C-PENDING-DUP', v_actor);

  INSERT INTO refund_payout_exceptions(
    id, refund_id, payout_attempt_id, external_provider, settlement_account_reference,
    external_transfer_reference, amount, currency, transferred_at, proof_media_asset_id,
    status, reason, recorded_by_user_id, verified_by_user_id, verified_at
  ) VALUES
    (v_verified_exception, v_refund_id, v_refund_attempt, 'BANK_TEST', 'M3C-SETTLEMENT',
     'M3C-VERIFIED-TRANSFER', 20.00, 'IDR', NOW(), gen_random_uuid(),
     'VERIFIED', 'M3C verified duplicate cash-out', v_actor, v_actor, NOW()),
    (v_pending_exception, v_pending_refund_id, v_pending_attempt, 'BANK_TEST', 'M3C-SETTLEMENT',
     'M3C-PENDING-TRANSFER', 20.00, 'IDR', NOW(), NULL,
     'PENDING_REVIEW', 'M3C pending duplicate cash-out', v_actor, NULL, NULL);

  INSERT INTO payment_obligations(
    id, booking_id, obligation_code, currency, amount_due, payment_plan, status
  ) VALUES (
    v_return_obligation, v_return_booking, 'M3C-RETURN-' || left(v_return_obligation::text, 8),
    'IDR', 30.00, 'FULL', 'PAID'
  );

  INSERT INTO payment_exceptions(
    id, booking_id, payment_obligation_id, provider_code, provider_event_reference,
    payment_stage, expected_amount, received_amount, currency, provider_occurred_at,
    exception_code, status, source_payload_hash
  ) VALUES (
    v_payment_exception, v_return_booking, v_return_obligation, 'BANK_TEST',
    'M3C-RETURN-EVENT-' || left(v_payment_exception::text, 8), 'FULL', 30.00, 30.00,
    'IDR', NOW(), 'DUPLICATE_PAYMENT', 'RESOLVED', repeat('d',64)
  );

  INSERT INTO payment_exception_return_payout_attempts(
    id, payment_exception_id, attempt_number, intended_amount, currency, status,
    external_reference, successful_resolution_id, attempted_at, initiated_by_user_id
  ) VALUES (
    v_return_attempt, v_payment_exception, 1, 30.00, 'IDR', 'SUCCEEDED',
    'M3C-RETURN-TRANSFER', v_return_resolution, NOW(), v_actor
  );

  INSERT INTO idempotency_records(id, scope, idempotency_key, request_hash, response_reference)
  VALUES (v_return_idem, 'm3c-test-resolution', 'return-' || v_return_idem::text,
          repeat('e',64), v_return_resolution);

  INSERT INTO payment_exception_resolutions(
    id, payment_exception_id, payout_attempt_id, resolution_code, resolved_amount,
    payout_reference, proof_media_asset_id, reason, resolved_by_user_id, idempotency_record_id
  ) VALUES (
    v_return_resolution, v_payment_exception, v_return_attempt, 'RETURN_FUNDS', 30.00,
    'M3C-RETURN-TRANSFER', gen_random_uuid(), 'M3C finalized RETURN_FUNDS fixture',
    v_actor, v_return_idem
  );

  PERFORM set_config('session_replication_role', 'origin', true);

  INSERT INTO idempotency_records(id, scope, idempotency_key, request_hash, response_reference)
  VALUES
    (v_idem1, 'm3c-test', 'match-1-' || v_idem1::text, repeat('1',64), v_match1),
    (v_idem2, 'm3c-test', 'match-2-' || v_idem2::text, repeat('2',64), v_match2),
    (v_idem3, 'm3c-test', 'reverse-1-' || v_idem3::text, repeat('3',64), v_reversal),
    (v_idem4, 'm3c-test', 'over-ceiling-' || v_idem4::text, repeat('4',64), gen_random_uuid()),
    (v_idem5, 'm3c-test', 'partial-reverse-' || v_idem5::text, repeat('5',64), gen_random_uuid()),
    (v_idem6, 'm3c-test', 'duplicate-line-' || v_idem6::text, repeat('6',64), gen_random_uuid()),
    (v_idem7, 'm3c-test', 'post-reversal-over-' || v_idem7::text, repeat('7',64), gen_random_uuid()),
    (v_idem8, 'm3c-test', 'refund-payout-' || v_idem8::text, repeat('8',64), v_match_payout),
    (v_idem9, 'm3c-test', 'refund-exception-' || v_idem9::text, repeat('9',64), v_match_exception),
    (v_idem10, 'm3c-test', 'return-funds-' || v_idem10::text, repeat('a',64), v_match_return),
    (v_idem11, 'm3c-test', 'pending-exception-' || v_idem11::text, repeat('b',64), gen_random_uuid());

  INSERT INTO reconciliation_records(
    id, source_type, payment_transaction_id, statement_provider,
    settlement_account_reference, statement_line_reference, reconciled_amount,
    currency, reconciled_at, reference_note, creation_channel,
    reconciled_by_user_id, idempotency_record_id
  ) VALUES (
    v_match1, 'PAYMENT_TRANSACTION', v_source, 'BANK_TEST',
    'SETTLEMENT-M3C', 'LINE-M3C-001', 60.00,
    'IDR', NOW(), 'M3C first canonical match', 'ADMIN', v_actor, v_idem1
  );

  -- A second active match that would exceed 100.00 must be rejected.
  v_caught := false;
  BEGIN
    INSERT INTO reconciliation_records(
      source_type, payment_transaction_id, statement_provider,
      settlement_account_reference, statement_line_reference, reconciled_amount,
      currency, reconciled_at, reference_note, creation_channel,
      reconciled_by_user_id, idempotency_record_id
    ) VALUES (
      'PAYMENT_TRANSACTION', v_source, 'BANK_TEST',
      'SETTLEMENT-M3C', 'LINE-M3C-OVER-1', 50.00,
      'IDR', NOW(), 'M3C over ceiling attempt', 'ADMIN', v_actor, v_idem4
    );
  EXCEPTION WHEN OTHERS THEN
    v_caught := true;
  END;
  IF NOT v_caught THEN RAISE EXCEPTION 'M3C accepted a match above canonical source amount'; END IF;

  -- Reversal is all-or-nothing: a partial reversal is rejected.
  v_caught := false;
  BEGIN
    INSERT INTO reconciliation_reversals(
      reconciliation_record_id, reversed_amount, reason, evidence_reference,
      reversed_by_user_id, idempotency_record_id
    ) VALUES (
      v_match1, 59.99, 'M3C partial reversal attempt', 'CASE-M3C-PARTIAL', v_actor, v_idem5
    );
  EXCEPTION WHEN OTHERS THEN
    v_caught := true;
  END;
  IF NOT v_caught THEN RAISE EXCEPTION 'M3C accepted a partial reversal'; END IF;

  INSERT INTO reconciliation_reversals(
    id, reconciliation_record_id, reversed_amount, reason, evidence_reference,
    reversed_by_user_id, idempotency_record_id
  ) VALUES (
    v_reversal, v_match1, 60.00, 'M3C full reversal for fixture', 'CASE-M3C-FULL', v_actor, v_idem3
  );

  -- Reversed matches no longer consume source ceiling, so another 60.00 is valid.
  INSERT INTO reconciliation_records(
    id, source_type, payment_transaction_id, statement_provider,
    settlement_account_reference, statement_line_reference, reconciled_amount,
    currency, reconciled_at, reference_note, creation_channel,
    reconciled_by_user_id, idempotency_record_id
  ) VALUES (
    v_match2, 'PAYMENT_TRANSACTION', v_source, 'BANK_TEST',
    'SETTLEMENT-M3C', 'LINE-M3C-002', 60.00,
    'IDR', NOW(), 'M3C replacement match after reversal', 'ADMIN', v_actor, v_idem2
  );

  -- Original statement-line identity remains reserved even after reversal.
  v_caught := false;
  BEGIN
    INSERT INTO reconciliation_records(
      source_type, payment_transaction_id, statement_provider,
      settlement_account_reference, statement_line_reference, reconciled_amount,
      currency, reconciled_at, reference_note, creation_channel,
      reconciled_by_user_id, idempotency_record_id
    ) VALUES (
      'PAYMENT_TRANSACTION', v_source, 'BANK_TEST',
      'SETTLEMENT-M3C', 'LINE-M3C-001', 1.00,
      'IDR', NOW(), 'M3C duplicate statement identity', 'ADMIN', v_actor, v_idem6
    );
  EXCEPTION WHEN unique_violation THEN
    v_caught := true;
  END;
  IF NOT v_caught THEN RAISE EXCEPTION 'M3C allowed a reused statement-line identity after reversal'; END IF;

  -- Net active matches are now 60.00; another 41.00 must exceed the source ceiling.
  v_caught := false;
  BEGIN
    INSERT INTO reconciliation_records(
      source_type, payment_transaction_id, statement_provider,
      settlement_account_reference, statement_line_reference, reconciled_amount,
      currency, reconciled_at, reference_note, creation_channel,
      reconciled_by_user_id, idempotency_record_id
    ) VALUES (
      'PAYMENT_TRANSACTION', v_source, 'BANK_TEST',
      'SETTLEMENT-M3C', 'LINE-M3C-OVER-2', 41.00,
      'IDR', NOW(), 'M3C post-reversal over ceiling', 'ADMIN', v_actor, v_idem7
    );
  EXCEPTION WHEN OTHERS THEN
    v_caught := true;
  END;
  IF NOT v_caught THEN RAISE EXCEPTION 'M3C post-reversal source ceiling was not enforced'; END IF;

  -- Each of the other three typed canonical sources must be accepted at its own amount/currency.
  INSERT INTO reconciliation_records(
    id, source_type, refund_payout_id, statement_provider, settlement_account_reference,
    statement_line_reference, reconciled_amount, currency, reconciled_at, reference_note,
    creation_channel, reconciled_by_user_id, idempotency_record_id
  ) VALUES (
    v_match_payout, 'REFUND_PAYOUT', v_payout_source, 'BANK_TEST', 'M3C-SETTLEMENT',
    'M3C-REFUND-PAYOUT-LINE', 40.00, 'IDR', NOW(), 'M3C successful refund payout match',
    'ADMIN', v_actor, v_idem8
  );

  INSERT INTO reconciliation_records(
    id, source_type, refund_payout_exception_id, statement_provider, settlement_account_reference,
    statement_line_reference, reconciled_amount, currency, reconciled_at, reference_note,
    creation_channel, reconciled_by_user_id, idempotency_record_id
  ) VALUES (
    v_match_exception, 'REFUND_PAYOUT_EXCEPTION', v_verified_exception, 'BANK_TEST', 'M3C-SETTLEMENT',
    'M3C-REFUND-EXCEPTION-LINE', 20.00, 'IDR', NOW(), 'M3C verified exception cash-out match',
    'ADMIN', v_actor, v_idem9
  );

  INSERT INTO reconciliation_records(
    id, source_type, payment_exception_resolution_id, statement_provider, settlement_account_reference,
    statement_line_reference, reconciled_amount, currency, reconciled_at, reference_note,
    creation_channel, reconciled_by_user_id, idempotency_record_id
  ) VALUES (
    v_match_return, 'PAYMENT_EXCEPTION_RETURN', v_return_resolution, 'BANK_TEST', 'M3C-SETTLEMENT',
    'M3C-RETURN-FUNDS-LINE', 30.00, 'IDR', NOW(), 'M3C finalized return funds match',
    'ADMIN', v_actor, v_idem10
  );

  -- PENDING_REVIEW is not a canonical cash-out source.
  v_caught := false;
  BEGIN
    INSERT INTO reconciliation_records(
      source_type, refund_payout_exception_id, statement_provider, settlement_account_reference,
      statement_line_reference, reconciled_amount, currency, reconciled_at, reference_note,
      creation_channel, reconciled_by_user_id, idempotency_record_id
    ) VALUES (
      'REFUND_PAYOUT_EXCEPTION', v_pending_exception, 'BANK_TEST', 'M3C-SETTLEMENT',
      'M3C-PENDING-EXCEPTION-LINE', 20.00, 'IDR', NOW(), 'M3C pending exception must be rejected',
      'ADMIN', v_actor, v_idem11
    );
  EXCEPTION WHEN OTHERS THEN
    v_caught := true;
  END;
  IF NOT v_caught THEN RAISE EXCEPTION 'M3C accepted a PENDING_REVIEW RefundPayoutException source'; END IF;

  -- Spoofing transaction-local provenance from the ordinary application DB identity is insufficient.
  PERFORM set_config('app.finance_import_workload_id', 'm3c-spoofed-worker', true);
  PERFORM set_config('app.finance_import_batch_reference', 'M3C-SPOOFED-BATCH', true);
  PERFORM set_config('app.finance_import_row_reference', 'M3C-SPOOFED-ROW', true);
  PERFORM set_config('app.finance_import_payload_hash', repeat('c',64), true);
  v_caught := false;
  BEGIN
    INSERT INTO reconciliation_records(
      source_type, payment_transaction_id, statement_provider, settlement_account_reference,
      statement_line_reference, reconciled_amount, currency, reconciled_at, reference_note,
      creation_channel, reconciled_by_user_id, import_batch_reference, import_row_reference,
      import_payload_hash, created_by_workload_id, idempotency_record_id
    ) VALUES (
      'PAYMENT_TRANSACTION', v_source, 'BANK_TEST', 'M3C-SETTLEMENT',
      'M3C-SPOOFED-IMPORT-LINE', 1.00, 'IDR', NOW(), NULL,
      'SYSTEM_IMPORT', NULL, 'M3C-SPOOFED-BATCH', 'M3C-SPOOFED-ROW',
      repeat('c',64), 'm3c-spoofed-worker', v_idem11
    );
  EXCEPTION WHEN OTHERS THEN
    v_caught := true;
  END;
  IF NOT v_caught THEN RAISE EXCEPTION 'M3C accepted SYSTEM_IMPORT from the ordinary application database identity'; END IF;

  -- Both canonical match and reversal facts are immutable.
  v_caught := false;
  BEGIN
    UPDATE reconciliation_records SET reference_note = 'tampered' WHERE id = v_match2;
  EXCEPTION WHEN OTHERS THEN
    v_caught := true;
  END;
  IF NOT v_caught THEN RAISE EXCEPTION 'M3C allowed mutation of an append-only reconciliation record'; END IF;

  v_caught := false;
  BEGIN
    UPDATE reconciliation_reversals SET reason = 'tampered' WHERE id = v_reversal;
  EXCEPTION WHEN OTHERS THEN
    v_caught := true;
  END;
  IF NOT v_caught THEN RAISE EXCEPTION 'M3C allowed mutation of an append-only reversal'; END IF;

  SELECT count(*) INTO v_count FROM reconciliation_records
    WHERE payment_transaction_id = v_source;
  IF v_count <> 2 THEN
    RAISE EXCEPTION 'M3C fixture expected two persisted matches after rejected attempts, found %', v_count;
  END IF;
END;
$m3c_runtime$;
ROLLBACK;
