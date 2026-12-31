-- M3E: void is one-way, requires idempotency/provenance, and audits atomically.
BEGIN;

DO $m3e$
DECLARE
  v_user uuid := gen_random_uuid();
  v_category uuid := gen_random_uuid();
  v_expense uuid := gen_random_uuid();
  v_failure_expense uuid := gen_random_uuid();
  v_idem uuid := gen_random_uuid();
  v_failure_idem uuid := gen_random_uuid();
  v_audit_count integer;
  v_rejected boolean := false;
BEGIN
  INSERT INTO users (id, email, normalized_email, display_name, password_hash, status)
  VALUES (v_user, v_user::text || '@m3e.invalid', v_user::text || '@m3e.invalid',
          'M3E CI Fixture', 'not-a-real-password-hash', 'ACTIVE');

  INSERT INTO expense_categories (id, code, name)
  VALUES (v_category, 'M3E_' || replace(v_category::text, '-', ''), 'M3E CI Fixture');

  INSERT INTO expenses
    (id, expense_category_id, amount, currency, occurred_at, description, status, created_by_user_id)
  VALUES
    (v_expense, v_category, 125000.00, 'IDR', now(), 'M3E void lifecycle fixture', 'RECORDED', v_user),
    (v_failure_expense, v_category, 50000.00, 'IDR', now(), 'M3E atomic audit failure fixture', 'RECORDED', v_user);

  INSERT INTO idempotency_records (id, scope, idempotency_key, request_hash, response_reference)
  VALUES
    (v_idem, 'finance.expense.void:' || v_user::text, v_idem::text, repeat('a',64), v_expense),
    (v_failure_idem, 'finance.expense.void:' || v_user::text, v_failure_idem::text, repeat('b',64), v_failure_expense);

  PERFORM set_config('app.request_id', gen_random_uuid()::text, true);
  PERFORM set_config('app.source_ip', '127.0.0.1', true);
  PERFORM set_config('app.user_agent', 'm3e-postgres-test', true);

  UPDATE expenses
     SET status = 'VOIDED',
         void_reason = 'Duplicate expense entry recorded in error',
         voided_at = now(),
         voided_by_user_id = v_user,
         void_provenance_status = 'COMPLETE'
   WHERE id = v_expense;

  SELECT count(*) INTO v_audit_count
  FROM audit_events
  WHERE entity_type = 'EXPENSE' AND entity_id = v_expense AND action = 'EXPENSE_VOIDED'
    AND actor_type = 'HUMAN' AND actor_user_id = v_user
    AND request_id = current_setting('app.request_id')
    AND after_data->>'currency' = 'IDR'
    AND (after_data->>'amount')::numeric = 125000.00
    AND metadata->>'idempotencyRecordId' = v_idem::text;
  IF v_audit_count <> 1 THEN
    RAISE EXCEPTION 'M3E void audit did not preserve actor, request, amount, currency, and idempotency provenance';
  END IF;

  BEGIN
    UPDATE expenses SET status = 'RECORDED' WHERE id = v_expense;
  EXCEPTION WHEN OTHERS THEN v_rejected := true;
  END;
  IF NOT v_rejected THEN RAISE EXCEPTION 'M3E accepted VOIDED -> RECORDED transition'; END IF;

  v_rejected := false;
  BEGIN
    UPDATE expenses SET void_reason = 'Changed after void' WHERE id = v_expense;
  EXCEPTION WHEN OTHERS THEN v_rejected := true;
  END;
  IF NOT v_rejected THEN RAISE EXCEPTION 'M3E allowed mutation of terminal void provenance'; END IF;

  v_rejected := false;
  BEGIN
    DELETE FROM expenses WHERE id = v_expense;
  EXCEPTION WHEN OTHERS THEN v_rejected := true;
  END;
  IF NOT v_rejected THEN RAISE EXCEPTION 'M3E allowed deletion of an Expense'; END IF;

  v_rejected := false;
  BEGIN
    UPDATE expenses
       SET status = 'VOIDED', void_reason = 'short', voided_at = now(),
           voided_by_user_id = v_user, void_provenance_status = 'COMPLETE'
     WHERE id = v_failure_expense;
  EXCEPTION WHEN OTHERS THEN v_rejected := true;
  END;
  IF NOT v_rejected THEN RAISE EXCEPTION 'M3E accepted a void without a valid idempotency-bound reason'; END IF;

  IF (SELECT status FROM expenses WHERE id = v_failure_expense) <> 'RECORDED' THEN
    RAISE EXCEPTION 'M3E failed validation left a partial Expense mutation';
  END IF;
END;
$m3e$;

CREATE FUNCTION m3e_reject_audit_insert() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
  IF NEW.action = 'EXPENSE_VOIDED' THEN
    RAISE EXCEPTION 'simulated AuditEvent persistence failure';
  END IF;
  RETURN NEW;
END;
$$;
CREATE TRIGGER m3e_reject_audit_insert
  BEFORE INSERT ON audit_events
  FOR EACH ROW EXECUTE FUNCTION m3e_reject_audit_insert();

DO $m3e_atomic$
DECLARE
  v_user uuid := (SELECT id FROM users WHERE email LIKE '%@m3e.invalid' LIMIT 1);
  v_expense uuid := (SELECT id FROM expenses WHERE description = 'M3E atomic audit failure fixture');
  v_rejected boolean := false;
BEGIN
  PERFORM set_config('app.request_id', gen_random_uuid()::text, true);
  PERFORM set_config('app.source_ip', '127.0.0.1', true);
  PERFORM set_config('app.user_agent', 'm3e-atomic-failure-test', true);

  BEGIN
    UPDATE expenses
       SET status = 'VOIDED', void_reason = 'Audit failure rollback fixture',
           voided_at = now(), voided_by_user_id = v_user,
           void_provenance_status = 'COMPLETE'
     WHERE id = v_expense;
  EXCEPTION WHEN OTHERS THEN v_rejected := true;
  END;
  IF NOT v_rejected THEN RAISE EXCEPTION 'M3E did not fail closed when AuditEvent insert failed'; END IF;
  IF (SELECT status FROM expenses WHERE id = v_expense) <> 'RECORDED' THEN
    RAISE EXCEPTION 'M3E committed void state despite AuditEvent failure';
  END IF;
END;
$m3e_atomic$;

DROP TRIGGER m3e_reject_audit_insert ON audit_events;
DROP FUNCTION m3e_reject_audit_insert();
ROLLBACK;
