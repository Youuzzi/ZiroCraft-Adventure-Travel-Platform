CREATE OR REPLACE FUNCTION claim_finance_report_export_job(p_worker_id varchar, p_lease_seconds integer DEFAULT 120)
RETURNS SETOF finance_report_export_jobs
LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, public AS $$
DECLARE v_now timestamptz := clock_timestamp(); v_job_id uuid;
BEGIN
  IF p_worker_id IS NULL OR length(btrim(p_worker_id)) NOT BETWEEN 1 AND 120 OR p_lease_seconds NOT BETWEEN 30 AND 300 THEN
    RAISE EXCEPTION 'Invalid Finance export lease request';
  END IF;
  UPDATE finance_report_export_jobs
  SET status='FAILED', lease_owner=NULL, lease_token=NULL, lease_until=NULL,
      failure_code='LEASE_ATTEMPTS_EXHAUSTED', completed_at=v_now
  WHERE status='RUNNING' AND lease_until <= v_now AND attempt_count >= 3;
  SELECT id INTO v_job_id FROM finance_report_export_jobs
  WHERE attempt_count < 3 AND ((status='QUEUED' AND next_attempt_at <= v_now) OR (status='RUNNING' AND lease_until <= v_now))
  ORDER BY next_attempt_at, created_at FOR UPDATE SKIP LOCKED LIMIT 1;
  IF v_job_id IS NULL THEN RETURN; END IF;
  RETURN QUERY UPDATE finance_report_export_jobs
  SET status='RUNNING', lease_owner=p_worker_id, lease_token=gen_random_uuid(),
      lease_until=v_now + make_interval(secs => p_lease_seconds),
      attempt_count=attempt_count+1, started_at=COALESCE(started_at,v_now),
      data_as_of=NULL, row_count=NULL, storage_key=NULL, checksum=NULL, failure_code=NULL,
      completed_at=NULL, expires_at=NULL
  WHERE id=v_job_id RETURNING *;
END; $$;

CREATE OR REPLACE FUNCTION renew_finance_report_export_job_lease(p_job_id uuid,p_worker_id varchar,p_lease_token uuid,p_lease_seconds integer DEFAULT 120)
RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, public AS $$
BEGIN
  IF p_lease_seconds NOT BETWEEN 30 AND 300 THEN RETURN false; END IF;
  UPDATE finance_report_export_jobs SET lease_until=clock_timestamp()+make_interval(secs => p_lease_seconds)
  WHERE id=p_job_id AND status='RUNNING' AND lease_owner=p_worker_id AND lease_token=p_lease_token AND lease_until>clock_timestamp();
  RETURN FOUND;
END; $$;

CREATE OR REPLACE FUNCTION complete_finance_report_export_job(p_job_id uuid,p_worker_id varchar,p_lease_token uuid,p_data_as_of timestamptz,p_row_count bigint,p_storage_key varchar,p_checksum varchar)
RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, public AS $
DECLARE v_completed_at timestamptz := clock_timestamp();
BEGIN
  UPDATE finance_report_export_jobs
  SET status='SUCCEEDED', lease_owner=NULL, lease_token=NULL, lease_until=NULL,
      data_as_of=p_data_as_of, row_count=p_row_count, storage_key=p_storage_key, checksum=p_checksum,
      completed_at=v_completed_at, expires_at=v_completed_at+interval '24 hours'
  WHERE id=p_job_id AND status='RUNNING' AND lease_owner=p_worker_id AND lease_token=p_lease_token
    AND lease_until>clock_timestamp() AND p_data_as_of IS NOT NULL AND p_row_count BETWEEN 0 AND 5000
    AND p_storage_key LIKE 'private/finance-report-exports/%' AND p_checksum ~ '^[a-f0-9]{64}

CREATE OR REPLACE FUNCTION fail_finance_report_export_job(p_job_id uuid,p_worker_id varchar,p_lease_token uuid,p_failure_code varchar,p_retry_delay_seconds integer DEFAULT 30)
RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, public AS $$
DECLARE v_attempt_count integer;
BEGIN
  IF p_failure_code IS NULL OR p_failure_code !~ '^[A-Z0-9_]{1,80}$' OR p_retry_delay_seconds NOT BETWEEN 1 AND 3600 THEN RETURN false; END IF;
  SELECT attempt_count INTO v_attempt_count FROM finance_report_export_jobs
  WHERE id=p_job_id AND status='RUNNING' AND lease_owner=p_worker_id AND lease_token=p_lease_token AND lease_until>clock_timestamp()
  FOR UPDATE;
  IF NOT FOUND THEN RETURN false; END IF;
  IF v_attempt_count < 3 THEN
    UPDATE finance_report_export_jobs SET status='QUEUED', lease_owner=NULL, lease_token=NULL, lease_until=NULL,
      next_attempt_at=clock_timestamp()+make_interval(secs => p_retry_delay_seconds), started_at=NULL,
      data_as_of=NULL,row_count=NULL,storage_key=NULL,checksum=NULL,failure_code=NULL,completed_at=NULL,expires_at=NULL
    WHERE id=p_job_id;
  ELSE
    UPDATE finance_report_export_jobs SET status='FAILED',lease_owner=NULL,lease_token=NULL,lease_until=NULL,
      failure_code=p_failure_code,completed_at=clock_timestamp(),data_as_of=NULL,row_count=NULL,
      storage_key=NULL,checksum=NULL,expires_at=NULL WHERE id=p_job_id;
  END IF;
  RETURN true;
END; $$;

REVOKE ALL ON FUNCTION claim_finance_report_export_job(varchar,integer) FROM PUBLIC;
REVOKE ALL ON FUNCTION renew_finance_report_export_job_lease(uuid,varchar,uuid,integer) FROM PUBLIC;
REVOKE ALL ON FUNCTION complete_finance_report_export_job(uuid,varchar,uuid,timestamptz,bigint,varchar,varchar) FROM PUBLIC;
REVOKE ALL ON FUNCTION fail_finance_report_export_job(uuid,varchar,uuid,varchar,integer) FROM PUBLIC;
;
  RETURN FOUND;
END; $;

CREATE OR REPLACE FUNCTION fail_finance_report_export_job(p_job_id uuid,p_worker_id varchar,p_lease_token uuid,p_failure_code varchar,p_retry_delay_seconds integer DEFAULT 30)
RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, public AS $$
DECLARE v_attempt_count integer;
BEGIN
  IF p_failure_code IS NULL OR p_failure_code !~ '^[A-Z0-9_]{1,80}$' OR p_retry_delay_seconds NOT BETWEEN 1 AND 3600 THEN RETURN false; END IF;
  SELECT attempt_count INTO v_attempt_count FROM finance_report_export_jobs
  WHERE id=p_job_id AND status='RUNNING' AND lease_owner=p_worker_id AND lease_token=p_lease_token AND lease_until>clock_timestamp()
  FOR UPDATE;
  IF NOT FOUND THEN RETURN false; END IF;
  IF v_attempt_count < 3 THEN
    UPDATE finance_report_export_jobs SET status='QUEUED', lease_owner=NULL, lease_token=NULL, lease_until=NULL,
      next_attempt_at=clock_timestamp()+make_interval(secs => p_retry_delay_seconds), started_at=NULL,
      data_as_of=NULL,row_count=NULL,storage_key=NULL,checksum=NULL,failure_code=NULL,completed_at=NULL,expires_at=NULL
    WHERE id=p_job_id;
  ELSE
    UPDATE finance_report_export_jobs SET status='FAILED',lease_owner=NULL,lease_token=NULL,lease_until=NULL,
      failure_code=p_failure_code,completed_at=clock_timestamp(),data_as_of=NULL,row_count=NULL,
      storage_key=NULL,checksum=NULL,expires_at=NULL WHERE id=p_job_id;
  END IF;
  RETURN true;
END; $$;

REVOKE ALL ON FUNCTION claim_finance_report_export_job(varchar,integer) FROM PUBLIC;
REVOKE ALL ON FUNCTION renew_finance_report_export_job_lease(uuid,varchar,uuid,integer) FROM PUBLIC;
REVOKE ALL ON FUNCTION complete_finance_report_export_job(uuid,varchar,uuid,timestamptz,bigint,varchar,varchar) FROM PUBLIC;
REVOKE ALL ON FUNCTION fail_finance_report_export_job(uuid,varchar,uuid,varchar,integer) FROM PUBLIC;
