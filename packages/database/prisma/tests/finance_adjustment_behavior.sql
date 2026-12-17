-- M3F: new FinanceAdjustment writes are idempotent, append-only, and fully reversible.
BEGIN;
SELECT set_config('app.request_id', gen_random_uuid()::text, true);
SELECT set_config('app.source_ip', '127.0.0.1', true);
SELECT set_config('app.user_agent', 'm3f-postgres-test', true);
DO $m3f$
DECLARE
  v_user uuid := gen_random_uuid();
  v_category uuid := gen_random_uuid();
  v_reference uuid := gen_random_uuid();
  v_source uuid := gen_random_uuid();
  v_reversal uuid := gen_random_uuid();
  v_bad_source uuid := gen_random_uuid();
  v_bad_reversal uuid := gen_random_uuid();
  v_duplicate_reversal uuid := gen_random_uuid();
  v_reverse_of_reversal uuid := gen_random_uuid();
  v_missing_idem uuid := gen_random_uuid();
  v_unsupported_type uuid := gen_random_uuid();
  v_missing_reference uuid := gen_random_uuid();
  v_idem7 uuid := gen_random_uuid();
  v_idem8 uuid := gen_random_uuid();
  v_idem5 uuid := gen_random_uuid();
  v_idem6 uuid := gen_random_uuid();
  v_idem1 uuid := gen_random_uuid();
  v_idem2 uuid := gen_random_uuid();
  v_idem3 uuid := gen_random_uuid();
  v_idem4 uuid := gen_random_uuid();
  v_rejected boolean := false;
  v_audits integer;
BEGIN
  INSERT INTO users (id, email, normalized_email, display_name, password_hash, status)
  VALUES (v_user, v_user::text || '@m3f.invalid', v_user::text || '@m3f.invalid',
          'M3F CI Fixture', 'not-a-real-password-hash', 'ACTIVE');

  INSERT INTO expense_categories (id, code, name, is_active)
  VALUES (v_category, 'M3F_' || replace(v_category::text, '-', ''), 'M3F source fixture', TRUE);
  INSERT INTO expenses (
    id, expense_category_id, amount, currency, occurred_at, description, status, created_by_user_id
  ) VALUES (
    v_reference, v_category, 100.00, 'IDR', now(), 'M3F source context fixture', 'RECORDED', v_user
  );

  INSERT INTO idempotency_records (id, scope, idempotency_key, request_hash, response_reference)
  VALUES
    (v_idem1, 'finance.adjustment.create:' || v_user::text, v_idem1::text, repeat('1',64), v_source),
    (v_idem2, 'finance.adjustment.create:' || v_user::text, v_idem2::text, repeat('2',64), v_reversal),
    (v_idem3, 'finance.adjustment.create:' || v_user::text, v_idem3::text, repeat('3',64), v_bad_source),
    (v_idem4, 'finance.adjustment.create:' || v_user::text, v_idem4::text, repeat('4',64), v_bad_reversal),
    (v_idem5, 'finance.adjustment.create:' || v_user::text, v_idem5::text, repeat('5',64), v_duplicate_reversal),
    (v_idem6, 'finance.adjustment.create:' || v_user::text, v_idem6::text, repeat('6',64), v_reverse_of_reversal),
    (v_idem7, 'finance.adjustment.create:' || v_user::text, v_idem7::text, repeat('7',64), v_unsupported_type),
    (v_idem8, 'finance.adjustment.create:' || v_user::text, v_idem8::text, repeat('8',64), v_missing_reference);

  INSERT INTO finance_adjustments
    (id, reference_type, reference_id, amount, currency, reason, created_by_user_id, idempotency_record_id)
  VALUES (v_source, 'EXPENSE', v_reference, 100.00, 'IDR',
          'Original finance adjustment fixture', v_user, v_idem1);

  INSERT INTO finance_adjustments
    (id, reference_type, reference_id, amount, currency, reason, created_by_user_id,
     reversal_of_adjustment_id, idempotency_record_id)
  SELECT v_reversal, reference_type, reference_id, -amount, currency,
         'Full reversal finance adjustment fixture', v_user, id, v_idem2
  FROM finance_adjustments WHERE id = v_source;

  BEGIN
    UPDATE finance_adjustments SET amount = 101.00 WHERE id = v_source;
    v_rejected := false;
  EXCEPTION WHEN OTHERS THEN
    v_rejected := true;
  END;
  IF NOT v_rejected THEN
    RAISE EXCEPTION 'M3F accepted UPDATE to append-only FinanceAdjustment';
  END IF;

  SELECT count(*) INTO v_audits
  FROM audit_events
  WHERE entity_type = 'FINANCE_ADJUSTMENT'
    AND entity_id IN (v_source, v_reversal)
    AND actor_type = 'HUMAN' AND actor_user_id = v_user
    AND request_id = current_setting('app.request_id')
    AND source_ip = '127.0.0.1'::inet
    AND user_agent = 'm3f-postgres-test';
  IF v_audits <> 2 THEN
    RAISE EXCEPTION 'M3F did not append exactly two HUMAN audit events';
  END IF;

  IF (SELECT amount FROM expenses WHERE id = v_reference) <> 100.00 THEN
    RAISE EXCEPTION 'M3F changed the operational source record instead of remaining reporting-only';
  END IF;

  -- A source may be reversed only once, even with a different idempotency key.
  BEGIN
    INSERT INTO finance_adjustments
      (id, reference_type, reference_id, amount, currency, reason, created_by_user_id,
       reversal_of_adjustment_id, idempotency_record_id)
    SELECT v_duplicate_reversal, reference_type, reference_id, -amount, currency,
           'Duplicate full reversal fixture', v_user, id, v_idem5
    FROM finance_adjustments WHERE id = v_source;
    v_rejected := false;
  EXCEPTION WHEN unique_violation THEN
    v_rejected := true;
  END;
  IF NOT v_rejected THEN
    RAISE EXCEPTION 'M3F accepted a second reversal for the same source';
  END IF;

  -- A reversal cannot itself be used as a new reversal source.
  v_rejected := false;
  BEGIN
    INSERT INTO finance_adjustments
      (id, reference_type, reference_id, amount, currency, reason, created_by_user_id,
       reversal_of_adjustment_id, idempotency_record_id)
    SELECT v_reverse_of_reversal, reference_type, reference_id, -amount, currency,
           'Reverse a reversal fixture', v_user, id, v_idem6
    FROM finance_adjustments WHERE id = v_reversal;
  EXCEPTION WHEN OTHERS THEN
    v_rejected := true;
  END;
  IF NOT v_rejected THEN
    RAISE EXCEPTION 'M3F accepted reversal of a reversal';
  END IF;

  v_rejected := false;
  BEGIN
    INSERT INTO finance_adjustments
      (id, reference_type, reference_id, amount, currency, reason, created_by_user_id,
       reversal_of_adjustment_id, idempotency_record_id)
    VALUES (v_missing_idem, 'EXPENSE', v_reference, 25.00, 'IDR',
            'Missing idempotency fixture', v_user, NULL, NULL);
  EXCEPTION WHEN OTHERS THEN
    v_rejected := true;
  END;
  IF NOT v_rejected THEN
    RAISE EXCEPTION 'M3F accepted a new adjustment without idempotency provenance';
  END IF;

  v_rejected := false;
  BEGIN
    INSERT INTO finance_adjustments
      (id, reference_type, reference_id, amount, currency, reason, created_by_user_id, idempotency_record_id)
    VALUES (v_unsupported_type, 'UNSUPPORTED_SOURCE', v_reference, 10.00, 'IDR',
            'Unsupported reference type fixture', v_user, v_idem7);
  EXCEPTION WHEN OTHERS THEN
    v_rejected := true;
  END;
  IF NOT v_rejected THEN
    RAISE EXCEPTION 'M3F accepted an unsupported reference_type';
  END IF;

  v_rejected := false;
  BEGIN
    INSERT INTO finance_adjustments
      (id, reference_type, reference_id, amount, currency, reason, created_by_user_id, idempotency_record_id)
    VALUES (v_missing_reference, 'BOOKING', gen_random_uuid(), 10.00, 'IDR',
            'Missing source reference fixture', v_user, v_idem8);
  EXCEPTION WHEN OTHERS THEN
    v_rejected := true;
  END;
  IF NOT v_rejected THEN
    RAISE EXCEPTION 'M3F accepted a reference_id absent from the allowed source table';
  END IF;

  INSERT INTO finance_adjustments
    (id, reference_type, reference_id, amount, currency, reason, created_by_user_id, idempotency_record_id)
  VALUES (v_bad_source, 'EXPENSE', v_reference, 50.00, 'IDR',
          'Second source finance adjustment fixture', v_user, v_idem3);

  BEGIN
    INSERT INTO finance_adjustments
      (id, reference_type, reference_id, amount, currency, reason, created_by_user_id,
       reversal_of_adjustment_id, idempotency_record_id)
    SELECT v_bad_reversal, reference_type, reference_id, -49.00, currency,
           'Invalid partial reversal fixture', v_user, id, v_idem4
    FROM finance_adjustments WHERE id = v_bad_source;
    v_rejected := false;
  EXCEPTION WHEN OTHERS THEN
    v_rejected := true;
  END;
  IF NOT v_rejected THEN
    RAISE EXCEPTION 'M3F accepted partial rather than full reversal';
  END IF;
END;
$m3f$;
ROLLBACK;
