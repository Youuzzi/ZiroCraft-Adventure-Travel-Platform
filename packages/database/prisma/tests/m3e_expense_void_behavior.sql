-- M3E: Expense void is one-way, provenance-backed, and audited atomically.
BEGIN;
DO $m3e$
DECLARE
  v_user uuid := gen_random_uuid();
  v_category uuid := gen_random_uuid();
  v_expense uuid := gen_random_uuid();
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
  VALUES (v_expense, v_category, 125000.00, 'IDR', now(), 'M3E void lifecycle fixture', 'RECORDED', v_user);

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
    AND actor_type = 'HUMAN' AND actor_user_id = v_user;
  IF v_audit_count <> 1 THEN
    RAISE EXCEPTION 'M3E void transition did not append exactly one HUMAN audit event';
  END IF;

  BEGIN
    UPDATE expenses SET status = 'RECORDED' WHERE id = v_expense;
    v_rejected := false;
  EXCEPTION WHEN OTHERS THEN
    v_rejected := true;
  END;
  IF NOT v_rejected THEN
    RAISE EXCEPTION 'M3E accepted VOIDED -> RECORDED transition';
  END IF;
END;
$m3e$;
ROLLBACK;
