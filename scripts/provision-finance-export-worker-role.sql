-- Run as a database installation DBA identity with CREATEROLE and grant authority.
-- Set strong passwords interactively with psql \password; never store credentials in source.
DO $role$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname='nun_finance_export_worker') THEN
    CREATE ROLE nun_finance_export_worker LOGIN NOINHERIT NOSUPERUSER NOCREATEDB NOCREATEROLE NOREPLICATION NOBYPASSRLS;
  ELSE
    IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname='nun_finance_export_worker'
      AND (NOT rolcanlogin OR rolsuper OR rolcreatedb OR rolcreaterole OR rolreplication OR rolinherit OR rolbypassrls)) THEN
      RAISE EXCEPTION 'Existing nun_finance_export_worker role has unsafe attributes';
    END IF;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname='nun_finance_export_reader') THEN
    CREATE ROLE nun_finance_export_reader LOGIN NOINHERIT NOSUPERUSER NOCREATEDB NOCREATEROLE NOREPLICATION NOBYPASSRLS;
  ELSE
    IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname='nun_finance_export_reader'
      AND (NOT rolcanlogin OR rolsuper OR rolcreatedb OR rolcreaterole OR rolreplication OR rolinherit OR rolbypassrls)) THEN
      RAISE EXCEPTION 'Existing nun_finance_export_reader role has unsafe attributes';
    END IF;
  END IF;
END; $role$;

DO $membership$
BEGIN
  IF EXISTS (
    SELECT 1 FROM pg_auth_members membership
    JOIN pg_roles member_role ON member_role.oid=membership.member
    WHERE member_role.rolname IN ('nun_finance_export_worker','nun_finance_export_reader')
  ) THEN
    RAISE EXCEPTION 'Finance export service roles must not be members of other roles';
  END IF;
END; $membership$;

GRANT USAGE ON SCHEMA public TO nun_finance_export_worker, nun_finance_export_reader;
GRANT EXECUTE ON FUNCTION claim_finance_report_export_job(varchar,integer) TO nun_finance_export_worker;
GRANT EXECUTE ON FUNCTION renew_finance_report_export_job_lease(uuid,varchar,uuid,integer) TO nun_finance_export_worker;
GRANT EXECUTE ON FUNCTION complete_finance_report_export_job(uuid,varchar,uuid,timestamptz,bigint,varchar,varchar,jsonb) TO nun_finance_export_worker;
GRANT EXECUTE ON FUNCTION fail_finance_report_export_job(uuid,varchar,uuid,varchar,integer) TO nun_finance_export_worker;
GRANT EXECUTE ON FUNCTION list_expired_finance_report_export_jobs(integer) TO nun_finance_export_worker;
GRANT EXECUTE ON FUNCTION expire_finance_report_export_job(uuid,varchar,varchar,varchar) TO nun_finance_export_worker;
GRANT EXECUTE ON FUNCTION invalidate_finance_report_export_jobs_after_restore(varchar) TO nun_finance_export_worker;

REVOKE ALL PRIVILEGES ON TABLE
  bookings, booking_price_snapshots, payment_transactions, refund_payouts, refunds,
  refund_payout_exceptions, payment_exception_resolutions, payment_exceptions,
  payment_exception_return_payout_attempts, expenses, finance_adjustments,
  reconciliation_records, reconciliation_reversals, payment_obligations,
  booking_participants, booking_participant_departure_assignments,
  booking_price_snapshot_lines, payment_transaction_participant_allocations,
  payment_allocation_adjustments
FROM nun_finance_export_reader;

GRANT SELECT (id,status,created_at) ON bookings TO nun_finance_export_reader;
GRANT SELECT (booking_id,currency,grand_total) ON booking_price_snapshots TO nun_finance_export_reader;
GRANT SELECT (id,currency,amount,received_at) ON payment_transactions TO nun_finance_export_reader;
GRANT SELECT (id,refund_id,currency,amount,paid_at) ON refund_payouts TO nun_finance_export_reader;
GRANT SELECT (id) ON refunds TO nun_finance_export_reader;
GRANT SELECT (id,currency,amount,status,transferred_at) ON refund_payout_exceptions TO nun_finance_export_reader;
GRANT SELECT (id,payment_exception_id,payout_attempt_id,resolution_code,resolved_amount,payout_reference,proof_media_asset_id,resolved_at)
  ON payment_exception_resolutions TO nun_finance_export_reader;
GRANT SELECT (id,currency,received_at,received_amount,status) ON payment_exceptions TO nun_finance_export_reader;
GRANT SELECT (id,status) ON payment_exception_return_payout_attempts TO nun_finance_export_reader;
GRANT SELECT (currency,amount,status,occurred_at) ON expenses TO nun_finance_export_reader;
GRANT SELECT (currency,amount,created_at) ON finance_adjustments TO nun_finance_export_reader;
GRANT SELECT (id,source_type,currency,reconciled_at,payment_transaction_id,refund_payout_id,
  refund_payout_exception_id,payment_exception_resolution_id,reconciled_amount)
  ON reconciliation_records TO nun_finance_export_reader;
GRANT SELECT (id,reconciliation_record_id) ON reconciliation_reversals TO nun_finance_export_reader;
GRANT SELECT (booking_id,currency,amount_due,status,balance_due_at,deposit_due_at,created_at)
  ON payment_obligations TO nun_finance_export_reader;
GRANT SELECT (id,booking_id,status) ON booking_participants TO nun_finance_export_reader;
GRANT SELECT (booking_participant_id,booking_id,status,balance_due_at)
  ON booking_participant_departure_assignments TO nun_finance_export_reader;
GRANT SELECT (id,booking_id,participant_id,allocation_scope,line_total)
  ON booking_price_snapshot_lines TO nun_finance_export_reader;
GRANT SELECT (id,booking_id,booking_participant_id,allocated_amount)
  ON payment_transaction_participant_allocations TO nun_finance_export_reader;
GRANT SELECT (allocation_id,booking_id,amount_delta)
  ON payment_allocation_adjustments TO nun_finance_export_reader;
