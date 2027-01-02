BEGIN;

-- Preserve every historical Booking-scoped resolution. New operator remedies
-- are participant-scoped and keep their own durable identity.
DO $preflight$
BEGIN
  IF EXISTS (
    SELECT 1 FROM booking_participant_departure_assignments
    WHERE assignment_sequence NOT IN (1, 2)
       OR (assignment_sequence = 1 AND reschedule_request_id IS NOT NULL)
       OR (assignment_sequence = 2 AND reschedule_request_id IS NULL)
  ) THEN
    RAISE EXCEPTION 'operator remedy migration preflight failed: existing assignment provenance is ambiguous';
  END IF;
  IF EXISTS (
    SELECT 1 FROM refunds
    WHERE num_nonnulls(booking_cancellation_request_id, departure_cancellation_resolution_id) > 1
  ) THEN
    RAISE EXCEPTION 'operator remedy migration preflight failed: existing Refund has multiple lifecycle origins';
  END IF;
END;
$preflight$;

CREATE TABLE departure_cancellation_participant_remedies (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  departure_cancellation_event_id UUID NOT NULL,
  booking_id UUID NOT NULL,
  booking_participant_id UUID NOT NULL,
  source_assignment_id UUID NOT NULL,
  eligibility_status VARCHAR(24) NOT NULL,
  status VARCHAR(24) NOT NULL,
  remedy_choice VARCHAR(32),
  target_departure_id UUID,
  target_schedule_snapshot JSONB,
  offered_by_user_id UUID,
  offered_at TIMESTAMPTZ(6),
  participant_response VARCHAR(16),
  response_recorded_by_user_id UUID,
  response_recorded_at TIMESTAMPTZ(6),
  refund_rejected_at TIMESTAMPTZ(6),
  created_at TIMESTAMPTZ(6) NOT NULL DEFAULT clock_timestamp(),
  updated_at TIMESTAMPTZ(6) NOT NULL DEFAULT clock_timestamp(),
  CONSTRAINT dcp_remedy_event_fk
    FOREIGN KEY (departure_cancellation_event_id)
    REFERENCES departure_cancellation_events(id) ON DELETE RESTRICT ON UPDATE RESTRICT,
  CONSTRAINT dcp_remedy_booking_fk
    FOREIGN KEY (booking_id) REFERENCES bookings(id) ON DELETE RESTRICT ON UPDATE RESTRICT,
  CONSTRAINT dcp_remedy_participant_fk
    FOREIGN KEY (booking_participant_id, booking_id)
    REFERENCES booking_participants(id, booking_id) ON DELETE RESTRICT ON UPDATE RESTRICT,
  CONSTRAINT dcp_remedy_source_assignment_fk
    FOREIGN KEY (source_assignment_id, booking_participant_id, booking_id)
    REFERENCES booking_participant_departure_assignments(id, booking_participant_id, booking_id)
    ON DELETE RESTRICT ON UPDATE RESTRICT,
  CONSTRAINT dcp_remedy_target_departure_fk
    FOREIGN KEY (target_departure_id) REFERENCES departures(id) ON DELETE RESTRICT ON UPDATE RESTRICT,
  CONSTRAINT dcp_remedy_offered_by_fk
    FOREIGN KEY (offered_by_user_id) REFERENCES users(id) ON DELETE SET NULL ON UPDATE RESTRICT,
  CONSTRAINT dcp_remedy_response_by_fk
    FOREIGN KEY (response_recorded_by_user_id) REFERENCES users(id) ON DELETE SET NULL ON UPDATE RESTRICT,
  CONSTRAINT departure_cancellation_participant_remedies_eligibility_ck
    CHECK (eligibility_status IN ('ELIGIBLE', 'INELIGIBLE', 'REVIEW_REQUIRED')),
  CONSTRAINT departure_cancellation_participant_remedies_status_ck
    CHECK (status IN ('PENDING', 'OFFERED', 'REFUND_REQUESTED', 'REFUND_REJECTED', 'RESCHEDULED', 'REFUNDED', 'NO_CASH', 'INELIGIBLE', 'REVIEW_REQUIRED')),
  CONSTRAINT departure_cancellation_participant_remedies_choice_ck
    CHECK (remedy_choice IS NULL OR remedy_choice IN ('FULL_REFUND', 'OPERATOR_RESCHEDULE')),
  CONSTRAINT departure_cancellation_participant_remedies_response_ck
    CHECK (participant_response IS NULL OR participant_response IN ('ACCEPTED', 'DECLINED')),
  CONSTRAINT departure_cancellation_participant_remedies_state_ck CHECK (
    (status = 'PENDING' AND eligibility_status = 'ELIGIBLE' AND remedy_choice IS NULL
      AND target_departure_id IS NULL AND target_schedule_snapshot IS NULL
      AND offered_by_user_id IS NULL AND offered_at IS NULL
      AND participant_response IS NULL AND response_recorded_by_user_id IS NULL AND response_recorded_at IS NULL)
    OR (status = 'OFFERED' AND eligibility_status = 'ELIGIBLE' AND remedy_choice = 'OPERATOR_RESCHEDULE'
      AND target_departure_id IS NOT NULL AND target_schedule_snapshot IS NOT NULL
      AND offered_by_user_id IS NOT NULL AND offered_at IS NOT NULL
      AND participant_response IS NULL AND response_recorded_by_user_id IS NULL AND response_recorded_at IS NULL)
    OR (status = 'REFUND_REQUESTED' AND eligibility_status = 'ELIGIBLE' AND remedy_choice = 'FULL_REFUND'
      AND offered_by_user_id IS NULL AND offered_at IS NULL
      AND participant_response IS NULL AND response_recorded_by_user_id IS NULL AND response_recorded_at IS NULL)
    OR (status = 'REFUND_REQUESTED' AND eligibility_status = 'ELIGIBLE' AND remedy_choice = 'OPERATOR_RESCHEDULE'
      AND target_departure_id IS NOT NULL AND target_schedule_snapshot IS NOT NULL
      AND offered_by_user_id IS NOT NULL AND offered_at IS NOT NULL
      AND participant_response = 'DECLINED' AND response_recorded_by_user_id IS NOT NULL AND response_recorded_at IS NOT NULL)
    OR (status = 'REFUND_REJECTED' AND eligibility_status = 'ELIGIBLE' AND remedy_choice = 'FULL_REFUND'
      AND target_departure_id IS NULL AND target_schedule_snapshot IS NULL
      AND offered_by_user_id IS NULL AND offered_at IS NULL
      AND participant_response IS NULL AND response_recorded_by_user_id IS NULL AND response_recorded_at IS NULL
      AND refund_rejected_at IS NOT NULL)
    OR (status = 'REFUND_REJECTED' AND eligibility_status = 'ELIGIBLE' AND remedy_choice = 'OPERATOR_RESCHEDULE'
      AND target_departure_id IS NOT NULL AND target_schedule_snapshot IS NOT NULL
      AND offered_by_user_id IS NOT NULL AND offered_at IS NOT NULL
      AND participant_response = 'DECLINED' AND response_recorded_by_user_id IS NOT NULL
      AND response_recorded_at IS NOT NULL AND refund_rejected_at IS NOT NULL)
    OR (status = 'RESCHEDULED' AND eligibility_status = 'ELIGIBLE' AND remedy_choice = 'OPERATOR_RESCHEDULE'
      AND target_departure_id IS NOT NULL AND participant_response = 'ACCEPTED'
      AND response_recorded_by_user_id IS NOT NULL AND response_recorded_at IS NOT NULL)
    OR (status = 'REFUNDED' AND eligibility_status = 'ELIGIBLE' AND remedy_choice = 'FULL_REFUND'
      AND target_departure_id IS NULL AND participant_response IS NULL)
    OR (status = 'REFUNDED' AND eligibility_status = 'ELIGIBLE' AND remedy_choice = 'OPERATOR_RESCHEDULE'
      AND target_departure_id IS NOT NULL AND participant_response = 'DECLINED'
      AND response_recorded_by_user_id IS NOT NULL AND response_recorded_at IS NOT NULL)
    OR (status = 'NO_CASH' AND eligibility_status = 'ELIGIBLE' AND remedy_choice = 'FULL_REFUND'
      AND participant_response IS NULL)
    OR (status = 'NO_CASH' AND eligibility_status = 'ELIGIBLE' AND remedy_choice = 'OPERATOR_RESCHEDULE'
      AND target_departure_id IS NOT NULL AND participant_response = 'DECLINED'
      AND response_recorded_by_user_id IS NOT NULL AND response_recorded_at IS NOT NULL)
    OR (status = 'INELIGIBLE' AND eligibility_status = 'INELIGIBLE' AND remedy_choice IS NULL)
    OR (status = 'REVIEW_REQUIRED' AND eligibility_status = 'REVIEW_REQUIRED' AND remedy_choice IS NULL)
  ),
  CONSTRAINT dcp_remedy_event_participant_uq
    UNIQUE (departure_cancellation_event_id, booking_participant_id),
  CONSTRAINT dcp_remedy_identity_uq
    UNIQUE (id, booking_id, booking_participant_id)
);

CREATE INDEX dcp_remedy_booking_participant_idx
  ON departure_cancellation_participant_remedies(booking_id, booking_participant_id, created_at);
CREATE INDEX dcp_remedy_event_status_idx
  ON departure_cancellation_participant_remedies(departure_cancellation_event_id, status);

ALTER TABLE booking_participant_departure_assignments
  ADD COLUMN operator_cancellation_remedy_id UUID;

ALTER TABLE booking_participant_departure_assignments
  DROP CONSTRAINT IF EXISTS booking_participant_departure_assignments_assignment_sequence_check,
  DROP CONSTRAINT booking_participant_departure_assignments_request_ck;

ALTER TABLE booking_participant_departure_assignments
  ALTER COLUMN assignment_sequence TYPE INTEGER USING assignment_sequence::integer,
  ADD CONSTRAINT booking_participant_departure_assignments_sequence_ck
    CHECK (assignment_sequence >= 1),
  ADD CONSTRAINT booking_participant_departure_assignments_provenance_ck CHECK (
    (assignment_sequence = 1 AND reschedule_request_id IS NULL AND operator_cancellation_remedy_id IS NULL)
    OR (assignment_sequence > 1 AND reschedule_request_id IS NOT NULL AND operator_cancellation_remedy_id IS NULL)
    OR (assignment_sequence > 1 AND reschedule_request_id IS NULL AND operator_cancellation_remedy_id IS NOT NULL)
  ),
  ADD CONSTRAINT booking_participant_departure_assignments_operator_remedy_fk
    FOREIGN KEY (operator_cancellation_remedy_id, booking_participant_id, booking_id)
    REFERENCES departure_cancellation_participant_remedies(id, booking_participant_id, booking_id)
    ON DELETE RESTRICT ON UPDATE RESTRICT,
  ADD CONSTRAINT bpda_operator_remedy_identity_uq
    UNIQUE (operator_cancellation_remedy_id, booking_participant_id, booking_id);

ALTER TABLE refunds ADD COLUMN departure_cancellation_remedy_id UUID;
ALTER TABLE refunds
  ADD CONSTRAINT refunds_single_lifecycle_origin_ck CHECK (
    num_nonnulls(booking_cancellation_request_id, departure_cancellation_resolution_id, departure_cancellation_remedy_id) <= 1
  ),
  ADD CONSTRAINT refunds_operator_remedy_requires_participant_ck CHECK (
    departure_cancellation_remedy_id IS NULL OR booking_participant_id IS NOT NULL
  ),
  ADD CONSTRAINT refunds_operator_cancellation_remedy_fk
    FOREIGN KEY (departure_cancellation_remedy_id, booking_id, booking_participant_id)
    REFERENCES departure_cancellation_participant_remedies(id, booking_id, booking_participant_id)
    ON DELETE RESTRICT ON UPDATE RESTRICT;
CREATE UNIQUE INDEX refunds_operator_cancellation_remedy_uq
  ON refunds(departure_cancellation_remedy_id) WHERE departure_cancellation_remedy_id IS NOT NULL;

-- Keep the existing request guard but allow any monotonic assignment sequence
-- and validate normal/operator provenance independently.
CREATE OR REPLACE FUNCTION validate_reschedule_assignment_target() RETURNS trigger
LANGUAGE plpgsql AS $function$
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
  source_assignment_sequence INTEGER;
  source_assignment_status VARCHAR(24);
  source_departure_id UUID;
  source_departure_starts_at TIMESTAMPTZ(6);
  request_target_departure_id UUID;
  request_status VARCHAR(24);
  request_approved_by_user_id UUID;
  request_received_at_value TIMESTAMPTZ(6);
  request_window VARCHAR(24);
  request_days_before_departure INTEGER;
  remedy_status VARCHAR(24);
  remedy_choice VARCHAR(32);
  remedy_target_departure_id UUID;
  remedy_source_assignment_id UUID;
  remedy_event_departure_id UUID;
  participant_status VARCHAR(24);
BEGIN
  IF NEW.assignment_sequence = 1 THEN RETURN NEW; END IF;

  SELECT booking.travel_product_id, booking.price_package_id, booking.meeting_point_id, booking.status
    INTO booking_product_id, booking_package_id, booking_meeting_point_id, booking_status
  FROM bookings booking WHERE booking.id = NEW.booking_id;
  SELECT departure.travel_product_id, departure.price_package_id, departure.status, departure.starts_at,
         departure.booking_opens_at, departure.booking_closes_at
    INTO target_product_id, target_package_id, target_status, target_starts_at,
         target_booking_opens_at, target_booking_closes_at
  FROM departures departure WHERE departure.id = NEW.departure_id;
  SELECT product.status, product.availability_status
    INTO product_status, product_availability_status
  FROM travel_products product WHERE product.id = target_product_id;

  IF NEW.reschedule_request_id IS NOT NULL THEN
    SELECT request.target_departure_id, request.status, request.approved_by_user_id, request.request_received_at
      INTO request_target_departure_id, request_status, request_approved_by_user_id, request_received_at_value
    FROM booking_reschedule_requests request
    WHERE request.id = NEW.reschedule_request_id AND request.booking_id = NEW.booking_id;
    SELECT item.request_window, source.assignment_sequence, source.status, source.departure_id,
           source_departure.starts_at,
           ((source_departure.starts_at AT TIME ZONE 'Asia/Jakarta')::date
            - (request.request_received_at AT TIME ZONE 'Asia/Jakarta')::date)
      INTO request_window, source_assignment_sequence, source_assignment_status, source_departure_id,
         source_departure_starts_at, request_days_before_departure
    FROM booking_reschedule_request_participants item
    JOIN booking_reschedule_requests request ON request.id = item.request_id
    JOIN booking_participant_departure_assignments source ON source.id = item.source_assignment_id
    JOIN departures source_departure ON source_departure.id = source.departure_id
    WHERE item.request_id = NEW.reschedule_request_id
      AND item.booking_id = NEW.booking_id AND item.booking_participant_id = NEW.booking_participant_id
      AND item.status IN ('ELIGIBLE', 'AWAITING_PAYMENT');
    IF NEW.operator_cancellation_remedy_id IS NOT NULL OR request_target_departure_id IS DISTINCT FROM NEW.departure_id
      OR request_status NOT IN ('READY', 'AWAITING_PAYMENT', 'PARTIALLY_EXECUTED')
      OR request_window IS NULL OR request_window = 'REJECTED'
      OR source_assignment_sequence >= NEW.assignment_sequence OR source_assignment_status <> 'RELEASED'
      OR request_received_at_value IS NULL OR source_departure_starts_at IS NULL
      OR request_received_at_value >= source_departure_starts_at OR request_days_before_departure IS NULL
      OR NOT EXISTS (SELECT 1 FROM capacity_allocation_participants membership
        WHERE membership.assignment_id = (SELECT item.source_assignment_id
          FROM booking_reschedule_request_participants item
          WHERE item.request_id = NEW.reschedule_request_id
            AND item.booking_participant_id = NEW.booking_participant_id
            AND item.booking_id = NEW.booking_id)
          AND membership.booking_participant_id = NEW.booking_participant_id AND membership.status = 'RELEASED')
      OR EXISTS (SELECT 1 FROM booking_reschedule_request_participants prior
        WHERE prior.booking_participant_id = NEW.booking_participant_id AND prior.status = 'EXECUTED') THEN
      RAISE EXCEPTION 'normal reschedule assignment provenance or entitlement is invalid';
    END IF;
    IF request_window = 'NORMAL' AND request_days_before_departure NOT BETWEEN 7 AND 14 THEN
      RAISE EXCEPTION 'normal reschedule request must be received on Jakarta calendar H-14 through H-7';
    END IF;
    IF request_window = 'ADMIN_EXCEPTION'
      AND (request_days_before_departure NOT BETWEEN 0 AND 6 OR request_approved_by_user_id IS NULL) THEN
      RAISE EXCEPTION 'Admin exception reschedule requires Jakarta calendar H-6 through H-0 and approval';
    END IF;
  ELSE
    SELECT remedy.status, remedy.remedy_choice, remedy.target_departure_id,
           remedy.source_assignment_id, event.departure_id, participant.status,
           source.assignment_sequence, source.status, source.departure_id
      INTO remedy_status, remedy_choice, remedy_target_departure_id,
           remedy_source_assignment_id, remedy_event_departure_id, participant_status,
           source_assignment_sequence, source_assignment_status, source_departure_id
    FROM departure_cancellation_participant_remedies remedy
    JOIN departure_cancellation_events event ON event.id = remedy.departure_cancellation_event_id
    JOIN booking_participants participant ON participant.id = remedy.booking_participant_id AND participant.booking_id = remedy.booking_id
    JOIN booking_participant_departure_assignments source ON source.id = remedy.source_assignment_id
    WHERE remedy.id = NEW.operator_cancellation_remedy_id
      AND remedy.booking_id = NEW.booking_id AND remedy.booking_participant_id = NEW.booking_participant_id;
    IF NOT FOUND OR remedy_status <> 'RESCHEDULED' OR remedy_choice <> 'OPERATOR_RESCHEDULE'
      OR remedy_target_departure_id IS DISTINCT FROM NEW.departure_id
      OR remedy_source_assignment_id IS NULL OR source_assignment_sequence >= NEW.assignment_sequence
      OR source_assignment_status <> 'RELEASED' OR source_departure_id IS DISTINCT FROM remedy_event_departure_id
      OR remedy_event_departure_id IS NULL OR participant_status <> 'ACTIVE' THEN
      RAISE EXCEPTION 'operator reschedule assignment provenance is invalid';
    END IF;
    IF NOT EXISTS (SELECT 1 FROM capacity_allocation_participants membership
      WHERE membership.assignment_id = remedy_source_assignment_id
        AND membership.booking_participant_id = NEW.booking_participant_id AND membership.status = 'RELEASED') THEN
      RAISE EXCEPTION 'operator reschedule source membership must be released in the same transaction';
    END IF;
  END IF;

  IF booking_status IS DISTINCT FROM 'CONFIRMED'
    OR target_product_id IS DISTINCT FROM booking_product_id OR target_package_id IS DISTINCT FROM booking_package_id
    OR target_status IS DISTINCT FROM 'PUBLISHED' OR product_status IS DISTINCT FROM 'PUBLISHED'
    OR product_availability_status IS DISTINCT FROM 'ON'
    OR target_starts_at IS NULL OR target_starts_at <= clock_timestamp()
    OR target_booking_opens_at IS NULL OR target_booking_opens_at > clock_timestamp()
    OR target_booking_closes_at IS NULL OR target_booking_closes_at <= clock_timestamp()
    OR NOT EXISTS (SELECT 1 FROM departure_meeting_points meeting
      WHERE meeting.departure_id = NEW.departure_id AND meeting.meeting_point_id = booking_meeting_point_id
        AND meeting.travel_product_id = booking_product_id
        AND meeting.price_package_id IS NOT DISTINCT FROM booking_package_id) THEN
    RAISE EXCEPTION 'participant assignment target violates Booking, Trip, package, Meeting Point, publication, or booking-window rules';
  END IF;
  RETURN NEW;
END;
$function$;

CREATE OR REPLACE FUNCTION validate_reschedule_request_participant_execution() RETURNS trigger
LANGUAGE plpgsql AS $function$
DECLARE
  request_target_departure_id UUID;
  target_assignment_departure_id UUID;
  target_assignment_request_id UUID;
BEGIN
  IF NEW.status <> 'EXECUTED' THEN RETURN NEW; END IF;
  SELECT request.target_departure_id INTO request_target_departure_id
  FROM booking_reschedule_requests request
  WHERE request.id = NEW.request_id AND request.booking_id = NEW.booking_id;
  SELECT departure_id, reschedule_request_id
    INTO target_assignment_departure_id, target_assignment_request_id
  FROM booking_participant_departure_assignments
  WHERE id = NEW.target_assignment_id AND booking_participant_id = NEW.booking_participant_id
    AND booking_id = NEW.booking_id;
  IF target_assignment_departure_id IS DISTINCT FROM request_target_departure_id
    OR target_assignment_request_id IS DISTINCT FROM NEW.request_id THEN
    RAISE EXCEPTION 'executed normal reschedule participant must reference its request target assignment';
  END IF;
  RETURN NEW;
END;
$function$;

CREATE OR REPLACE FUNCTION protect_participant_departure_assignment_identity() RETURNS trigger
LANGUAGE plpgsql AS $function$
BEGIN
  IF TG_OP = 'DELETE' THEN RAISE EXCEPTION 'participant Departure assignment history is append-only'; END IF;
  IF NEW.id <> OLD.id OR NEW.booking_id <> OLD.booking_id
    OR NEW.booking_participant_id <> OLD.booking_participant_id OR NEW.departure_id <> OLD.departure_id
    OR NEW.assignment_sequence <> OLD.assignment_sequence OR NEW.balance_due_at IS DISTINCT FROM OLD.balance_due_at
    OR NEW.reschedule_request_id IS DISTINCT FROM OLD.reschedule_request_id
    OR NEW.operator_cancellation_remedy_id IS DISTINCT FROM OLD.operator_cancellation_remedy_id
    OR NEW.assigned_at <> OLD.assigned_at THEN
    RAISE EXCEPTION 'participant Departure assignment identity is immutable';
  END IF;
  IF OLD.status = 'RELEASED' AND (NEW.status <> 'RELEASED' OR NEW.released_at IS DISTINCT FROM OLD.released_at) THEN
    RAISE EXCEPTION 'released participant Departure assignment cannot be reactivated or rewritten';
  END IF;
  IF OLD.status = 'ACTIVE' AND NEW.status = 'RELEASED' AND NEW.released_at IS NULL THEN
    RAISE EXCEPTION 'released participant Departure assignment requires released_at';
  END IF;
  RETURN NEW;
END;
$function$;

CREATE FUNCTION validate_departure_cancellation_participant_remedy() RETURNS trigger
LANGUAGE plpgsql AS $function$
DECLARE
  event_departure_id UUID;
  participant_status VARCHAR(24);
  source_departure_id UUID;
  source_status VARCHAR(24);
  active_assignment_id UUID;
BEGIN
  IF TG_OP = 'INSERT' THEN
    SELECT event.departure_id, participant.status, assignment.departure_id, assignment.status
      INTO event_departure_id, participant_status, source_departure_id, source_status
    FROM departure_cancellation_events event
    JOIN booking_participants participant
      ON participant.id = NEW.booking_participant_id AND participant.booking_id = NEW.booking_id
    JOIN booking_participant_departure_assignments assignment
      ON assignment.id = NEW.source_assignment_id
     AND assignment.booking_participant_id = NEW.booking_participant_id
     AND assignment.booking_id = NEW.booking_id
    WHERE event.id = NEW.departure_cancellation_event_id;
    IF NOT FOUND OR event_departure_id IS DISTINCT FROM source_departure_id THEN
      RAISE EXCEPTION 'participant remedy source assignment must belong to the cancelled Departure';
    END IF;
    IF NEW.eligibility_status = 'ELIGIBLE'
      AND (participant_status IS DISTINCT FROM 'ACTIVE' OR source_status IS DISTINCT FROM 'ACTIVE') THEN
      RAISE EXCEPTION 'only ACTIVE participant with active source assignment can be eligible';
    END IF;
    IF NEW.eligibility_status = 'INELIGIBLE' AND participant_status IS DISTINCT FROM 'FORFEITED' THEN
      RAISE EXCEPTION 'INELIGIBLE remedy requires FORFEITED participant';
    END IF;
    IF NEW.eligibility_status = 'REVIEW_REQUIRED' AND participant_status IS DISTINCT FROM 'CANCELLED' THEN
      RAISE EXCEPTION 'REVIEW_REQUIRED remedy requires CANCELLED participant';
    END IF;
    RETURN NEW;
  END IF;

  IF TG_OP = 'DELETE' THEN
    RAISE EXCEPTION 'Departure cancellation remedy history is append-only';
  END IF;
  IF NEW.id <> OLD.id OR NEW.departure_cancellation_event_id <> OLD.departure_cancellation_event_id
    OR NEW.booking_id <> OLD.booking_id OR NEW.booking_participant_id <> OLD.booking_participant_id
    OR NEW.source_assignment_id <> OLD.source_assignment_id OR NEW.eligibility_status <> OLD.eligibility_status
    OR NEW.created_at <> OLD.created_at THEN
    RAISE EXCEPTION 'Departure cancellation remedy identity is immutable';
  END IF;
  IF OLD.status IN ('RESCHEDULED', 'REFUNDED', 'NO_CASH', 'INELIGIBLE') AND NEW.status <> OLD.status THEN
    RAISE EXCEPTION 'terminal Departure cancellation remedy cannot be reopened';
  END IF;
  IF OLD.target_departure_id IS NOT NULL AND (NEW.target_departure_id IS DISTINCT FROM OLD.target_departure_id
    OR NEW.target_schedule_snapshot IS DISTINCT FROM OLD.target_schedule_snapshot
    OR NEW.offered_by_user_id IS DISTINCT FROM OLD.offered_by_user_id
    OR NEW.offered_at IS DISTINCT FROM OLD.offered_at) THEN
    RAISE EXCEPTION 'operator replacement offer is immutable once issued';
  END IF;
  IF OLD.participant_response IS NOT NULL AND (NEW.participant_response IS DISTINCT FROM OLD.participant_response
    OR NEW.response_recorded_by_user_id IS DISTINCT FROM OLD.response_recorded_by_user_id
    OR NEW.response_recorded_at IS DISTINCT FROM OLD.response_recorded_at) THEN
    RAISE EXCEPTION 'participant remedy response is immutable once recorded';
  END IF;
  IF NOT (
    (OLD.status = 'PENDING' AND NEW.status IN ('OFFERED', 'REFUND_REQUESTED', 'NO_CASH', 'INELIGIBLE', 'REVIEW_REQUIRED'))
    OR (OLD.status = 'OFFERED' AND NEW.status IN ('REFUND_REQUESTED', 'RESCHEDULED', 'NO_CASH'))
    OR (OLD.status = 'REFUND_REQUESTED' AND NEW.status IN ('REFUND_REJECTED', 'REFUNDED', 'NO_CASH'))
    OR (OLD.status = NEW.status)
  ) THEN
    RAISE EXCEPTION 'invalid Departure cancellation remedy state transition';
  END IF;
  NEW.updated_at := clock_timestamp();
  RETURN NEW;
END;
$function$;

CREATE TRIGGER departure_cancellation_participant_remedies_guard
  BEFORE INSERT OR UPDATE OR DELETE ON departure_cancellation_participant_remedies
  FOR EACH ROW EXECUTE FUNCTION validate_departure_cancellation_participant_remedy();

CREATE FUNCTION validate_departure_cancellation_remedy_completion() RETURNS trigger
LANGUAGE plpgsql AS $function$
DECLARE
  remedy_id UUID;
  remedy_status VARCHAR(24);
BEGIN
  IF TG_TABLE_NAME = 'departure_cancellation_participant_remedies' THEN
    remedy_id := NEW.id;
  ELSE
    remedy_id := COALESCE(NEW.departure_cancellation_remedy_id, OLD.departure_cancellation_remedy_id);
  END IF;
  IF remedy_id IS NULL THEN RETURN NULL; END IF;
  SELECT status INTO remedy_status
  FROM departure_cancellation_participant_remedies WHERE id = remedy_id;
  IF remedy_status = 'RESCHEDULED' AND NOT EXISTS (
    SELECT 1 FROM booking_participant_departure_assignments assignment
    WHERE assignment.operator_cancellation_remedy_id = remedy_id
  ) THEN
    RAISE EXCEPTION 'RESCHEDULED remedy requires its operator assignment';
  END IF;
  IF remedy_status IN ('REFUND_REQUESTED', 'REFUND_REJECTED', 'REFUNDED') AND NOT EXISTS (
    SELECT 1 FROM refunds refund WHERE refund.departure_cancellation_remedy_id = remedy_id
  ) THEN
    RAISE EXCEPTION 'refund remedy state requires its linked Refund';
  END IF;
  IF remedy_status = 'REFUNDED' AND NOT EXISTS (
    SELECT 1 FROM refunds refund WHERE refund.departure_cancellation_remedy_id = remedy_id AND refund.status = 'PAID'
  ) THEN
    RAISE EXCEPTION 'REFUNDED remedy requires completed Refund payout';
  END IF;
  RETURN NULL;
END;
$function$;

CREATE CONSTRAINT TRIGGER departure_cancellation_remedy_completion_guard
  AFTER INSERT OR UPDATE ON departure_cancellation_participant_remedies
  DEFERRABLE INITIALLY DEFERRED FOR EACH ROW
  EXECUTE FUNCTION validate_departure_cancellation_remedy_completion();
CREATE CONSTRAINT TRIGGER refund_operator_remedy_completion_guard
  AFTER INSERT OR UPDATE ON refunds
  DEFERRABLE INITIALLY DEFERRED FOR EACH ROW
  EXECUTE FUNCTION validate_departure_cancellation_remedy_completion();

CREATE FUNCTION validate_operator_cancellation_refund_origin() RETURNS trigger
LANGUAGE plpgsql AS $function$
DECLARE
  remedy_status VARCHAR(24);
  remedy_choice VARCHAR(32);
  remedy_participant_id UUID;
  remedy_booking_id UUID;
  participant_status VARCHAR(24);
BEGIN
  IF NEW.departure_cancellation_remedy_id IS NULL THEN RETURN NEW; END IF;
  IF NEW.status = 'REJECTED' THEN
    RAISE EXCEPTION 'operator cancellation FULL_REFUND entitlement cannot be rejected';
  END IF;
  SELECT remedy.status, remedy.remedy_choice, remedy.booking_participant_id, remedy.booking_id, participant.status
    INTO remedy_status, remedy_choice, remedy_participant_id, remedy_booking_id, participant_status
  FROM departure_cancellation_participant_remedies remedy
  JOIN booking_participants participant ON participant.id = remedy.booking_participant_id AND participant.booking_id = remedy.booking_id
  WHERE remedy.id = NEW.departure_cancellation_remedy_id;
  IF NOT FOUND OR remedy_status <> 'REFUND_REQUESTED' OR NEW.booking_id IS DISTINCT FROM remedy_booking_id
    OR NEW.booking_participant_id IS DISTINCT FROM remedy_participant_id
    OR remedy_choice NOT IN ('FULL_REFUND', 'OPERATOR_RESCHEDULE')
    OR participant_status IS DISTINCT FROM 'CANCELLED' THEN
    RAISE EXCEPTION 'operator refund must match a requested participant remedy and cancelled participant';
  END IF;
  RETURN NEW;
END;
$function$;
CREATE TRIGGER refunds_operator_cancellation_remedy_guard
  BEFORE INSERT OR UPDATE OF booking_id, booking_participant_id, departure_cancellation_remedy_id, status
  ON refunds FOR EACH ROW EXECUTE FUNCTION validate_operator_cancellation_refund_origin();

COMMIT;
