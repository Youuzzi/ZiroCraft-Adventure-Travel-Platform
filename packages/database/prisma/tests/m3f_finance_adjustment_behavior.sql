-- M3F: new FinanceAdjustment writes are idempotent, append-only, and fully reversible.
BEGIN;
DO $m3f$
DECLARE
  v_user uuid := gen_random_uuid();
  v_source uuid := gen_random_uuid();
  v_reversal uuid := gen_random_uuid();
  v_bad_source uuid := gen_random_uuid();
  v_bad_reversal uuid := gen_random_uuid();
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

  INSERT INTO idempotency_records (id, scope, idempotency_key, request_hash, response_reference)
  VALUES
    (v_idem1, 'm3f:test', v_idem1::text, repeat('1',64), v_source),
    (v_idem2, 'm3f:test', v_idem2::text, repeat('2',64), v_reversal),
    (v_idem3, 'm3f:test', v_idem3::text, repeat('3',64), v_bad_source),
    (v_idem4, 'm3f:test', v_idem4::text, repeat('4',64), v_bad_reversal);

  INSERT INTO finance_adjustments
    (id, reference_type, reference_id, amount, currency, reason, created_by_user_id, idempotency_record_id)
  VALUES (v_source, 'BOOKING', gen_random_uuid(), 100.00, 'IDR',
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
    AND actor_type = 'HUMAN' AND actor_user_id = v_user;
  IF v_audits <> 2 THEN
    RAISE EXCEPTION 'M3F did not append exactly two HUMAN audit events';
  END IF;

  INSERT INTO finance_adjustments
    (id, reference_type, reference_id, amount, currency, reason, created_by_user_id, idempotency_record_id)
  VALUES (v_bad_source, 'BOOKING', gen_random_uuid(), 50.00, 'IDR',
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
