-- Align participant reschedule windows with the approved Jakarta calendar policy.
-- NORMAL: H-14..H-7; ADMIN_EXCEPTION: H-6..H-0; outside the window: REJECTED.
ALTER TABLE booking_reschedule_request_participants
  DROP CONSTRAINT IF EXISTS booking_reschedule_request_participants_request_window_check;

ALTER TABLE booking_reschedule_request_participants
  ADD CONSTRAINT booking_reschedule_request_participants_request_window_check
  CHECK (request_window IN ('NORMAL', 'ADMIN_EXCEPTION', 'REJECTED'));

CREATE OR REPLACE FUNCTION validate_reschedule_assignment_target() RETURNS trigger
LANGUAGE plpgsql
AS $function$
DECLARE
  booking_product_id UUID;
  booking_package_id UUID;
  booking_meeting_point_id UUID;
  booking_status VARCHAR(24);
  target_product_id UUID;
  target_package_id UUID;
  target_status VARCHAR(24);
  product_status VARCHAR(24);
  product_availability_status VARCHAR(3);
  target_starts_at TIMESTAMPTZ(6);
  target_booking_opens_at TIMESTAMPTZ(6);
  target_booking_closes_at TIMESTAMPTZ(6);
  request_target_departure_id UUID;
  request_status VARCHAR(24);
  request_approved_by_user_id UUID;
  request_received_at_value TIMESTAMPTZ(6);
  request_window VARCHAR(24);
  source_assignment_sequence SMALLINT;
  source_assignment_status VARCHAR(24);
  source_departure_starts_at TIMESTAMPTZ(6);
  request_days_before_departure INTEGER;
BEGIN
  IF NEW.assignment_sequence <> 2 THEN RETURN NEW; END IF;

  SELECT travel_product_id, price_package_id, meeting_point_id, status
    INTO booking_product_id, booking_package_id, booking_meeting_point_id, booking_status
  FROM bookings WHERE id = NEW.booking_id;
  SELECT travel_product_id, price_package_id, status, starts_at, booking_opens_at, booking_closes_at
    INTO target_product_id, target_package_id, target_status, target_starts_at, target_booking_opens_at, target_booking_closes_at
  FROM departures WHERE id = NEW.departure_id;
  SELECT product.status, product.availability_status INTO product_status, product_availability_status
  FROM travel_products product WHERE product.id = target_product_id;
  SELECT request.target_departure_id, request.status, request.approved_by_user_id, request.request_received_at
    INTO request_target_departure_id, request_status, request_approved_by_user_id, request_received_at_value
  FROM booking_reschedule_requests request WHERE request.id = NEW.reschedule_request_id AND request.booking_id = NEW.booking_id;
  SELECT request_participant.request_window, source.assignment_sequence, source.status, source_departure.starts_at,
         ((source_departure.starts_at AT TIME ZONE 'Asia/Jakarta')::date
          - (request.request_received_at AT TIME ZONE 'Asia/Jakarta')::date)
    INTO request_window, source_assignment_sequence, source_assignment_status, source_departure_starts_at, request_days_before_departure
  FROM booking_reschedule_request_participants request_participant
  JOIN booking_reschedule_requests request ON request.id = request_participant.request_id
  JOIN booking_participant_departure_assignments source ON source.id = request_participant.source_assignment_id
  JOIN departures source_departure ON source_departure.id = source.departure_id
  WHERE request_participant.request_id = NEW.reschedule_request_id
    AND request_participant.booking_participant_id = NEW.booking_participant_id
    AND request_participant.booking_id = NEW.booking_id
    AND request_participant.status IN ('ELIGIBLE', 'AWAITING_PAYMENT');

  IF booking_status IS DISTINCT FROM 'CONFIRMED' OR request_target_departure_id IS DISTINCT FROM NEW.departure_id
    OR request_status IS NULL OR request_status NOT IN ('READY', 'AWAITING_PAYMENT', 'PARTIALLY_EXECUTED')
    OR source_assignment_sequence IS DISTINCT FROM 1 OR source_assignment_status IS DISTINCT FROM 'RELEASED'
    OR request_window IS NULL OR request_window = 'REJECTED'
    OR request_received_at_value IS NULL OR request_received_at_value >= source_departure_starts_at
    OR request_days_before_departure IS NULL
    OR NOT EXISTS (
      SELECT 1 FROM booking_reschedule_request_participants request_participant
      JOIN capacity_allocation_participants membership
        ON membership.assignment_id = request_participant.source_assignment_id
       AND membership.booking_participant_id = request_participant.booking_participant_id
      WHERE request_participant.request_id = NEW.reschedule_request_id
        AND request_participant.booking_id = NEW.booking_id
        AND request_participant.booking_participant_id = NEW.booking_participant_id
        AND membership.status = 'RELEASED'
    )
    OR target_product_id IS DISTINCT FROM booking_product_id OR target_package_id IS DISTINCT FROM booking_package_id
    OR target_status IS DISTINCT FROM 'PUBLISHED' OR product_status IS DISTINCT FROM 'PUBLISHED'
    OR product_availability_status IS DISTINCT FROM 'ON'
    OR target_starts_at IS NULL OR target_starts_at <= clock_timestamp()
    OR target_booking_opens_at IS NULL OR target_booking_opens_at > clock_timestamp()
    OR target_booking_closes_at IS NULL OR target_booking_closes_at <= clock_timestamp()
    OR NOT EXISTS (
      SELECT 1 FROM departure_meeting_points meeting
      WHERE meeting.departure_id = NEW.departure_id
        AND meeting.meeting_point_id = booking_meeting_point_id
        AND meeting.travel_product_id = booking_product_id
        AND meeting.price_package_id IS NOT DISTINCT FROM booking_package_id
    ) THEN
    RAISE EXCEPTION 'reschedule assignment target violates Booking, Trip, package, Meeting Point, publication, or booking-window rules';
  END IF;

  IF request_window = 'NORMAL' AND request_days_before_departure NOT BETWEEN 7 AND 14 THEN
    RAISE EXCEPTION 'normal reschedule request must be received on Jakarta calendar H-14 through H-7';
  END IF;
  IF request_window = 'ADMIN_EXCEPTION'
    AND (request_days_before_departure NOT BETWEEN 0 AND 6 OR request_approved_by_user_id IS NULL) THEN
    RAISE EXCEPTION 'Admin exception reschedule requires Jakarta calendar H-6 through H-0 and approval';
  END IF;
  RETURN NEW;
END;
$function$;
