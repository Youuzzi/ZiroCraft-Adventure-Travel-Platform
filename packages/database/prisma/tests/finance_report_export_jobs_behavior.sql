-- Finance report export job schema and lifecycle behavior.
DO $finance_export_catalog$
BEGIN
  IF to_regclass('public.finance_report_export_jobs') IS NULL
     OR NOT EXISTS (SELECT 1 FROM pg_trigger WHERE tgname = 'finance_report_export_jobs_update_guard' AND NOT tgisinternal) THEN
    RAISE EXCEPTION 'Finance report export job persistence is missing';
  END IF;
END;
$finance_export_catalog$;

DO $finance_export_probe$
DECLARE
  v_user uuid;
  v_idem uuid;
  v_job uuid := gen_random_uuid();
BEGIN
  v_user := gen_random_uuid();
  INSERT INTO users (id, email, normalized_email, display_name, password_hash, status)
  VALUES (v_user, v_user::text || '@ci.invalid', v_user::text || '@ci.invalid', 'CI Finance Export', 'ci-placeholder-not-for-auth', 'ACTIVE');
  INSERT INTO idempotency_records (scope, idempotency_key, request_hash, response_reference)
  VALUES ('ci.finance.export', gen_random_uuid()::text, repeat('a',64), v_job)
  RETURNING id INTO v_idem;
  INSERT INTO finance_report_export_jobs (
    id, report_key, requested_by_user_id, tenant_scope_snapshot, resource_scope_snapshot,
    normalized_filters, currency_scope, date_basis_snapshot, metric_definition_version,
    status, idempotency_record_id
  ) VALUES (
    v_job, 'recorded-expenses', v_user, '{"installation":"ci"}', '{}',
    '{"from":null,"to":null}', '[]', '{"occurred_at":"Expense.occurred_at"}',
    'FINANCE_METRICS_V1', 'QUEUED', v_idem
  );
  BEGIN
    UPDATE finance_report_export_jobs SET report_key = 'booking-value' WHERE id = v_job;
    RAISE EXCEPTION 'Immutable report key unexpectedly changed';
  EXCEPTION WHEN raise_exception THEN
    IF SQLERRM NOT LIKE 'Finance report export request snapshots are immutable%' THEN RAISE; END IF;
  END;
  BEGIN
    UPDATE finance_report_export_jobs SET status = 'SUCCEEDED' WHERE id = v_job;
    RAISE EXCEPTION 'Invalid job transition unexpectedly succeeded';
  EXCEPTION WHEN raise_exception THEN
    IF SQLERRM NOT LIKE 'Invalid Finance report export job transition%' THEN RAISE; END IF;
  END;
  UPDATE finance_report_export_jobs
  SET status = 'RUNNING', lease_owner = 'ci-export-worker', lease_token = gen_random_uuid(),
      lease_until = now() + interval '120 seconds', attempt_count = 1, started_at = now()
  WHERE id = v_job;
  UPDATE finance_report_export_jobs
  SET status = 'FAILED', lease_owner = NULL, lease_token = NULL, lease_until = NULL,
      failure_code = 'CI_PROBE', completed_at = now()
  WHERE id = v_job;
  DELETE FROM finance_report_export_jobs WHERE id = v_job;
  DELETE FROM idempotency_records WHERE id = v_idem;
  DELETE FROM users WHERE id = v_user;
END;
$finance_export_probe$;
