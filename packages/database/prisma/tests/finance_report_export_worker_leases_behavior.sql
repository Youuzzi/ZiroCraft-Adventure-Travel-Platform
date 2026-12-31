DO $finance_export_worker_catalog$
DECLARE v_count integer; v_currency_constraints integer;
BEGIN
 SELECT count(*) INTO v_count FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace
 WHERE n.nspname='public' AND p.proname IN ('claim_finance_report_export_job','renew_finance_report_export_job_lease','complete_finance_report_export_job','fail_finance_report_export_job','list_expired_finance_report_export_jobs','expire_finance_report_export_job','invalidate_finance_report_export_jobs_after_restore')
 AND p.prosecdef AND EXISTS (SELECT 1 FROM unnest(COALESCE(p.proconfig,ARRAY[]::text[])) cfg WHERE cfg='search_path=pg_catalog, public');
 IF v_count<>7 THEN RAISE EXCEPTION 'Finance export worker SECURITY DEFINER functions are missing or unsafe'; END IF;
 SELECT count(*) INTO v_currency_constraints FROM pg_constraint
 WHERE connamespace='public'::regnamespace AND convalidated
   AND conname IN (
     'price_packages_currency_idr_ck','price_package_tiers_currency_idr_ck',
     'package_meeting_point_prices_currency_idr_ck','add_ons_currency_idr_ck',
     'departure_meeting_points_currency_idr_ck','private_trip_offers_currency_idr_ck',
     'bookings_currency_idr_ck','booking_add_ons_currency_idr_ck',
     'booking_price_snapshots_currency_idr_ck','payment_obligations_currency_idr_ck',
     'payment_attempts_currency_idr_ck','payment_transactions_currency_idr_ck',
     'refunds_currency_idr_ck','payment_transaction_participant_allocations_currency_idr_ck',
     'payment_allocation_adjustments_currency_idr_ck','refund_policy_calculation_snapshots_currency_idr_ck',
     'refund_payment_transaction_sources_currency_idr_ck','refund_payouts_currency_idr_ck',
     'refund_payout_attempts_currency_idr_ck','refund_payout_exceptions_currency_idr_ck',
     'expenses_currency_idr_ck','finance_adjustments_currency_idr_ck',
     'reconciliation_records_currency_idr_ck','payment_exceptions_currency_idr_ck',
     'payment_exception_applications_currency_idr_ck',
     'payment_exception_return_payout_attempts_currency_idr_ck'
   );
 IF v_currency_constraints<>26 THEN
   RAISE EXCEPTION 'Expected 26 validated IDR-only currency constraints, found %',v_currency_constraints;
 END IF;
 IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname='nun_finance_export_worker'
   AND rolcanlogin AND NOT rolsuper AND NOT rolcreatedb AND NOT rolcreaterole AND NOT rolreplication AND NOT rolinherit) THEN
   RAISE EXCEPTION 'Finance export worker login role is missing or has unsafe attributes';
 END IF;
 IF has_table_privilege('nun_finance_export_worker','finance_report_export_jobs','SELECT')
    OR has_table_privilege('nun_finance_export_worker','finance_report_export_jobs','INSERT')
    OR has_table_privilege('nun_finance_export_worker','finance_report_export_jobs','UPDATE')
    OR has_table_privilege('nun_finance_export_worker','finance_report_export_jobs','DELETE') THEN
   RAISE EXCEPTION 'Finance export worker must not have direct table privileges';
 END IF;
 IF has_table_privilege('nun_finance_export_worker','audit_events','INSERT')
    OR has_table_privilege('nun_finance_export_worker','audit_events','UPDATE')
    OR has_table_privilege('nun_finance_export_worker','audit_events','DELETE') THEN
   RAISE EXCEPTION 'Finance export worker must use the audited lease functions, not direct AuditEvent table privileges';
 END IF;
 IF NOT has_function_privilege('nun_finance_export_worker','claim_finance_report_export_job(varchar,integer)','EXECUTE')
    OR NOT has_function_privilege('nun_finance_export_worker','renew_finance_report_export_job_lease(uuid,varchar,uuid,integer)','EXECUTE')
    OR NOT has_function_privilege('nun_finance_export_worker','complete_finance_report_export_job(uuid,varchar,uuid,timestamptz,bigint,varchar,varchar,jsonb)','EXECUTE')
    OR NOT has_function_privilege('nun_finance_export_worker','fail_finance_report_export_job(uuid,varchar,uuid,varchar,integer)','EXECUTE')
    OR NOT has_function_privilege('nun_finance_export_worker','list_expired_finance_report_export_jobs(integer)','EXECUTE')
    OR NOT has_function_privilege('nun_finance_export_worker','expire_finance_report_export_job(uuid,varchar,varchar,varchar)','EXECUTE')
    OR NOT has_function_privilege('nun_finance_export_worker','invalidate_finance_report_export_jobs_after_restore(varchar)','EXECUTE') THEN
   RAISE EXCEPTION 'Finance export worker function grants are incomplete';
 END IF;
END; $finance_export_worker_catalog$;

DO $finance_export_worker_probe$
DECLARE v_user uuid; v_idem uuid; v_job uuid:=gen_random_uuid(); v_claim finance_report_export_jobs%ROWTYPE;
BEGIN
 v_user:=gen_random_uuid();
 INSERT INTO users(id,email,normalized_email,display_name,password_hash,status)
 VALUES(v_user,v_user::text||'@ci.invalid',v_user::text||'@ci.invalid','CI Finance Export Worker','ci-placeholder-not-for-auth','ACTIVE');
 INSERT INTO idempotency_records(scope,idempotency_key,request_hash,response_reference)
 VALUES('ci.finance.export.worker',gen_random_uuid()::text,repeat('b',64),v_job) RETURNING id INTO v_idem;
 INSERT INTO finance_report_export_jobs(id,report_key,requested_by_user_id,tenant_scope_snapshot,resource_scope_snapshot,normalized_filters,currency_scope,date_basis_snapshot,metric_definition_version,status,idempotency_record_id)
 VALUES(v_job,'recorded-expenses',v_user,'{"installation":"ci"}','{}','{"from":null,"to":null}','[]','{"occurred_at":"Expense.occurred_at"}','FINANCE_METRICS_V1','QUEUED',v_idem);
 BEGIN
   UPDATE finance_report_export_jobs SET currency_scope='["USD"]'::jsonb WHERE id=v_job;
   RAISE EXCEPTION 'Queued currency scope mutation unexpectedly succeeded';
 EXCEPTION WHEN OTHERS THEN
   IF SQLERRM='Queued currency scope mutation unexpectedly succeeded' THEN RAISE; END IF;
 END;
 SELECT * INTO v_claim FROM claim_finance_report_export_job('ci-worker-a',120);
 IF v_claim.id<>v_job OR v_claim.status<>'RUNNING' OR v_claim.lease_token IS NULL THEN RAISE EXCEPTION 'Atomic Finance export job claim failed'; END IF;
 IF renew_finance_report_export_job_lease(v_job,'ci-worker-a',gen_random_uuid(),120) THEN RAISE EXCEPTION 'Stale Finance export lease unexpectedly renewed'; END IF;
 IF NOT renew_finance_report_export_job_lease(v_job,'ci-worker-a',v_claim.lease_token,120) THEN RAISE EXCEPTION 'Current Finance export lease could not be renewed'; END IF;
 IF NOT fail_finance_report_export_job(v_job,'ci-worker-a',v_claim.lease_token,'CI_RETRY',1) THEN RAISE EXCEPTION 'Current Finance export lease could not be released'; END IF;
 UPDATE finance_report_export_jobs SET next_attempt_at=clock_timestamp()-interval '1 second' WHERE id=v_job;
 SELECT * INTO v_claim FROM claim_finance_report_export_job('ci-worker-b',120);
 IF v_claim.id<>v_job OR v_claim.lease_token IS NULL THEN RAISE EXCEPTION 'Finance export retry could not be reclaimed'; END IF;
 IF renew_finance_report_export_job_lease(v_job,'ci-worker-a',v_claim.lease_token,120) THEN RAISE EXCEPTION 'Previous Finance export worker unexpectedly renewed new lease'; END IF;
 BEGIN
   PERFORM complete_finance_report_export_job(v_job,'ci-worker-b',v_claim.lease_token,clock_timestamp(),1,'private/finance-report-exports/ci-artifact',repeat('a',64),'["USD"]'::jsonb);
   RAISE EXCEPTION 'Non-IDR Finance export completion unexpectedly succeeded';
 EXCEPTION WHEN check_violation THEN
   NULL;
 END;
 IF NOT complete_finance_report_export_job(v_job,'ci-worker-b',v_claim.lease_token,clock_timestamp(),1,'private/finance-report-exports/ci-artifact',repeat('a',64),'["IDR"]'::jsonb) THEN
   RAISE EXCEPTION 'Current Finance export lease could not complete';
 END IF;
 SELECT * INTO v_claim FROM finance_report_export_jobs WHERE id=v_job;
 IF v_claim.status<>'SUCCEEDED' OR v_claim.lease_token IS NOT NULL
    OR v_claim.expires_at IS DISTINCT FROM v_claim.completed_at+interval '24 hours'
    OR v_claim.storage_key<>'private/finance-report-exports/ci-artifact'
    OR v_claim.currency_scope IS DISTINCT FROM '["IDR"]'::jsonb THEN
   RAISE EXCEPTION 'Finance export completion lifecycle snapshot is inconsistent';
 END IF;
 IF NOT EXISTS (
   SELECT 1 FROM audit_events WHERE entity_type='FINANCE_REPORT_EXPORT_JOB' AND entity_id=v_job
     AND action='FINANCE_REPORT_EXPORT_SUCCEEDED' AND actor_type='SYSTEM_WORKER'
     AND actor_reference='ci-worker-b' AND outcome='SUCCESS'
     AND metadata->>'reportKey'='recorded-expenses' AND metadata->>'rowCount'='1'
 ) THEN RAISE EXCEPTION 'Finance export success AuditEvent was not recorded atomically'; END IF;
 DELETE FROM finance_report_export_jobs WHERE id=v_job;
 DELETE FROM idempotency_records WHERE id=v_idem;
 DELETE FROM users WHERE id=v_user;
END; $finance_export_worker_probe$;


DO $finance_export_expiry_probe$
DECLARE
  v_user uuid:=gen_random_uuid();
  v_idem uuid;
  v_job_id uuid:=gen_random_uuid();
  v_completed timestamptz:=clock_timestamp()-interval '25 hours';
  v_expired record;
BEGIN
  INSERT INTO users(id,email,normalized_email,display_name,password_hash,status)
  VALUES(v_user,v_user::text||'@expiry-ci.invalid',v_user::text||'@expiry-ci.invalid',
    'CI Finance Export Expiry','ci-placeholder-not-for-auth','ACTIVE');
  INSERT INTO idempotency_records(scope,idempotency_key,request_hash,response_reference)
  VALUES('ci.finance.export.expiry',gen_random_uuid()::text,repeat('c',64),v_job_id)
  RETURNING id INTO v_idem;
  INSERT INTO finance_report_export_jobs(
    id,report_key,requested_by_user_id,tenant_scope_snapshot,resource_scope_snapshot,
    normalized_filters,currency_scope,date_basis_snapshot,metric_definition_version,
    output_format,status,attempt_count,data_as_of,row_count,storage_key,checksum,
    idempotency_record_id,started_at,completed_at,expires_at
  ) VALUES (
    v_job_id,'recorded-expenses',v_user,'{"installation":"ci"}','{}','{}','["IDR"]',
    '{"occurred_at":"Expense.occurred_at"}','FINANCE_METRICS_V1','CSV','SUCCEEDED',1,
    v_completed,1,'private/finance-report-exports/expiry-ci-artifact',repeat('c',64),
    v_idem,v_completed,v_completed,v_completed+interval '24 hours'
  );
  SELECT * INTO v_expired FROM list_expired_finance_report_export_jobs(50) WHERE job_id=v_job_id;
  IF v_expired.job_id IS DISTINCT FROM v_job_id THEN
    RAISE EXCEPTION 'Expired Finance export artifact was not listed';
  END IF;
  IF NOT expire_finance_report_export_job(v_job_id,'ci-expiry-worker',v_expired.storage_key,v_expired.checksum) THEN
    RAISE EXCEPTION 'Expired Finance export artifact could not be finalized';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM finance_report_export_jobs
    WHERE id=v_job_id AND status='EXPIRED' AND storage_key IS NULL AND checksum IS NULL AND currency_scope='[]'::jsonb) THEN
    RAISE EXCEPTION 'Finance export expiry lifecycle snapshot is inconsistent';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM audit_events WHERE entity_id=v_job_id
    AND action='FINANCE_REPORT_EXPORT_EXPIRED' AND actor_reference='ci-expiry-worker' AND outcome='SUCCESS') THEN
    RAISE EXCEPTION 'Finance export expiry AuditEvent was not recorded';
  END IF;
  DELETE FROM finance_report_export_jobs WHERE id=v_job_id;
  DELETE FROM idempotency_records WHERE id=v_idem;
  DELETE FROM users WHERE id=v_user;
END; $finance_export_expiry_probe$;


DO $finance_export_restore_invalidation_probe$
DECLARE
  v_user uuid:=gen_random_uuid();
  v_succeeded_job uuid:=gen_random_uuid();
  v_queued_job uuid:=gen_random_uuid();
  v_succeeded_idem uuid;
  v_queued_idem uuid;
  v_completed timestamptz:=clock_timestamp()-interval '1 hour';
  v_count integer;
BEGIN
  INSERT INTO users(id,email,normalized_email,display_name,password_hash,status)
  VALUES(v_user,v_user::text||'@restore-ci.invalid',v_user::text||'@restore-ci.invalid',
    'CI Finance Export Restore','ci-placeholder-not-for-auth','ACTIVE');
  INSERT INTO idempotency_records(scope,idempotency_key,request_hash,response_reference)
  VALUES('ci.finance.export.restore',gen_random_uuid()::text,repeat('d',64),v_succeeded_job)
  RETURNING id INTO v_succeeded_idem;
  INSERT INTO idempotency_records(scope,idempotency_key,request_hash,response_reference)
  VALUES('ci.finance.export.restore',gen_random_uuid()::text,repeat('e',64),v_queued_job)
  RETURNING id INTO v_queued_idem;
  INSERT INTO finance_report_export_jobs(
    id,report_key,requested_by_user_id,tenant_scope_snapshot,resource_scope_snapshot,
    normalized_filters,currency_scope,date_basis_snapshot,metric_definition_version,
    output_format,status,attempt_count,data_as_of,row_count,storage_key,checksum,
    idempotency_record_id,started_at,completed_at,expires_at
  ) VALUES (
    v_succeeded_job,'recorded-expenses',v_user,'{"installation":"ci"}','{}','{}','["IDR"]',
    '{"occurred_at":"Expense.occurred_at"}','FINANCE_METRICS_V1','CSV','SUCCEEDED',1,
    v_completed,1,'private/finance-report-exports/restore-ci-artifact',repeat('d',64),
    v_succeeded_idem,v_completed,v_completed,v_completed+interval '24 hours'
  );
  INSERT INTO finance_report_export_jobs(
    id,report_key,requested_by_user_id,tenant_scope_snapshot,resource_scope_snapshot,
    normalized_filters,currency_scope,date_basis_snapshot,metric_definition_version,
    output_format,status,idempotency_record_id
  ) VALUES (
    v_queued_job,'recorded-expenses',v_user,'{"installation":"ci"}','{}','{}','[]',
    '{"occurred_at":"Expense.occurred_at"}','FINANCE_METRICS_V1','CSV','QUEUED',v_queued_idem
  );
  SELECT invalidate_finance_report_export_jobs_after_restore('ci-restore-worker') INTO v_count;
  IF v_count<>2 THEN RAISE EXCEPTION 'Expected two Finance export jobs invalidated after restore, found %',v_count; END IF;
  IF NOT EXISTS (SELECT 1 FROM finance_report_export_jobs
    WHERE id=v_succeeded_job AND status='EXPIRED' AND storage_key IS NULL AND checksum IS NULL AND currency_scope='[]'::jsonb) THEN
    RAISE EXCEPTION 'Previously completed Finance export was not invalidated after restore';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM finance_report_export_jobs
    WHERE id=v_queued_job AND status='FAILED' AND failure_code='INVALIDATED_BY_RESTORE'
      AND started_at IS NOT NULL AND completed_at IS NOT NULL AND expires_at IS NULL) THEN
    RAISE EXCEPTION 'Queued Finance export was not failed after restore';
  END IF;
  IF (SELECT count(*) FROM audit_events WHERE entity_type='FINANCE_REPORT_EXPORT_JOB'
    AND action='FINANCE_REPORT_EXPORT_INVALIDATED_BY_RESTORE'
    AND actor_reference='ci-restore-worker' AND entity_id IN (v_succeeded_job,v_queued_job))<>2 THEN
    RAISE EXCEPTION 'Restore invalidation AuditEvents were not recorded';
  END IF;
  DELETE FROM finance_report_export_jobs WHERE id IN (v_succeeded_job,v_queued_job);
  DELETE FROM idempotency_records WHERE id IN (v_succeeded_idem,v_queued_idem);
  DELETE FROM users WHERE id=v_user;
END; $finance_export_restore_invalidation_probe$;


DO $finance_export_reader_catalog$
DECLARE
  v_role oid;
  v_column record;
BEGIN
  SELECT oid INTO v_role FROM pg_roles
  WHERE rolname='nun_finance_export_reader' AND rolcanlogin AND NOT rolsuper
    AND NOT rolcreatedb AND NOT rolcreaterole AND NOT rolreplication
    AND NOT rolinherit AND NOT rolbypassrls;
  IF v_role IS NULL THEN
    RAISE EXCEPTION 'Finance export reader role is missing or has unsafe attributes';
  END IF;
  IF EXISTS (SELECT 1 FROM pg_auth_members membership WHERE membership.member=v_role) THEN
    RAISE EXCEPTION 'Finance export reader must not be a member of another role';
  END IF;
  IF has_table_privilege('nun_finance_export_reader','bookings','INSERT')
    OR has_table_privilege('nun_finance_export_reader','bookings','UPDATE')
    OR has_table_privilege('nun_finance_export_reader','bookings','DELETE')
    OR has_table_privilege('nun_finance_export_reader','bookings','TRUNCATE')
    OR has_table_privilege('nun_finance_export_reader','payment_transactions','INSERT')
    OR has_table_privilege('nun_finance_export_reader','payment_transactions','UPDATE')
    OR has_table_privilege('nun_finance_export_reader','payment_transactions','DELETE')
    OR has_table_privilege('nun_finance_export_reader','expenses','INSERT')
    OR has_table_privilege('nun_finance_export_reader','expenses','UPDATE')
    OR has_table_privilege('nun_finance_export_reader','expenses','DELETE') THEN
    RAISE EXCEPTION 'Finance export reader unexpectedly has write privileges';
  END IF;
  IF NOT has_column_privilege('nun_finance_export_reader','bookings','created_at','SELECT')
    OR NOT has_column_privilege('nun_finance_export_reader','booking_price_snapshots','grand_total','SELECT')
    OR NOT has_column_privilege('nun_finance_export_reader','payment_transactions','received_at','SELECT')
    OR NOT has_column_privilege('nun_finance_export_reader','payment_exceptions','received_amount','SELECT')
    OR NOT has_column_privilege('nun_finance_export_reader','refund_payouts','paid_at','SELECT')
    OR NOT has_column_privilege('nun_finance_export_reader','expenses','occurred_at','SELECT')
    OR NOT has_column_privilege('nun_finance_export_reader','payment_obligations','amount_due','SELECT')
    OR NOT has_column_privilege('nun_finance_export_reader','payment_transaction_participant_allocations','allocated_amount','SELECT')
    OR NOT has_column_privilege('nun_finance_export_reader','payment_allocation_adjustments','amount_delta','SELECT') THEN
    RAISE EXCEPTION 'Finance export reader is missing an allowlisted report column';
  END IF;
  FOR v_column IN
    SELECT table_name,column_name FROM information_schema.columns
    WHERE table_schema='public'
      AND column_name ~* '(email|phone|whatsapp|name|nik|address|token|secret|payload|password|ciphertext|recipient)'
  LOOP
    IF has_column_privilege('nun_finance_export_reader',
      format('%I.%I','public',v_column.table_name),v_column.column_name,'SELECT') THEN
      RAISE EXCEPTION 'Finance export reader can access a sensitive column: %.%',
        v_column.table_name,v_column.column_name;
    END IF;
  END LOOP;
END; $finance_export_reader_catalog$;


-- Execute representative report source projections under the actual reader identity.
-- LIMIT 0 validates the complete column/join boundary without depending on fixture data.
DO $finance_export_reader_query_probe$
BEGIN
  IF has_table_privilege('nun_finance_export_reader','bookings','SELECT')
    OR has_table_privilege('nun_finance_export_reader','booking_price_snapshots','SELECT')
    OR has_table_privilege('nun_finance_export_reader','payment_transactions','SELECT')
    OR has_table_privilege('nun_finance_export_reader','payment_exception_resolutions','SELECT')
    OR has_table_privilege('nun_finance_export_reader','reconciliation_records','SELECT')
    OR has_table_privilege('nun_finance_export_reader','payment_obligations','SELECT') THEN
    RAISE EXCEPTION 'Finance export reader unexpectedly has table-wide SELECT';
  END IF;
END; $finance_export_reader_query_probe$;

SET ROLE nun_finance_export_reader;
SELECT booking.id, booking.status, booking.created_at, snapshot.currency, snapshot.grand_total
FROM bookings booking INNER JOIN booking_price_snapshots snapshot ON snapshot.booking_id=booking.id LIMIT 0;
SELECT currency, amount, received_at FROM payment_transactions LIMIT 0;
SELECT payout.currency, payout.amount, payout.paid_at, refund.id
FROM refund_payouts payout INNER JOIN refunds refund ON refund.id=payout.refund_id LIMIT 0;
SELECT currency, amount, transferred_at FROM refund_payout_exceptions WHERE status='VERIFIED' LIMIT 0;
SELECT exception.currency, resolution.resolved_amount, resolution.resolved_at,
       resolution.resolution_code, resolution.proof_media_asset_id, resolution.payout_reference,
       attempt.id, attempt.status
FROM payment_exception_resolutions resolution
INNER JOIN payment_exceptions exception ON exception.id=resolution.payment_exception_id
INNER JOIN payment_exception_return_payout_attempts attempt
  ON attempt.id=resolution.payout_attempt_id AND attempt.status='SUCCEEDED'
WHERE resolution.resolution_code='RETURN_FUNDS' LIMIT 0;
SELECT currency, amount, occurred_at FROM expenses WHERE status='RECORDED' LIMIT 0;
SELECT currency, amount, created_at FROM finance_adjustments LIMIT 0;
SELECT currency, received_amount, received_at, status FROM payment_exceptions LIMIT 0;
SELECT rr.id, rr.source_type, rr.currency, rr.reconciled_at, rr.payment_transaction_id,
       rr.refund_payout_id, rr.refund_payout_exception_id, rr.payment_exception_resolution_id,
       rr.reconciled_amount, reversal.id, reversal.reconciliation_record_id,
       pt.amount, payout.amount, payout_exception.amount, resolution.resolved_amount,
       return_attempt.id, return_attempt.status
FROM reconciliation_records rr
LEFT JOIN reconciliation_reversals reversal ON reversal.reconciliation_record_id=rr.id
LEFT JOIN payment_transactions pt ON rr.source_type='PAYMENT_TRANSACTION' AND pt.id=rr.payment_transaction_id
LEFT JOIN refund_payouts payout ON rr.source_type='REFUND_PAYOUT' AND payout.id=rr.refund_payout_id
LEFT JOIN refund_payout_exceptions payout_exception
  ON rr.source_type='REFUND_PAYOUT_EXCEPTION' AND payout_exception.id=rr.refund_payout_exception_id
LEFT JOIN payment_exception_resolutions resolution
  ON rr.source_type='PAYMENT_EXCEPTION_RETURN' AND resolution.id=rr.payment_exception_resolution_id
LEFT JOIN payment_exception_return_payout_attempts return_attempt
  ON return_attempt.id=resolution.payout_attempt_id LIMIT 0;
SELECT obligation.booking_id, obligation.currency, obligation.amount_due, obligation.status,
       obligation.balance_due_at, obligation.deposit_due_at, obligation.created_at,
       booking.id, booking.status, snapshot.currency, snapshot.grand_total,
       participant.id, participant.booking_id, participant.status,
       assignment.booking_participant_id, assignment.booking_id, assignment.status, assignment.balance_due_at,
       line.id, line.booking_id, line.participant_id, line.allocation_scope, line.line_total,
       allocation.id, allocation.booking_id, allocation.booking_participant_id, allocation.allocated_amount,
       adjustment.allocation_id, adjustment.booking_id, adjustment.amount_delta
FROM payment_obligations obligation
INNER JOIN bookings booking ON booking.id=obligation.booking_id
INNER JOIN booking_price_snapshots snapshot ON snapshot.booking_id=booking.id
LEFT JOIN booking_participants participant ON participant.booking_id=booking.id
LEFT JOIN booking_participant_departure_assignments assignment
  ON assignment.booking_participant_id=participant.id AND assignment.booking_id=participant.booking_id
LEFT JOIN booking_price_snapshot_lines line ON line.booking_id=booking.id
LEFT JOIN payment_transaction_participant_allocations allocation ON allocation.booking_id=booking.id
LEFT JOIN payment_allocation_adjustments adjustment
  ON adjustment.allocation_id=allocation.id AND adjustment.booking_id=booking.id LIMIT 0;
RESET ROLE;

-- Reader may not project direct identity/contact/secrets even if future schema adds columns.
DO $finance_export_reader_sensitive_probe$
DECLARE v_column record;
BEGIN
  FOR v_column IN
    SELECT table_name,column_name FROM information_schema.columns
    WHERE table_schema='public'
      AND column_name ~* '(email|phone|whatsapp|name|nik|address|token|secret|payload|password|ciphertext|recipient)'
  LOOP
    IF has_column_privilege('nun_finance_export_reader',
      format('%I.%I','public',v_column.table_name),v_column.column_name,'SELECT') THEN
      RAISE EXCEPTION 'Finance export reader can access a sensitive column: %.%',
        v_column.table_name,v_column.column_name;
    END IF;
  END LOOP;
END; $finance_export_reader_sensitive_probe$;


DO $finance_export_worker_failure_audit$
DECLARE
 v_user uuid:=gen_random_uuid();
 v_idem uuid;
 v_job uuid:=gen_random_uuid();
 v_claim finance_report_export_jobs%ROWTYPE;
 v_attempt integer;
BEGIN
 INSERT INTO users(id,email,normalized_email,display_name,password_hash,status)
 VALUES(v_user,v_user::text||'@ci.invalid',v_user::text||'@ci.invalid','CI Finance Export Failure','ci-placeholder-not-for-auth','ACTIVE');
 INSERT INTO idempotency_records(scope,idempotency_key,request_hash,response_reference)
 VALUES('ci.finance.export.worker.failure',gen_random_uuid()::text,repeat('c',64),v_job) RETURNING id INTO v_idem;
 INSERT INTO finance_report_export_jobs(id,report_key,requested_by_user_id,tenant_scope_snapshot,resource_scope_snapshot,normalized_filters,currency_scope,date_basis_snapshot,metric_definition_version,status,idempotency_record_id)
 VALUES(v_job,'recorded-expenses',v_user,'{"installation":"ci"}','{}','{"from":null,"to":null}','[]','{"occurred_at":"Expense.occurred_at"}','FINANCE_METRICS_V1','QUEUED',v_idem);

 FOR v_attempt IN 1..3 LOOP
   SELECT * INTO v_claim FROM claim_finance_report_export_job('ci-worker-failure',120);
   IF v_claim.id<>v_job OR v_claim.attempt_count<>v_attempt THEN
     RAISE EXCEPTION 'Finance export failure audit fixture claim mismatch at attempt %',v_attempt;
   END IF;
   IF NOT fail_finance_report_export_job(v_job,'ci-worker-failure',v_claim.lease_token,'CI_TERMINAL_FAILURE',1) THEN
     RAISE EXCEPTION 'Finance export failure lease could not be finalized at attempt %',v_attempt;
   END IF;
   IF v_attempt<3 THEN
     UPDATE finance_report_export_jobs SET next_attempt_at=clock_timestamp()-interval '1 second' WHERE id=v_job;
   END IF;
 END LOOP;

 IF NOT EXISTS (
   SELECT 1 FROM finance_report_export_jobs WHERE id=v_job AND status='FAILED'
     AND failure_code='CI_TERMINAL_FAILURE' AND attempt_count=3
 ) THEN RAISE EXCEPTION 'Finance export job did not reach terminal failure'; END IF;
 IF NOT EXISTS (
   SELECT 1 FROM audit_events WHERE entity_type='FINANCE_REPORT_EXPORT_JOB' AND entity_id=v_job
     AND action='FINANCE_REPORT_EXPORT_FAILED' AND actor_type='SYSTEM_WORKER'
     AND actor_reference='ci-worker-failure' AND outcome='FAILED'
     AND metadata->>'failureCode'='CI_TERMINAL_FAILURE' AND metadata->>'attemptCount'='3'
 ) THEN RAISE EXCEPTION 'Finance export terminal failure AuditEvent was not recorded atomically'; END IF;

 DELETE FROM finance_report_export_jobs WHERE id=v_job;
 DELETE FROM idempotency_records WHERE id=v_idem;
 DELETE FROM users WHERE id=v_user;
END; $finance_export_worker_failure_audit$;
