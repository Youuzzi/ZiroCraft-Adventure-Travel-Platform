-- Introduce participant-scoped Departure assignments and cohort capacity membership.
-- This migration is additive. It refuses to infer inconsistent legacy capacity or payment state.
DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM bookings b
    WHERE b.participant_count <> (
      SELECT count(*) FROM booking_participants p WHERE p.booking_id = b.id
    )
  ) THEN
    RAISE EXCEPTION 'participant cohort migration blocked: Booking participant_count does not match participant rows';
  END IF;

  IF EXISTS (
    SELECT 1 FROM capacity_allocations a
    JOIN bookings b ON b.id = a.booking_id
    WHERE a.status = 'ACTIVE' AND a.departure_id <> b.departure_id
  ) THEN
    RAISE EXCEPTION 'participant cohort migration blocked: active legacy allocation does not match immutable checkout Departure';
  END IF;

  IF EXISTS (
    SELECT 1 FROM capacity_allocations a
    JOIN bookings b ON b.id = a.booking_id
    JOIN departures d ON d.id = a.departure_id
    WHERE a.status = 'ACTIVE'
      AND a.capacity_units <> CASE WHEN d.capacity_unit = 'PARTICIPANT' THEN a.participant_count ELSE 1 END
  ) THEN
    RAISE EXCEPTION 'participant cohort migration blocked: active legacy allocation units require reconciliation';
  END IF;

  IF EXISTS (
    SELECT 1 FROM bookings b
    LEFT JOIN payment_obligations o ON o.booking_id = b.id
    WHERE b.status IN ('PENDING_PAYMENT', 'CONFIRMED')
      AND o.payment_plan = 'DEPOSIT_AND_BALANCE'
      AND o.balance_due_at IS NULL
  ) THEN
    RAISE EXCEPTION 'participant cohort migration blocked: DEPOSIT booking has no authoritative legacy balance deadline';
  END IF;

  IF EXISTS (
    SELECT 1 FROM booking_participants p
    JOIN capacity_allocations a ON a.booking_id = p.booking_id AND a.status = 'ACTIVE'
    WHERE p.status IN ('CANCELLED', 'FORFEITED')
  ) THEN
    RAISE EXCEPTION 'participant cohort migration blocked: legacy CANCELLED/FORFEITED participant still occupies an active allocation; reconcile capacity before retry';
  END IF;

  IF EXISTS (
    SELECT 1 FROM capacity_allocations a
    JOIN bookings b ON b.id = a.booking_id
    WHERE a.status = 'ACTIVE' AND a.participant_count <> b.participant_count
  ) THEN
    RAISE EXCEPTION 'participant cohort migration blocked: active allocation participant_count does not match Booking snapshot';
  END IF;

  IF EXISTS (
    SELECT 1 FROM departures d
    WHERE d.capacity_allocated <> COALESCE((
      SELECT sum(a.capacity_units) FROM capacity_allocations a
      WHERE a.departure_id = d.id AND a.status = 'ACTIVE'
    ), 0)
  ) THEN
    RAISE EXCEPTION 'participant cohort migration blocked: Departure capacity counter does not reconcile to active allocations';
  END IF;

  IF EXISTS (
    SELECT 1 FROM bookings b
    WHERE b.status = 'CONFIRMED'
      AND EXISTS (SELECT 1 FROM booking_participants p WHERE p.booking_id = b.id)
      AND NOT EXISTS (
        SELECT 1 FROM capacity_allocations a
        WHERE a.booking_id = b.id AND a.departure_id = b.departure_id AND a.status = 'ACTIVE'
      )
  ) THEN
    RAISE EXCEPTION 'participant cohort migration blocked: confirmed Booking has no active original Departure allocation';
  END IF;
END;
$$;

CREATE TABLE booking_reschedule_requests (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  booking_id UUID NOT NULL REFERENCES bookings(id) ON DELETE RESTRICT ON UPDATE RESTRICT,
  request_reference VARCHAR(40) NOT NULL UNIQUE,
  scope_type VARCHAR(24) NOT NULL CHECK (scope_type = 'PARTICIPANTS'),
  channel VARCHAR(24) NOT NULL CHECK (channel = 'WHATSAPP'),
  request_received_at TIMESTAMPTZ(6) NOT NULL,
  requester_verified_at TIMESTAMPTZ(6) NOT NULL,
  requester_verification_method VARCHAR(32) NOT NULL DEFAULT 'ADMIN_VERIFIED' CHECK (requester_verification_method = 'ADMIN_VERIFIED'),
  recorded_at TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  target_departure_id UUID NOT NULL REFERENCES departures(id) ON DELETE RESTRICT ON UPDATE RESTRICT,
  status VARCHAR(24) NOT NULL CHECK (status IN ('READY', 'AWAITING_PAYMENT', 'EXECUTED', 'PARTIALLY_EXECUTED', 'REJECTED', 'CANCELLED')),
  reason TEXT NOT NULL CHECK (length(trim(reason)) > 0),
  created_by_user_id UUID NOT NULL REFERENCES users(id) ON DELETE RESTRICT ON UPDATE RESTRICT,
  approved_by_user_id UUID REFERENCES users(id) ON DELETE RESTRICT ON UPDATE RESTRICT,
  approval_reason TEXT,
  approved_at TIMESTAMPTZ(6),
  created_at TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT booking_reschedule_request_approval_pair_ck
    CHECK ((approved_by_user_id IS NULL AND approval_reason IS NULL AND approved_at IS NULL)
      OR (approved_by_user_id IS NOT NULL AND approval_reason IS NOT NULL
        AND length(btrim(approval_reason)) >= 8 AND approved_at IS NOT NULL))
);

CREATE INDEX booking_reschedule_requests_booking_created_idx
  ON booking_reschedule_requests(booking_id, created_at DESC);
CREATE INDEX booking_reschedule_requests_target_status_idx
  ON booking_reschedule_requests(target_departure_id, status);

ALTER TABLE capacity_allocations
  ADD CONSTRAINT capacity_allocations_id_booking_uq UNIQUE (id, booking_id);

CREATE UNIQUE INDEX capacity_allocations_active_booking_departure_uq
  ON capacity_allocations(booking_id, departure_id)
  WHERE status = 'ACTIVE';

CREATE TABLE booking_participant_departure_assignments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  booking_id UUID NOT NULL,
  booking_participant_id UUID NOT NULL,
  departure_id UUID NOT NULL REFERENCES departures(id) ON DELETE RESTRICT ON UPDATE RESTRICT,
  assignment_sequence SMALLINT NOT NULL CHECK (assignment_sequence IN (1, 2)),
  status VARCHAR(24) NOT NULL CHECK (status IN ('ACTIVE', 'RELEASED')),
  balance_due_at TIMESTAMPTZ(6),
  reschedule_request_id UUID REFERENCES booking_reschedule_requests(id) ON DELETE RESTRICT ON UPDATE RESTRICT,
  assigned_at TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  released_at TIMESTAMPTZ(6),
  CONSTRAINT booking_participant_departure_assignments_participant_fk
    FOREIGN KEY (booking_participant_id, booking_id)
    REFERENCES booking_participants(id, booking_id) ON DELETE RESTRICT ON UPDATE RESTRICT,
  CONSTRAINT booking_participant_departure_assignments_request_ck
    CHECK ((assignment_sequence = 1 AND reschedule_request_id IS NULL) OR
           (assignment_sequence = 2 AND reschedule_request_id IS NOT NULL)),
  CONSTRAINT booking_participant_departure_assignments_status_ck
    CHECK ((status = 'ACTIVE' AND released_at IS NULL) OR (status = 'RELEASED' AND released_at IS NOT NULL)),
  CONSTRAINT booking_participant_departure_assignments_identity_uq
    UNIQUE (id, booking_participant_id, booking_id),
  CONSTRAINT booking_participant_departure_assignments_sequence_uq
    UNIQUE (booking_participant_id, assignment_sequence)
);

CREATE UNIQUE INDEX booking_participant_departure_assignments_active_participant_uq
  ON booking_participant_departure_assignments(booking_participant_id)
  WHERE status = 'ACTIVE';
CREATE INDEX booking_participant_departure_assignments_departure_status_idx
  ON booking_participant_departure_assignments(departure_id, status);
CREATE INDEX booking_participant_departure_assignments_booking_idx
  ON booking_participant_departure_assignments(booking_id, booking_participant_id);

ALTER TABLE booking_reschedule_requests
  ADD CONSTRAINT booking_reschedule_requests_id_booking_uq UNIQUE (id, booking_id);

CREATE TABLE booking_reschedule_request_participants (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  request_id UUID NOT NULL,
  booking_id UUID NOT NULL,
  booking_participant_id UUID NOT NULL,
  source_assignment_id UUID NOT NULL,
  target_assignment_id UUID,
  request_window VARCHAR(24) NOT NULL CHECK (request_window IN ('NORMAL', 'ADMIN_EXCEPTION')),
  status VARCHAR(24) NOT NULL CHECK (status IN ('ELIGIBLE', 'AWAITING_PAYMENT', 'BLOCKED', 'EXECUTED')),
  blocked_reason VARCHAR(64),
  remaining_amount NUMERIC(14,2) NOT NULL DEFAULT 0 CHECK (remaining_amount >= 0),
  executed_at TIMESTAMPTZ(6),
  created_at TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT booking_reschedule_request_participants_request_fk
    FOREIGN KEY (request_id, booking_id)
    REFERENCES booking_reschedule_requests(id, booking_id) ON DELETE RESTRICT ON UPDATE RESTRICT,
  CONSTRAINT booking_reschedule_request_participants_participant_fk
    FOREIGN KEY (booking_participant_id, booking_id)
    REFERENCES booking_participants(id, booking_id) ON DELETE RESTRICT ON UPDATE RESTRICT,
  CONSTRAINT booking_reschedule_request_participants_source_assignment_fk
    FOREIGN KEY (source_assignment_id, booking_participant_id, booking_id)
    REFERENCES booking_participant_departure_assignments(id, booking_participant_id, booking_id)
    ON DELETE RESTRICT ON UPDATE RESTRICT,
  CONSTRAINT booking_reschedule_request_participants_execution_ck
    CHECK ((status = 'EXECUTED' AND target_assignment_id IS NOT NULL AND executed_at IS NOT NULL)
      OR (status <> 'EXECUTED' AND target_assignment_id IS NULL AND executed_at IS NULL)),
  CONSTRAINT booking_reschedule_request_participants_target_assignment_fk
    FOREIGN KEY (target_assignment_id, booking_participant_id, booking_id)
    REFERENCES booking_participant_departure_assignments(id, booking_participant_id, booking_id)
    ON DELETE RESTRICT ON UPDATE RESTRICT,
  CONSTRAINT booking_reschedule_request_participants_execution_ck
    CHECK ((status = 'EXECUTED' AND target_assignment_id IS NOT NULL AND executed_at IS NOT NULL)
        OR (status <> 'EXECUTED' AND target_assignment_id IS NULL AND executed_at IS NULL)),
  CONSTRAINT booking_reschedule_request_participants_request_participant_uq
    UNIQUE (request_id, booking_participant_id)
);

CREATE INDEX booking_reschedule_request_participants_status_idx
  ON booking_reschedule_request_participants(request_id, status);
CREATE UNIQUE INDEX booking_reschedule_request_participants_active_participant_uq
  ON booking_reschedule_request_participants(booking_participant_id)
  WHERE status IN ('ELIGIBLE', 'AWAITING_PAYMENT');
CREATE INDEX booking_reschedule_request_participants_participant_idx
  ON booking_reschedule_request_participants(booking_participant_id, created_at DESC);

CREATE TABLE capacity_allocation_participants (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  capacity_allocation_id UUID NOT NULL,
  booking_id UUID NOT NULL,
  booking_participant_id UUID NOT NULL,
  assignment_id UUID NOT NULL,
  status VARCHAR(24) NOT NULL CHECK (status IN ('ACTIVE', 'RELEASED')),
  allocated_at TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  released_at TIMESTAMPTZ(6),
  CONSTRAINT capacity_allocation_participants_allocation_fk
    FOREIGN KEY (capacity_allocation_id, booking_id)
    REFERENCES capacity_allocations(id, booking_id) ON DELETE RESTRICT ON UPDATE RESTRICT,
  CONSTRAINT capacity_allocation_participants_participant_fk
    FOREIGN KEY (booking_participant_id, booking_id)
    REFERENCES booking_participants(id, booking_id) ON DELETE RESTRICT ON UPDATE RESTRICT,
  CONSTRAINT capacity_allocation_participants_assignment_fk
    FOREIGN KEY (assignment_id, booking_participant_id, booking_id)
    REFERENCES booking_participant_departure_assignments(id, booking_participant_id, booking_id)
    ON DELETE RESTRICT ON UPDATE RESTRICT,
  CONSTRAINT capacity_allocation_participants_status_ck
    CHECK ((status = 'ACTIVE' AND released_at IS NULL) OR (status = 'RELEASED' AND released_at IS NOT NULL)),
  CONSTRAINT capacity_allocation_participants_allocation_participant_uq
    UNIQUE (capacity_allocation_id, booking_participant_id)
);

CREATE UNIQUE INDEX capacity_allocation_participants_active_participant_uq
  ON capacity_allocation_participants(booking_participant_id)
  WHERE status = 'ACTIVE';
CREATE INDEX capacity_allocation_participants_allocation_status_idx
  ON capacity_allocation_participants(capacity_allocation_id, status);

-- Preserve the original checkout Departure and create one sequence-1 assignment per participant.
INSERT INTO booking_participant_departure_assignments (
  booking_id, booking_participant_id, departure_id, assignment_sequence, status,
  balance_due_at, assigned_at, released_at
)
SELECT
  p.booking_id,
  p.id,
  b.departure_id,
  1,
  CASE WHEN EXISTS (
    SELECT 1 FROM capacity_allocations a
    WHERE a.booking_id = b.id AND a.departure_id = b.departure_id AND a.status = 'ACTIVE'
  ) THEN 'ACTIVE' ELSE 'RELEASED' END,
  CASE WHEN o.payment_plan = 'DEPOSIT_AND_BALANCE' THEN o.balance_due_at ELSE NULL END,
  p.created_at,
  CASE WHEN EXISTS (
    SELECT 1 FROM capacity_allocations a
    WHERE a.booking_id = b.id AND a.departure_id = b.departure_id AND a.status = 'ACTIVE'
  ) THEN NULL ELSE COALESCE(p.updated_at, clock_timestamp()) END
FROM booking_participants p
JOIN bookings b ON b.id = p.booking_id
LEFT JOIN payment_obligations o ON o.booking_id = b.id;

-- Existing cancelled participants retain their held slot; only an already-released
-- allocation yields a RELEASED membership. FORFEITED legacy rows are blocked above.
INSERT INTO capacity_allocation_participants (
  capacity_allocation_id, booking_id, booking_participant_id, assignment_id,
  status, allocated_at, released_at
)
SELECT
  a.id,
  a.booking_id,
  p.id,
  assignment.id,
  CASE WHEN a.status = 'ACTIVE' THEN 'ACTIVE' ELSE 'RELEASED' END,
  a.allocated_at,
  CASE WHEN a.status = 'ACTIVE' THEN NULL ELSE COALESCE(a.released_at, p.updated_at, clock_timestamp()) END
FROM capacity_allocations a
JOIN booking_participants p ON p.booking_id = a.booking_id
JOIN booking_participant_departure_assignments assignment
  ON assignment.booking_participant_id = p.id
 AND assignment.booking_id = p.booking_id
 AND assignment.departure_id = a.departure_id
 AND assignment.assignment_sequence = 1;

-- A released allocation no longer holds any capacity; participant_count remains the historical snapshot.
UPDATE capacity_allocations
SET capacity_units = 0, released_at = COALESCE(released_at, allocated_at, clock_timestamp())
WHERE status = 'RELEASED' AND (capacity_units <> 0 OR released_at IS NULL);

ALTER TABLE capacity_allocations
  ADD CONSTRAINT capacity_allocations_participant_count_positive_ck CHECK (participant_count > 0),
  ADD CONSTRAINT capacity_allocations_capacity_units_nonnegative_ck CHECK (capacity_units >= 0),
  ADD CONSTRAINT capacity_allocations_status_capacity_units_ck
    CHECK ((status <> 'ACTIVE' OR capacity_units > 0) AND (status <> 'RELEASED' OR capacity_units = 0)),
  ADD CONSTRAINT capacity_allocations_status_released_at_ck
    CHECK ((status = 'ACTIVE' AND released_at IS NULL) OR (status = 'RELEASED' AND released_at IS NOT NULL) OR status NOT IN ('ACTIVE', 'RELEASED'));

DO $function$
BEGIN
  IF EXISTS (
    SELECT 1 FROM capacity_allocations allocation
    JOIN departures departure ON departure.id = allocation.departure_id
    WHERE allocation.status = 'ACTIVE'
      AND (
        NOT EXISTS (SELECT 1 FROM capacity_allocation_participants member
          WHERE member.capacity_allocation_id = allocation.id AND member.status = 'ACTIVE')
        OR allocation.participant_count <> (
          SELECT count(*) FROM capacity_allocation_participants member
          WHERE member.capacity_allocation_id = allocation.id AND member.status = 'ACTIVE'
        )
        OR (departure.capacity_unit = 'PARTICIPANT' AND allocation.capacity_units <> (
          SELECT count(*) FROM capacity_allocation_participants member
          WHERE member.capacity_allocation_id = allocation.id AND member.status = 'ACTIVE'
        ))
        OR (departure.capacity_unit = 'GROUP' AND allocation.capacity_units <> 1)
      )
  ) THEN
    RAISE EXCEPTION 'participant cohort migration blocked: active allocation units do not reconcile to active membership';
  END IF;
END;
$function$;

CREATE FUNCTION validate_capacity_allocation_participant_assignment() RETURNS trigger
LANGUAGE plpgsql
AS $function$
DECLARE
  allocation_booking_id UUID;
  allocation_departure_id UUID;
  assignment_booking_id UUID;
  assignment_participant_id UUID;
  assignment_departure_id UUID;
  assignment_status VARCHAR(24);
  allocation_status VARCHAR(24);
BEGIN
  SELECT booking_id, departure_id, status
    INTO allocation_booking_id, allocation_departure_id, allocation_status
  FROM capacity_allocations WHERE id = NEW.capacity_allocation_id;
  SELECT booking_id, booking_participant_id, departure_id, status
    INTO assignment_booking_id, assignment_participant_id, assignment_departure_id, assignment_status
  FROM booking_participant_departure_assignments WHERE id = NEW.assignment_id;

  IF allocation_booking_id IS NULL OR assignment_booking_id IS NULL
    OR NEW.booking_id <> allocation_booking_id
    OR NEW.booking_id <> assignment_booking_id
    OR NEW.booking_participant_id <> assignment_participant_id
    OR allocation_departure_id <> assignment_departure_id THEN
    RAISE EXCEPTION 'capacity membership must match its Booking, participant, assignment, and Departure';
  END IF;
  IF NEW.status = 'ACTIVE' AND (allocation_status <> 'ACTIVE' OR assignment_status <> 'ACTIVE') THEN
    RAISE EXCEPTION 'active capacity membership requires active allocation and assignment';
  END IF;
  RETURN NEW;
END;
$function$;

CREATE TRIGGER capacity_allocation_participants_assignment_guard
  BEFORE INSERT OR UPDATE ON capacity_allocation_participants
  FOR EACH ROW EXECUTE FUNCTION validate_capacity_allocation_participant_assignment();

CREATE FUNCTION validate_reschedule_assignment_target() RETURNS trigger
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
BEGIN
  IF NEW.assignment_sequence <> 2 THEN
    RETURN NEW;
  END IF;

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
  SELECT request_participant.request_window, source.assignment_sequence, source.status, source_departure.starts_at
    INTO request_window, source_assignment_sequence, source_assignment_status, source_departure_starts_at
  FROM booking_reschedule_request_participants request_participant
  JOIN booking_participant_departure_assignments source
    ON source.id = request_participant.source_assignment_id
  JOIN departures source_departure ON source_departure.id = source.departure_id
  WHERE request_participant.request_id = NEW.reschedule_request_id
    AND request_participant.booking_participant_id = NEW.booking_participant_id
    AND request_participant.booking_id = NEW.booking_id
    AND request_participant.status IN ('ELIGIBLE', 'AWAITING_PAYMENT');

  IF booking_status IS DISTINCT FROM 'CONFIRMED' OR request_target_departure_id IS DISTINCT FROM NEW.departure_id
    OR request_status IS NULL OR request_status NOT IN ('READY', 'AWAITING_PAYMENT', 'PARTIALLY_EXECUTED')
    OR source_assignment_sequence IS DISTINCT FROM 1 OR source_assignment_status IS DISTINCT FROM 'ACTIVE'
    OR request_window IS NULL
    OR target_product_id IS DISTINCT FROM booking_product_id
    OR target_package_id IS DISTINCT FROM booking_package_id
    OR target_status IS DISTINCT FROM 'PUBLISHED' OR product_status IS DISTINCT FROM 'PUBLISHED' OR product_availability_status IS DISTINCT FROM 'ON'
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

  IF request_window = 'ADMIN_EXCEPTION' AND request_approved_by_user_id IS NULL THEN
    RAISE EXCEPTION 'Admin exception reschedule assignment requires approval';
  END IF;
  IF request_window = 'NORMAL' AND request_received_at_value > source_departure_starts_at - INTERVAL '7 days' THEN
    RAISE EXCEPTION 'normal reschedule request was received after H-7';
  END IF;
  IF request_window = 'ADMIN_EXCEPTION' AND request_received_at_value <= source_departure_starts_at - INTERVAL '7 days' THEN
    RAISE EXCEPTION 'Admin exception classification does not match request receipt time';
  END IF;
  RETURN NEW;
END;
$function$;

CREATE TRIGGER booking_participant_departure_assignments_reschedule_target_guard
  BEFORE INSERT ON booking_participant_departure_assignments
  FOR EACH ROW EXECUTE FUNCTION validate_reschedule_assignment_target();

CREATE FUNCTION validate_reschedule_request_participant_execution() RETURNS trigger
LANGUAGE plpgsql
AS $function$
DECLARE
  request_target_departure_id UUID;
  target_assignment_departure_id UUID;
  target_assignment_request_id UUID;
  target_assignment_sequence SMALLINT;
BEGIN
  IF NEW.status <> 'EXECUTED' THEN
    RETURN NEW;
  END IF;
  SELECT request.target_departure_id INTO request_target_departure_id
  FROM booking_reschedule_requests request WHERE request.id = NEW.request_id AND request.booking_id = NEW.booking_id;
  SELECT departure_id, reschedule_request_id, assignment_sequence
    INTO target_assignment_departure_id, target_assignment_request_id, target_assignment_sequence
  FROM booking_participant_departure_assignments
  WHERE id = NEW.target_assignment_id
    AND booking_participant_id = NEW.booking_participant_id
    AND booking_id = NEW.booking_id;
  IF target_assignment_departure_id IS DISTINCT FROM request_target_departure_id
    OR target_assignment_request_id IS DISTINCT FROM NEW.request_id
    OR target_assignment_sequence <> 2 THEN
    RAISE EXCEPTION 'executed reschedule participant must reference its request target assignment';
  END IF;
  RETURN NEW;
END;
$function$;

CREATE TRIGGER booking_reschedule_request_participants_execution_guard
  BEFORE INSERT OR UPDATE ON booking_reschedule_request_participants
  FOR EACH ROW EXECUTE FUNCTION validate_reschedule_request_participant_execution();

CREATE FUNCTION protect_capacity_allocation_identity() RETURNS trigger
LANGUAGE plpgsql
AS $function$
BEGIN
  IF TG_OP = 'DELETE' THEN
    RAISE EXCEPTION 'capacity allocation history is append-only';
  END IF;
  IF NEW.id <> OLD.id OR NEW.booking_id <> OLD.booking_id OR NEW.departure_id <> OLD.departure_id
    OR NEW.allocation_sequence <> OLD.allocation_sequence OR NEW.participant_count <> OLD.participant_count
    OR NEW.allocated_at <> OLD.allocated_at THEN
    RAISE EXCEPTION 'capacity allocation identity is immutable';
  END IF;
  IF OLD.status = 'RELEASED' AND (NEW.status <> 'RELEASED' OR NEW.capacity_units <> 0
    OR NEW.released_at IS DISTINCT FROM OLD.released_at) THEN
    RAISE EXCEPTION 'released capacity allocation cannot be reactivated or rewritten';
  END IF;
  IF OLD.status = 'ACTIVE' AND NEW.status = 'RELEASED' AND (NEW.capacity_units <> 0 OR NEW.released_at IS NULL) THEN
    RAISE EXCEPTION 'released capacity allocation must clear held units and set released_at';
  END IF;
  RETURN NEW;
END;
$function$;

CREATE TRIGGER capacity_allocations_identity_guard
  BEFORE UPDATE OR DELETE ON capacity_allocations
  FOR EACH ROW EXECUTE FUNCTION protect_capacity_allocation_identity();

CREATE FUNCTION protect_participant_departure_assignment_identity() RETURNS trigger
LANGUAGE plpgsql
AS $function$
BEGIN
  IF TG_OP = 'DELETE' THEN
    RAISE EXCEPTION 'participant Departure assignment history is append-only';
  END IF;
  IF NEW.id <> OLD.id OR NEW.booking_id <> OLD.booking_id
    OR NEW.booking_participant_id <> OLD.booking_participant_id
    OR NEW.departure_id <> OLD.departure_id
    OR NEW.assignment_sequence <> OLD.assignment_sequence
    OR NEW.balance_due_at IS DISTINCT FROM OLD.balance_due_at
    OR NEW.reschedule_request_id IS DISTINCT FROM OLD.reschedule_request_id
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

CREATE TRIGGER booking_participant_departure_assignments_identity_guard
  BEFORE UPDATE OR DELETE ON booking_participant_departure_assignments
  FOR EACH ROW EXECUTE FUNCTION protect_participant_departure_assignment_identity();

CREATE FUNCTION protect_capacity_allocation_participant_identity() RETURNS trigger
LANGUAGE plpgsql
AS $function$
BEGIN
  IF TG_OP = 'DELETE' THEN
    RAISE EXCEPTION 'capacity allocation participant history is append-only';
  END IF;
  IF NEW.id <> OLD.id OR NEW.capacity_allocation_id <> OLD.capacity_allocation_id
    OR NEW.booking_id <> OLD.booking_id OR NEW.booking_participant_id <> OLD.booking_participant_id
    OR NEW.assignment_id <> OLD.assignment_id OR NEW.allocated_at <> OLD.allocated_at THEN
    RAISE EXCEPTION 'capacity allocation participant identity is immutable';
  END IF;
  IF OLD.status = 'RELEASED' AND (NEW.status <> 'RELEASED' OR NEW.released_at IS DISTINCT FROM OLD.released_at) THEN
    RAISE EXCEPTION 'released capacity membership cannot be reactivated or rewritten';
  END IF;
  IF OLD.status = 'ACTIVE' AND NEW.status = 'RELEASED' AND NEW.released_at IS NULL THEN
    RAISE EXCEPTION 'released capacity membership requires released_at';
  END IF;
  RETURN NEW;
END;
$function$;

CREATE TRIGGER capacity_allocation_participants_identity_guard
  BEFORE UPDATE OR DELETE ON capacity_allocation_participants
  FOR EACH ROW EXECUTE FUNCTION protect_capacity_allocation_participant_identity();

CREATE FUNCTION protect_booking_reschedule_request_identity() RETURNS trigger
LANGUAGE plpgsql
AS $function$
BEGIN
  IF TG_OP = 'DELETE' THEN
    RAISE EXCEPTION 'Booking reschedule request history is append-only';
  END IF;
  IF NEW.id <> OLD.id OR NEW.booking_id <> OLD.booking_id
    OR NEW.request_reference <> OLD.request_reference OR NEW.scope_type <> OLD.scope_type
    OR NEW.channel <> OLD.channel OR NEW.request_received_at <> OLD.request_received_at
    OR NEW.requester_verified_at <> OLD.requester_verified_at
    OR NEW.requester_verification_method <> OLD.requester_verification_method
    OR NEW.recorded_at <> OLD.recorded_at OR NEW.target_departure_id <> OLD.target_departure_id
    OR NEW.reason <> OLD.reason OR NEW.created_by_user_id <> OLD.created_by_user_id
    OR NEW.approved_by_user_id IS DISTINCT FROM OLD.approved_by_user_id
    OR NEW.approval_reason IS DISTINCT FROM OLD.approval_reason
    OR NEW.approved_at IS DISTINCT FROM OLD.approved_at
    OR NEW.created_at <> OLD.created_at THEN
    RAISE EXCEPTION 'Booking reschedule request identity is immutable';
  END IF;
  IF OLD.approved_by_user_id IS NOT NULL
    AND (NEW.approved_by_user_id IS DISTINCT FROM OLD.approved_by_user_id
      OR NEW.approval_reason IS DISTINCT FROM OLD.approval_reason
      OR NEW.approved_at IS DISTINCT FROM OLD.approved_at) THEN
    RAISE EXCEPTION 'Admin exception approval is immutable once recorded';
  END IF;
  IF OLD.status IN ('EXECUTED', 'REJECTED', 'CANCELLED') AND NEW.status <> OLD.status THEN
    RAISE EXCEPTION 'terminal reschedule request cannot be reopened';
  END IF;
  RETURN NEW;
END;
$function$;

CREATE TRIGGER booking_reschedule_requests_identity_guard
  BEFORE UPDATE OR DELETE ON booking_reschedule_requests
  FOR EACH ROW EXECUTE FUNCTION protect_booking_reschedule_request_identity();

CREATE FUNCTION protect_booking_reschedule_request_participant_identity() RETURNS trigger
LANGUAGE plpgsql
AS $function$
BEGIN
  IF TG_OP = 'DELETE' THEN
    RAISE EXCEPTION 'Booking reschedule request participant history is append-only';
  END IF;
  IF NEW.id <> OLD.id OR NEW.request_id <> OLD.request_id OR NEW.booking_id <> OLD.booking_id
    OR NEW.booking_participant_id <> OLD.booking_participant_id
    OR NEW.source_assignment_id <> OLD.source_assignment_id
    OR NEW.request_window <> OLD.request_window OR NEW.remaining_amount <> OLD.remaining_amount
    OR NEW.created_at <> OLD.created_at THEN
    RAISE EXCEPTION 'Booking reschedule request participant identity is immutable';
  END IF;
  IF OLD.status IN ('BLOCKED', 'EXECUTED') AND NEW.status <> OLD.status THEN
    RAISE EXCEPTION 'blocked or executed request participant cannot be reopened';
  END IF;
  IF OLD.target_assignment_id IS NOT NULL
    AND (NEW.target_assignment_id IS DISTINCT FROM OLD.target_assignment_id
      OR NEW.executed_at IS DISTINCT FROM OLD.executed_at) THEN
    RAISE EXCEPTION 'executed target assignment is immutable';
  END IF;
  RETURN NEW;
END;
$function$;

CREATE TRIGGER booking_reschedule_request_participants_identity_guard
  BEFORE UPDATE OR DELETE ON booking_reschedule_request_participants
  FOR EACH ROW EXECUTE FUNCTION protect_booking_reschedule_request_participant_identity();


COMMENT ON TABLE booking_participant_departure_assignments IS
  'Canonical current Departure per participant; bookings.departure_id remains immutable checkout/original Departure.';
COMMENT ON TABLE capacity_allocation_participants IS
  'Participant membership ledger for Booking+Departure capacity cohorts; GROUP unit is held while any membership remains ACTIVE.';
