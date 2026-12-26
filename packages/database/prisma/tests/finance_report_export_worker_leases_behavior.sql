DO $finance_export_worker_catalog$
DECLARE v_count integer;
BEGIN
 SELECT count(*) INTO v_count FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace
 WHERE n.nspname='public' AND p.proname IN ('claim_finance_report_export_job','renew_finance_report_export_job_lease','complete_finance_report_export_job','fail_finance_report_export_job')
 AND p.prosecdef AND EXISTS (SELECT 1 FROM unnest(COALESCE(p.proconfig,ARRAY[]::text[])) cfg WHERE cfg='search_path=pg_catalog, public');
 IF v_count<>4 THEN RAISE EXCEPTION 'Finance export worker SECURITY DEFINER functions are missing or unsafe'; END IF;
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
 IF NOT has_function_privilege('nun_finance_export_worker','claim_finance_report_export_job(varchar,integer)','EXECUTE')
    OR NOT has_function_privilege('nun_finance_export_worker','renew_finance_report_export_job_lease(uuid,varchar,uuid,integer)','EXECUTE')
    OR NOT has_function_privilege('nun_finance_export_worker','complete_finance_report_export_job(uuid,varchar,uuid,timestamptz,bigint,varchar,varchar)','EXECUTE')
    OR NOT has_function_privilege('nun_finance_export_worker','fail_finance_report_export_job(uuid,varchar,uuid,varchar,integer)','EXECUTE') THEN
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
 SELECT * INTO v_claim FROM claim_finance_report_export_job('ci-worker-a',120);
 IF v_claim.id<>v_job OR v_claim.status<>'RUNNING' OR v_claim.lease_token IS NULL THEN RAISE EXCEPTION 'Atomic Finance export job claim failed'; END IF;
 IF renew_finance_report_export_job_lease(v_job,'ci-worker-a',gen_random_uuid(),120) THEN RAISE EXCEPTION 'Stale Finance export lease unexpectedly renewed'; END IF;
 IF NOT renew_finance_report_export_job_lease(v_job,'ci-worker-a',v_claim.lease_token,120) THEN RAISE EXCEPTION 'Current Finance export lease could not be renewed'; END IF;
 IF NOT fail_finance_report_export_job(v_job,'ci-worker-a',v_claim.lease_token,'CI_RETRY',1) THEN RAISE EXCEPTION 'Current Finance export lease could not be released'; END IF;
 UPDATE finance_report_export_jobs SET next_attempt_at=clock_timestamp()-interval '1 second' WHERE id=v_job;
 SELECT * INTO v_claim FROM claim_finance_report_export_job('ci-worker-b',120);
 IF v_claim.id<>v_job OR v_claim.lease_token IS NULL THEN RAISE EXCEPTION 'Finance export retry could not be reclaimed'; END IF;
 IF renew_finance_report_export_job_lease(v_job,'ci-worker-a',v_claim.lease_token,120) THEN RAISE EXCEPTION 'Previous Finance export worker unexpectedly renewed new lease'; END IF;
 IF NOT complete_finance_report_export_job(v_job,'ci-worker-b',v_claim.lease_token,clock_timestamp(),1,'private/finance-report-exports/ci-artifact',repeat('a',64)) THEN
   RAISE EXCEPTION 'Current Finance export lease could not complete';
 END IF;
 DELETE FROM finance_report_export_jobs WHERE id=v_job;
 DELETE FROM idempotency_records WHERE id=v_idem;
 DELETE FROM users WHERE id=v_user;
END; $finance_export_worker_probe$;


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
