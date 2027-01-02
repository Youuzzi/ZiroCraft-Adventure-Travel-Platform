-- Restored database snapshots cannot prove that private export artifacts still match.
CREATE FUNCTION public.invalidate_finance_report_export_jobs_after_restore(p_worker_id varchar)
RETURNS integer
LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, public AS $$
DECLARE
  v_now timestamptz:=clock_timestamp();
  v_job record;
  v_count integer:=0;
  v_new_status varchar(24);
BEGIN
  IF p_worker_id IS NULL OR length(btrim(p_worker_id)) NOT BETWEEN 1 AND 120 THEN
    RAISE EXCEPTION 'Invalid Finance export restore invalidation worker';
  END IF;
  FOR v_job IN
    SELECT id,report_key,status,row_count
    FROM public.finance_report_export_jobs
    WHERE status IN ('QUEUED','RUNNING','SUCCEEDED')
    ORDER BY created_at,id
    FOR UPDATE
  LOOP
    IF v_job.status='SUCCEEDED' THEN
      v_new_status:='EXPIRED';
      UPDATE public.finance_report_export_jobs
      SET status='EXPIRED',storage_key=NULL,checksum=NULL,currency_scope='[]'::jsonb,
          data_as_of=NULL,row_count=NULL
      WHERE id=v_job.id;
    ELSE
      v_new_status:='FAILED';
      UPDATE public.finance_report_export_jobs
      SET status='FAILED',lease_owner=NULL,lease_token=NULL,lease_until=NULL,
          started_at=COALESCE(started_at,v_now),completed_at=v_now,expires_at=NULL,
          failure_code='INVALIDATED_BY_RESTORE',data_as_of=NULL,row_count=NULL,
          storage_key=NULL,checksum=NULL
      WHERE id=v_job.id;
    END IF;
    INSERT INTO public.audit_events(
      actor_type,actor_reference,action,entity_type,entity_id,outcome,request_id,reason,metadata,created_at
    ) VALUES (
      'SYSTEM_WORKER',p_worker_id,'FINANCE_REPORT_EXPORT_INVALIDATED_BY_RESTORE',
      'FINANCE_REPORT_EXPORT_JOB',v_job.id,'SUCCESS',
      'finance-export-'||v_job.id::text||'-restore-invalidated',
      'Private Finance export jobs and artifacts were invalidated after database restore',
      jsonb_build_object('reportKey',v_job.report_key,'previousStatus',v_job.status,'newStatus',v_new_status),
      v_now
    ) ON CONFLICT DO NOTHING;
    v_count:=v_count+1;
  END LOOP;
  RETURN v_count;
END;
$$;

REVOKE ALL ON FUNCTION public.invalidate_finance_report_export_jobs_after_restore(varchar) FROM PUBLIC;
