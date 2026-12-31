-- M2D: participant terminal lifecycle and scoped cancellation requests.
-- Existing requests were Booking-scoped; backfill them deterministically as BOOKING.

ALTER TABLE booking_participants
  DROP CONSTRAINT booking_participants_status_ck,
  ADD CONSTRAINT booking_participants_status_ck CHECK (status IN ('ACTIVE', 'CANCELLED', 'FORFEITED'));

ALTER TABLE booking_cancellation_requests
  ADD COLUMN scope_type VARCHAR(24) NOT NULL DEFAULT 'BOOKING',
  ADD COLUMN participant_id UUID;

ALTER TABLE booking_cancellation_requests
  ALTER COLUMN scope_type DROP DEFAULT,
  ADD CONSTRAINT booking_cancellation_requests_scope_ck CHECK (
    (scope_type = 'BOOKING' AND participant_id IS NULL)
    OR (scope_type = 'PARTICIPANT' AND participant_id IS NOT NULL)
  ),
  ADD CONSTRAINT booking_cancellation_requests_participant_booking_fkey
    FOREIGN KEY (participant_id, booking_id)
    REFERENCES booking_participants (id, booking_id)
    ON UPDATE RESTRICT ON DELETE RESTRICT;

DROP INDEX booking_cancellation_requests_one_active_per_booking_uq;

CREATE UNIQUE INDEX booking_cancellation_requests_active_booking_uq
  ON booking_cancellation_requests (booking_id)
  WHERE scope_type = 'BOOKING' AND status IN ('SUBMITTED', 'UNDER_REVIEW');

CREATE UNIQUE INDEX booking_cancellation_requests_active_participant_uq
  ON booking_cancellation_requests (booking_id, participant_id)
  WHERE scope_type = 'PARTICIPANT' AND status IN ('SUBMITTED', 'UNDER_REVIEW');

CREATE OR REPLACE FUNCTION enforce_booking_participant_lifecycle()
RETURNS trigger LANGUAGE plpgsql AS $function$
BEGIN
  IF TG_OP = 'INSERT' AND NEW.status <> 'ACTIVE' THEN
    RAISE EXCEPTION USING ERRCODE = '23514', MESSAGE = 'New BookingParticipant must start ACTIVE';
  END IF;
  IF NEW.status NOT IN ('ACTIVE', 'CANCELLED', 'FORFEITED') THEN
    RAISE EXCEPTION USING ERRCODE = '23514', MESSAGE = 'Unsupported BookingParticipant lifecycle status';
  END IF;
  IF TG_OP = 'UPDATE' AND OLD.status IN ('CANCELLED', 'FORFEITED') AND NEW.status <> OLD.status THEN
    RAISE EXCEPTION USING ERRCODE = '23514', MESSAGE = 'Terminal BookingParticipant status cannot be changed or reactivated';
  END IF;
  RETURN NEW;
END;
$function$;

CREATE TRIGGER booking_participants_lifecycle_guard
BEFORE INSERT OR UPDATE OF status ON booking_participants
FOR EACH ROW EXECUTE FUNCTION enforce_booking_participant_lifecycle();

CREATE OR REPLACE FUNCTION enforce_booking_cancellation_scope_exclusivity()
RETURNS trigger LANGUAGE plpgsql AS $function$
DECLARE
  conflicting_request_id UUID;
BEGIN
  IF NEW.status NOT IN ('SUBMITTED', 'UNDER_REVIEW') THEN
    RETURN NEW;
  END IF;

  -- Serialize Booking-level and participant-level requests under the Booking row lock.
  PERFORM 1 FROM bookings WHERE id = NEW.booking_id FOR UPDATE;

  SELECT r.id INTO conflicting_request_id
  FROM booking_cancellation_requests r
  WHERE r.booking_id = NEW.booking_id
    AND r.id IS DISTINCT FROM NEW.id
    AND r.status IN ('SUBMITTED', 'UNDER_REVIEW')
    AND (NEW.scope_type = 'BOOKING' OR r.scope_type = 'BOOKING')
  LIMIT 1;

  IF conflicting_request_id IS NOT NULL THEN
    RAISE EXCEPTION USING ERRCODE = '23514', MESSAGE = 'Booking-level and participant-level cancellation requests cannot be active together';
  END IF;
  RETURN NEW;
END;
$function$;

CREATE TRIGGER booking_cancellation_requests_scope_conflict_guard
BEFORE INSERT OR UPDATE OF booking_id, scope_type, participant_id, status
ON booking_cancellation_requests
FOR EACH ROW EXECUTE FUNCTION enforce_booking_cancellation_scope_exclusivity();
