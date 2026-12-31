-- NUN ADVENTURE V1 is single-currency: IDR only. Never convert historical amounts implicitly.
DO $idr_preflight$
DECLARE v_table text; v_count bigint;
BEGIN
  FOREACH v_table IN ARRAY ARRAY['price_packages','price_package_tiers','package_meeting_point_prices','add_ons','departure_meeting_points','private_trip_offers','bookings','booking_add_ons','booking_price_snapshots','payment_obligations','payment_attempts','payment_transactions','refunds','payment_transaction_participant_allocations','payment_allocation_adjustments','refund_policy_calculation_snapshots','refund_payment_transaction_sources','refund_payouts','refund_payout_attempts','refund_payout_exceptions','expenses','finance_adjustments','reconciliation_records','payment_exceptions','payment_exception_applications','payment_exception_return_payout_attempts'] LOOP
    EXECUTE format('SELECT count(*) FROM public.%I WHERE currency IS DISTINCT FROM %L', v_table, 'IDR') INTO v_count;
    IF v_count > 0 THEN
      RAISE EXCEPTION 'NUN_SINGLE_CURRENCY_IDR_PREFLIGHT_FAILED: %.% contains % non-IDR rows; reconcile data explicitly before migration',
        v_table, 'currency', v_count;
    END IF;
  END LOOP;
END;
$idr_preflight$;

ALTER TABLE public.price_packages ADD CONSTRAINT price_packages_currency_idr_ck CHECK (currency = 'IDR') NOT VALID;
ALTER TABLE public.price_packages VALIDATE CONSTRAINT price_packages_currency_idr_ck;

ALTER TABLE public.price_package_tiers ADD CONSTRAINT price_package_tiers_currency_idr_ck CHECK (currency = 'IDR') NOT VALID;
ALTER TABLE public.price_package_tiers VALIDATE CONSTRAINT price_package_tiers_currency_idr_ck;

ALTER TABLE public.package_meeting_point_prices ADD CONSTRAINT package_meeting_point_prices_currency_idr_ck CHECK (currency = 'IDR') NOT VALID;
ALTER TABLE public.package_meeting_point_prices VALIDATE CONSTRAINT package_meeting_point_prices_currency_idr_ck;

ALTER TABLE public.add_ons ADD CONSTRAINT add_ons_currency_idr_ck CHECK (currency = 'IDR') NOT VALID;
ALTER TABLE public.add_ons VALIDATE CONSTRAINT add_ons_currency_idr_ck;

ALTER TABLE public.departure_meeting_points ADD CONSTRAINT departure_meeting_points_currency_idr_ck CHECK (currency = 'IDR') NOT VALID;
ALTER TABLE public.departure_meeting_points VALIDATE CONSTRAINT departure_meeting_points_currency_idr_ck;

ALTER TABLE public.private_trip_offers ADD CONSTRAINT private_trip_offers_currency_idr_ck CHECK (currency = 'IDR') NOT VALID;
ALTER TABLE public.private_trip_offers VALIDATE CONSTRAINT private_trip_offers_currency_idr_ck;

ALTER TABLE public.bookings ADD CONSTRAINT bookings_currency_idr_ck CHECK (currency = 'IDR') NOT VALID;
ALTER TABLE public.bookings VALIDATE CONSTRAINT bookings_currency_idr_ck;

ALTER TABLE public.booking_add_ons ADD CONSTRAINT booking_add_ons_currency_idr_ck CHECK (currency = 'IDR') NOT VALID;
ALTER TABLE public.booking_add_ons VALIDATE CONSTRAINT booking_add_ons_currency_idr_ck;

ALTER TABLE public.booking_price_snapshots ADD CONSTRAINT booking_price_snapshots_currency_idr_ck CHECK (currency = 'IDR') NOT VALID;
ALTER TABLE public.booking_price_snapshots VALIDATE CONSTRAINT booking_price_snapshots_currency_idr_ck;

ALTER TABLE public.payment_obligations ADD CONSTRAINT payment_obligations_currency_idr_ck CHECK (currency = 'IDR') NOT VALID;
ALTER TABLE public.payment_obligations VALIDATE CONSTRAINT payment_obligations_currency_idr_ck;

ALTER TABLE public.payment_attempts ADD CONSTRAINT payment_attempts_currency_idr_ck CHECK (currency = 'IDR') NOT VALID;
ALTER TABLE public.payment_attempts VALIDATE CONSTRAINT payment_attempts_currency_idr_ck;

ALTER TABLE public.payment_transactions ADD CONSTRAINT payment_transactions_currency_idr_ck CHECK (currency = 'IDR') NOT VALID;
ALTER TABLE public.payment_transactions VALIDATE CONSTRAINT payment_transactions_currency_idr_ck;

ALTER TABLE public.refunds ADD CONSTRAINT refunds_currency_idr_ck CHECK (currency = 'IDR') NOT VALID;
ALTER TABLE public.refunds VALIDATE CONSTRAINT refunds_currency_idr_ck;

ALTER TABLE public.payment_transaction_participant_allocations ADD CONSTRAINT payment_transaction_participant_allocations_currency_idr_ck CHECK (currency = 'IDR') NOT VALID;
ALTER TABLE public.payment_transaction_participant_allocations VALIDATE CONSTRAINT payment_transaction_participant_allocations_currency_idr_ck;

ALTER TABLE public.payment_allocation_adjustments ADD CONSTRAINT payment_allocation_adjustments_currency_idr_ck CHECK (currency = 'IDR') NOT VALID;
ALTER TABLE public.payment_allocation_adjustments VALIDATE CONSTRAINT payment_allocation_adjustments_currency_idr_ck;

ALTER TABLE public.refund_policy_calculation_snapshots ADD CONSTRAINT refund_policy_calculation_snapshots_currency_idr_ck CHECK (currency = 'IDR') NOT VALID;
ALTER TABLE public.refund_policy_calculation_snapshots VALIDATE CONSTRAINT refund_policy_calculation_snapshots_currency_idr_ck;

ALTER TABLE public.refund_payment_transaction_sources ADD CONSTRAINT refund_payment_transaction_sources_currency_idr_ck CHECK (currency = 'IDR') NOT VALID;
ALTER TABLE public.refund_payment_transaction_sources VALIDATE CONSTRAINT refund_payment_transaction_sources_currency_idr_ck;

ALTER TABLE public.refund_payouts ADD CONSTRAINT refund_payouts_currency_idr_ck CHECK (currency = 'IDR') NOT VALID;
ALTER TABLE public.refund_payouts VALIDATE CONSTRAINT refund_payouts_currency_idr_ck;

ALTER TABLE public.refund_payout_attempts ADD CONSTRAINT refund_payout_attempts_currency_idr_ck CHECK (currency = 'IDR') NOT VALID;
ALTER TABLE public.refund_payout_attempts VALIDATE CONSTRAINT refund_payout_attempts_currency_idr_ck;

ALTER TABLE public.refund_payout_exceptions ADD CONSTRAINT refund_payout_exceptions_currency_idr_ck CHECK (currency = 'IDR') NOT VALID;
ALTER TABLE public.refund_payout_exceptions VALIDATE CONSTRAINT refund_payout_exceptions_currency_idr_ck;

ALTER TABLE public.expenses ADD CONSTRAINT expenses_currency_idr_ck CHECK (currency = 'IDR') NOT VALID;
ALTER TABLE public.expenses VALIDATE CONSTRAINT expenses_currency_idr_ck;

ALTER TABLE public.finance_adjustments ADD CONSTRAINT finance_adjustments_currency_idr_ck CHECK (currency = 'IDR') NOT VALID;
ALTER TABLE public.finance_adjustments VALIDATE CONSTRAINT finance_adjustments_currency_idr_ck;

ALTER TABLE public.reconciliation_records ADD CONSTRAINT reconciliation_records_currency_idr_ck CHECK (currency = 'IDR') NOT VALID;
ALTER TABLE public.reconciliation_records VALIDATE CONSTRAINT reconciliation_records_currency_idr_ck;

ALTER TABLE public.payment_exceptions ADD CONSTRAINT payment_exceptions_currency_idr_ck CHECK (currency = 'IDR') NOT VALID;
ALTER TABLE public.payment_exceptions VALIDATE CONSTRAINT payment_exceptions_currency_idr_ck;

ALTER TABLE public.payment_exception_applications ADD CONSTRAINT payment_exception_applications_currency_idr_ck CHECK (currency = 'IDR') NOT VALID;
ALTER TABLE public.payment_exception_applications VALIDATE CONSTRAINT payment_exception_applications_currency_idr_ck;

ALTER TABLE public.payment_exception_return_payout_attempts ADD CONSTRAINT payment_exception_return_payout_attempts_currency_idr_ck CHECK (currency = 'IDR') NOT VALID;
ALTER TABLE public.payment_exception_return_payout_attempts VALIDATE CONSTRAINT payment_exception_return_payout_attempts_currency_idr_ck;

-- Export scope is an output snapshot. Keep legacy queued/failed jobs empty and require
-- successful exports to identify the one supported operational currency.
DO $idr_export_scope_preflight$
BEGIN
  IF EXISTS (
    SELECT 1 FROM public.finance_report_export_jobs
    WHERE currency_scope NOT IN ('[]'::jsonb, '["IDR"]'::jsonb)
  ) THEN
    RAISE EXCEPTION 'NUN_SINGLE_CURRENCY_IDR_EXPORT_PREFLIGHT_FAILED: export jobs contain a non-IDR currency scope';
  END IF;
END;
$idr_export_scope_preflight$;

ALTER TABLE public.finance_report_export_jobs
  ADD CONSTRAINT finance_report_export_jobs_currency_scope_idr_ck
  CHECK (currency_scope IN ('[]'::jsonb, '["IDR"]'::jsonb)) NOT VALID;
ALTER TABLE public.finance_report_export_jobs
  VALIDATE CONSTRAINT finance_report_export_jobs_currency_scope_idr_ck;
