-- M3B: immutable trusted receipt facts and valid payout-attempt transitions.
-- All fixtures are isolated and rolled back; no production data is touched.
BEGIN;
DO $m3b$
DECLARE
  v_user uuid := gen_random_uuid();
  v_exception uuid := gen_random_uuid();
  v_attempt uuid := gen_random_uuid();
  v_rejected boolean := false;
BEGIN
  INSERT INTO users (id, email, normalized_email, display_name, password_hash, status)
  VALUES (v_user, v_user::text || '@m3b.invalid', v_user::text || '@m3b.invalid',
          'M3B CI Fixture', 'not-a-real-password-hash', 'ACTIVE');

  INSERT INTO payment_exceptions
    (id, provider_code, provider_event_reference, payment_stage, expected_amount,
     received_amount, currency, provider_occurred_at, exception_code, source_payload_hash)
  VALUES (v_exception, 'M3B_TEST', v_exception::text, 'DP', 100.00, 100.00,
          'IDR', now(), 'CI_FIXTURE', repeat('a', 64));

  BEGIN
    UPDATE payment_exceptions SET received_amount = 101.00 WHERE id = v_exception;
    v_rejected := false;
  EXCEPTION WHEN OTHERS THEN
    v_rejected := true;
  END;
  IF NOT v_rejected THEN
    RAISE EXCEPTION 'M3B accepted mutation of immutable receipt amount';
  END IF;

  INSERT INTO payment_exception_return_payout_attempts
    (id, payment_exception_id, attempt_number, intended_amount, currency, status, initiated_by_user_id)
  VALUES (v_attempt, v_exception, 1, 40.00, 'IDR', 'PENDING', v_user);

  UPDATE payment_exception_return_payout_attempts
     SET status = 'UNKNOWN'
   WHERE id = v_attempt;

  BEGIN
    UPDATE payment_exception_return_payout_attempts
       SET status = 'PENDING'
     WHERE id = v_attempt;
    v_rejected := false;
  EXCEPTION WHEN OTHERS THEN
    v_rejected := true;
  END;
  IF NOT v_rejected THEN
    RAISE EXCEPTION 'M3B accepted invalid UNKNOWN -> PENDING transition';
  END IF;

  BEGIN
    UPDATE payment_exception_return_payout_attempts
       SET intended_amount = 41.00
     WHERE id = v_attempt;
    v_rejected := false;
  EXCEPTION WHEN OTHERS THEN
    v_rejected := true;
  END;
  IF NOT v_rejected THEN
    RAISE EXCEPTION 'M3B accepted mutation of payout-attempt identity';
  END IF;
END;
$m3b$;
ROLLBACK;
