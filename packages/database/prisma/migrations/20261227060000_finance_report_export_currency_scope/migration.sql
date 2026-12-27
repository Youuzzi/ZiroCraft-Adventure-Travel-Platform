-- currency_scope is an output snapshot, not an immutable request input.
CREATE OR REPLACE FUNCTION guard_finance_report_export_job_update() RETURNS trigger
LANGUAGE plpgsql AS $$
DECLARE v_count integer; v_distinct integer; v_valid integer;
BEGIN
  IF NEW.id IS DISTINCT FROM OLD.id
     OR NEW.report_key IS DISTINCT FROM OLD.report_key
     OR NEW.requested_by_user_id IS DISTINCT FROM OLD.requested_by_user_id
     OR NEW.tenant_scope_snapshot IS DISTINCT FROM OLD.tenant_scope_snapshot
     OR NEW.resource_scope_snapshot IS DISTINCT FROM OLD.resource_scope_snapshot
     OR NEW.normalized_filters IS DISTINCT FROM OLD.normalized_filters
     OR NEW.date_basis_snapshot IS DISTINCT FROM OLD.date_basis_snapshot
     OR NEW.metric_definition_version IS DISTINCT FROM OLD.metric_definition_version
     OR NEW.output_format IS DISTINCT FROM OLD.output_format
     OR NEW.idempotency_record_id IS DISTINCT FROM OLD.idempotency_record_id
     OR NEW.created_at IS DISTINCT FROM OLD.created_at THEN
    RAISE EXCEPTION 'Finance report export request snapshots are immutable';
  END IF;
  IF NEW.currency_scope IS DISTINCT FROM OLD.currency_scope
     AND NOT (OLD.status='RUNNING' AND NEW.status='SUCCEEDED') THEN
    RAISE EXCEPTION 'Finance report export currency scope is writable only on successful completion';
  END IF;
  IF jsonb_typeof(NEW.currency_scope) IS DISTINCT FROM 'array' THEN
    RAISE EXCEPTION 'Invalid Finance report export currency scope';
  END IF;
  IF jsonb_array_length(NEW.currency_scope)>20 THEN
    RAISE EXCEPTION 'Finance report export currency scope exceeds maximum size';
  END IF;
  SELECT count(*),count(DISTINCT value),
    count(*) FILTER (WHERE jsonb_typeof(value)='string' AND value #>> '{}' ~ '^[A-Z]{3}$')
  INTO v_count,v_distinct,v_valid
  FROM jsonb_array_elements(NEW.currency_scope) AS item(value);
  IF v_count<>v_distinct OR v_count<>v_valid THEN
    RAISE EXCEPTION 'Finance report export currency scope must contain unique ISO currency codes';
  END IF;
  IF NEW.status IS DISTINCT FROM OLD.status AND NOT (
    (OLD.status='QUEUED' AND NEW.status='RUNNING')
    OR (OLD.status='RUNNING' AND NEW.status IN ('QUEUED','SUCCEEDED','FAILED','EXPIRED'))
    OR (OLD.status='SUCCEEDED' AND NEW.status='EXPIRED')
  ) THEN
    RAISE EXCEPTION 'Invalid Finance report export job transition: % -> %',OLD.status,NEW.status;
  END IF;
  RETURN NEW;
END;
$$;

DROP FUNCTION public.complete_finance_report_export_job(uuid,varchar,uuid,timestamptz,bigint,varchar,varchar);

CREATE FUNCTION public.complete_finance_report_export_job(
  p_job_id uuid,p_worker_id varchar,p_lease_token uuid,p_data_as_of timestamptz,
  p_row_count bigint,p_storage_key varchar,p_checksum varchar,p_currency_scope jsonb
) RETURNS boolean
LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, public AS $$
DECLARE
  v_completed_at timestamptz := clock_timestamp();
  v_job record;
  v_count integer; v_distinct integer; v_valid integer;
BEGIN
  IF p_currency_scope IS NULL OR jsonb_typeof(p_currency_scope) IS DISTINCT FROM 'array' THEN RETURN false; END IF;
  IF jsonb_array_length(p_currency_scope)>20 THEN RETURN false; END IF;
  SELECT count(*),count(DISTINCT value),
    count(*) FILTER (WHERE jsonb_typeof(value)='string' AND value #>> '{}' ~ '^[A-Z]{3}$')
  INTO v_count,v_distinct,v_valid
  FROM jsonb_array_elements(p_currency_scope) AS item(value);
  IF v_count<>v_distinct OR v_count<>v_valid THEN RETURN false; END IF;

  UPDATE public.finance_report_export_jobs
  SET status='SUCCEEDED',lease_owner=NULL,lease_token=NULL,lease_until=NULL,
      data_as_of=p_data_as_of,row_count=p_row_count,storage_key=p_storage_key,
      checksum=p_checksum,currency_scope=p_currency_scope,
      completed_at=v_completed_at,expires_at=v_completed_at+interval '24 hours'
  WHERE id=p_job_id AND status='RUNNING' AND lease_owner=p_worker_id AND lease_token=p_lease_token
    AND lease_until>clock_timestamp() AND p_data_as_of IS NOT NULL AND p_row_count BETWEEN 0 AND 5000
    AND p_storage_key LIKE 'private/finance-report-exports/%' AND p_checksum ~ '^[a-f0-9]{64}$'
  RETURNING id,report_key,attempt_count,row_count INTO v_job;
  IF NOT FOUND THEN RETURN false; END IF;
  INSERT INTO public.audit_events(
    actor_type,actor_reference,action,entity_type,entity_id,outcome,request_id,metadata,created_at
  ) VALUES(
    'SYSTEM_WORKER',p_worker_id,'FINANCE_REPORT_EXPORT_SUCCEEDED',
    'FINANCE_REPORT_EXPORT_JOB',v_job.id,'SUCCESS',
    'finance-export-'||v_job.id::text||'-succeeded',
    jsonb_build_object('reportKey',v_job.report_key,'attemptCount',v_job.attempt_count,'rowCount',v_job.row_count),
    v_completed_at
  ) ON CONFLICT DO NOTHING;
  RETURN true;
END;
$$;

REVOKE ALL ON FUNCTION public.complete_finance_report_export_job(uuid,varchar,uuid,timestamptz,bigint,varchar,varchar,jsonb) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.complete_finance_report_export_job(uuid,varchar,uuid,timestamptz,bigint,varchar,varchar,jsonb) TO nun_finance_export_worker;
