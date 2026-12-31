-- Expired artifacts are deleted by the worker before the database marks the job EXPIRED.
CREATE OR REPLACE FUNCTION public.guard_finance_report_export_job_update() RETURNS trigger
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
     AND NOT ((OLD.status='RUNNING' AND NEW.status='SUCCEEDED')
       OR (OLD.status='SUCCEEDED' AND NEW.status='EXPIRED' AND NEW.currency_scope='[]'::jsonb)) THEN
    RAISE EXCEPTION 'Finance report export currency scope is writable only on successful completion or expiry';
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
    (OLD.status='QUEUED' AND NEW.status IN ('RUNNING','FAILED'))
    OR (OLD.status='RUNNING' AND NEW.status IN ('QUEUED','SUCCEEDED','FAILED','EXPIRED'))
    OR (OLD.status='SUCCEEDED' AND NEW.status='EXPIRED')
  ) THEN
    RAISE EXCEPTION 'Invalid Finance report export job transition: % -> %',OLD.status,NEW.status;
  END IF;
  RETURN NEW;
END;
$$;

CREATE FUNCTION public.list_expired_finance_report_export_jobs(p_limit integer DEFAULT 50)
RETURNS TABLE(job_id uuid, storage_key varchar, checksum varchar)
LANGUAGE sql SECURITY DEFINER SET search_path = pg_catalog, public AS $$
  SELECT job.id, job.storage_key, job.checksum
  FROM public.finance_report_export_jobs job
  WHERE job.status='SUCCEEDED' AND job.expires_at<=clock_timestamp()
    AND job.storage_key IS NOT NULL AND job.checksum IS NOT NULL
  ORDER BY job.expires_at,job.id
  LIMIT LEAST(GREATEST(COALESCE(p_limit,50),1),100)
$$;

CREATE FUNCTION public.expire_finance_report_export_job(
  p_job_id uuid,p_worker_id varchar,p_storage_key varchar,p_checksum varchar
) RETURNS boolean
LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, public AS $$
DECLARE v_now timestamptz:=clock_timestamp(); v_job record;
BEGIN
  IF p_worker_id IS NULL OR length(btrim(p_worker_id)) NOT BETWEEN 1 AND 120 THEN RETURN false; END IF;
  UPDATE public.finance_report_export_jobs job
  SET status='EXPIRED',storage_key=NULL,checksum=NULL,currency_scope='[]'::jsonb
  WHERE job.id=p_job_id AND job.status='SUCCEEDED' AND job.expires_at<=v_now
    AND job.storage_key=p_storage_key AND job.checksum=p_checksum
  RETURNING job.id,job.report_key,job.row_count,job.expires_at INTO v_job;
  IF NOT FOUND THEN RETURN false; END IF;
  INSERT INTO public.audit_events(
    actor_type,actor_reference,action,entity_type,entity_id,outcome,request_id,reason,metadata,created_at
  ) VALUES(
    'SYSTEM_WORKER',p_worker_id,'FINANCE_REPORT_EXPORT_EXPIRED',
    'FINANCE_REPORT_EXPORT_JOB',v_job.id,'SUCCESS',
    'finance-export-'||v_job.id::text||'-expired',
    'Expired private Finance export artifact was securely removed',
    jsonb_build_object('reportKey',v_job.report_key,'rowCount',v_job.row_count,'expiresAt',v_job.expires_at),
    v_now
  ) ON CONFLICT DO NOTHING;
  RETURN true;
END;
$$;

REVOKE ALL ON FUNCTION public.list_expired_finance_report_export_jobs(integer) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.expire_finance_report_export_job(uuid,varchar,varchar,varchar) FROM PUBLIC;
