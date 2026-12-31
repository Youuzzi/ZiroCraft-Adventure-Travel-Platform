-- M3A participant allocation/refund ledger catalog and behavior probes.
BEGIN;

DO $m3a_catalog$
DECLARE
  allocation_guard TEXT;
  adjustment_guard TEXT;
  refund_guard TEXT;
  snapshot_guard TEXT;
  deferred_trigger_count INTEGER;
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'booking_price_snapshot_lines_allocation_scope_ck')
     OR NOT EXISTS (SELECT 1 FROM pg_trigger WHERE tgname = 'booking_price_snapshot_lines_allocation_scope_guard' AND NOT tgisinternal)
     OR NOT EXISTS (SELECT 1 FROM pg_trigger WHERE tgname = 'booking_price_snapshot_lines_immutable' AND NOT tgisinternal)
     OR NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'booking_price_snapshot_lines_participant_booking_fkey' AND cardinality(conkey) = 2) THEN
    RAISE EXCEPTION 'M3A failed: typed participant/shared price snapshot allocation scope is incomplete';
  END IF;

  SELECT pg_get_functiondef('assert_payment_transaction_participant_allocations()'::regprocedure)
    INTO allocation_guard;
  SELECT pg_get_functiondef('validate_payment_allocation_adjustment_batch()'::regprocedure)
    INTO adjustment_guard;
  SELECT pg_get_functiondef('validate_refund_participant_source_reservations()'::regprocedure)
    INTO refund_guard;
  SELECT pg_get_functiondef('validate_refund_policy_calculation_snapshot()'::regprocedure)
    INTO snapshot_guard;

  IF allocation_guard NOT ILIKE '%allocation_total <> transaction_amount%'
     OR allocation_guard NOT ILIKE '%transaction_stage%'
     OR allocation_guard NOT ILIKE '%transaction_booking_id%' THEN
    RAISE EXCEPTION 'M3A failed: aggregate transaction allocation guard is incomplete';
  END IF;

  IF adjustment_guard NOT ILIKE '%participant_count < 2%'
     OR adjustment_guard NOT ILIKE '%delta_total <> 0%'
     OR adjustment_guard NOT ILIKE '%payment.allocation.adjustment%'
     OR adjustment_guard NOT ILIKE '%reserved_amount%' THEN
    RAISE EXCEPTION 'M3A failed: append-only zero-sum adjustment batch guard is incomplete';
  END IF;

  IF refund_guard NOT ILIKE '%source_total <> refund_row.requested_amount%'
     OR refund_guard NOT ILIKE '%source_row.source_amount > net_allocation%'
     OR refund_guard NOT ILIKE '%REQUESTED%'
     OR refund_guard NOT ILIKE '%PROCESSING%' THEN
    RAISE EXCEPTION 'M3A failed: participant refund source reservation guard is incomplete';
  END IF;

  IF snapshot_guard NOT ILIKE '%accepted_policy_version%'
     OR snapshot_guard NOT ILIKE '%participant_paid_share%'
     OR snapshot_guard NOT ILIKE '%days_before_departure%'
     OR snapshot_guard NOT ILIKE '%booking_participant_departure_assignments%'
     OR snapshot_guard NOT ILIKE '%assignment.assigned_at <= new.cancellation_effective_at%'
     OR snapshot_guard NOT ILIKE '%assignment.released_at > new.cancellation_effective_at%'
     OR snapshot_guard NOT ILIKE '%effective_assignment_count <> 1%' THEN
    RAISE EXCEPTION 'Refund policy snapshot must validate against the participant Departure assignment effective at cancellation receipt and immutable payment/policy facts';
  END IF;

  SELECT COUNT(*) INTO deferred_trigger_count
  FROM pg_trigger
  WHERE NOT tgisinternal AND tgdeferrable AND tginitdeferred
    AND tgname IN (
      'payment_transactions_participant_allocation_guard',
      'payment_transaction_participant_allocations_guard',
      'payment_allocation_adjustments_batch_guard',
      'refunds_participant_source_reservation_guard',
      'refund_payment_transaction_sources_reservation_guard'
    );

  IF deferred_trigger_count <> 5 THEN
    RAISE EXCEPTION 'M3A failed: expected five deferred financial integrity triggers, found %', deferred_trigger_count;
  END IF;
END;
$m3a_catalog$;

DO $m3a_numeric$
DECLARE
  calculated_eligible NUMERIC(14,2);
  local_days INTEGER;
BEGIN
  calculated_eligible := ROUND(100.01::NUMERIC * 50.0000::NUMERIC / 100, 2);
  local_days := DATE(TIMESTAMPTZ '2026-12-20 00:00:00+07' AT TIME ZONE 'Asia/Jakarta')
              - DATE(TIMESTAMPTZ '2026-12-06 23:59:59+07' AT TIME ZONE 'Asia/Jakarta');

  IF calculated_eligible <> 50.01 THEN
    RAISE EXCEPTION 'M3A failed: NUMERIC refund rounding is not exact';
  END IF;
  IF local_days <> 14 THEN
    RAISE EXCEPTION 'M3A failed: policy-local calendar-day calculation is incorrect';
  END IF;
END;
$m3a_numeric$;

ROLLBACK;
