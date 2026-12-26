-- The refund policy must use the participant's Departure assignment that
-- was effective when NUN received the cancellation request. A later reschedule
-- must not rewrite the policy basis for an already-received cancellation.
CREATE OR REPLACE FUNCTION validate_refund_policy_calculation_snapshot()
RETURNS trigger LANGUAGE plpgsql AS $function$
DECLARE
  actual_departure_at TIMESTAMPTZ(6);
  expected_days INTEGER;
  accepted_policy_id UUID;
  accepted_policy_version INTEGER;
  participant_paid_share NUMERIC(14,2);
  effective_assignment_count INTEGER;
BEGIN
  SELECT COUNT(*)::integer, MIN(d.starts_at)
    INTO effective_assignment_count, actual_departure_at
  FROM booking_participant_departure_assignments assignment
  JOIN departures d ON d.id = assignment.departure_id
  WHERE assignment.booking_id = NEW.booking_id
    AND assignment.booking_participant_id = NEW.booking_participant_id
    AND assignment.departure_id = NEW.departure_id
    AND assignment.assigned_at <= NEW.cancellation_effective_at
    AND (assignment.released_at IS NULL OR assignment.released_at > NEW.cancellation_effective_at);

  IF effective_assignment_count <> 1 OR actual_departure_at IS NULL OR actual_departure_at <> NEW.departure_at THEN
    RAISE EXCEPTION USING ERRCODE = '23514',
      MESSAGE = 'Refund policy snapshot Departure must match participant assignment effective at cancellation receipt time';
  END IF;

  SELECT refund_policy_id, policy_version_snapshot
    INTO accepted_policy_id, accepted_policy_version
  FROM booking_refund_policy_snapshots
  WHERE booking_id = NEW.booking_id;

  IF NOT FOUND OR accepted_policy_id IS DISTINCT FROM NEW.refund_policy_id
     OR accepted_policy_version IS DISTINCT FROM NEW.refund_policy_version THEN
    RAISE EXCEPTION USING ERRCODE = '23514',
      MESSAGE = 'Refund policy calculation must use the policy version accepted on the Booking';
  END IF;

  SELECT COALESCE(SUM(a.allocated_amount + COALESCE(adjustments.net_delta, 0)), 0)
    INTO participant_paid_share
  FROM payment_transaction_participant_allocations a
  LEFT JOIN LATERAL (
    SELECT SUM(pa.amount_delta) AS net_delta
    FROM payment_allocation_adjustments pa
    WHERE pa.allocation_id = a.id
  ) adjustments ON TRUE
  WHERE a.booking_id = NEW.booking_id
    AND a.booking_participant_id = NEW.booking_participant_id;

  IF participant_paid_share <> NEW.paid_share_amount THEN
    RAISE EXCEPTION USING ERRCODE = '23514',
      MESSAGE = 'Refund policy snapshot paid-share must match the immutable net participant allocation ledger';
  END IF;

  expected_days :=
    DATE(NEW.departure_at AT TIME ZONE NEW.policy_timezone)
    - DATE(NEW.cancellation_effective_at AT TIME ZONE NEW.policy_timezone);

  IF expected_days <> NEW.days_before_departure THEN
    RAISE EXCEPTION USING ERRCODE = '23514',
      MESSAGE = 'Refund policy snapshot calendar-day calculation is inconsistent';
  END IF;

  RETURN NEW;
END;
$function$;
