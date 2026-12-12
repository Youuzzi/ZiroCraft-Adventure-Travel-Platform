-- M2D participant lifecycle and cancellation scope behavior probes.
BEGIN;

DO $m2d_catalog$
DECLARE
  participant_status_check TEXT;
  request_scope_check TEXT;
  participant_scope_fk TEXT;
  participant_guard TEXT;
  scope_guard TEXT;
  booking_index_predicate TEXT;
  participant_index_predicate TEXT;
BEGIN
  SELECT pg_get_constraintdef(oid) INTO participant_status_check FROM pg_constraint WHERE conname = 'booking_participants_status_ck';
  SELECT pg_get_constraintdef(oid) INTO request_scope_check FROM pg_constraint WHERE conname = 'booking_cancellation_requests_scope_ck';
  SELECT pg_get_constraintdef(oid) INTO participant_scope_fk FROM pg_constraint WHERE conname = 'booking_cancellation_requests_participant_booking_fkey';
  IF participant_status_check IS NULL OR participant_status_check NOT ILIKE '%ACTIVE%' OR participant_status_check NOT ILIKE '%CANCELLED%' OR participant_status_check NOT ILIKE '%FORFEITED%' THEN
    RAISE EXCEPTION 'M2D failed: participant terminal statuses are not allowed';
  END IF;
  IF request_scope_check IS NULL OR request_scope_check NOT ILIKE '%BOOKING%' OR request_scope_check NOT ILIKE '%PARTICIPANT%' OR participant_scope_fk IS NULL OR participant_scope_fk NOT ILIKE '%participant_id, booking_id%' THEN
    RAISE EXCEPTION 'M2D failed: scoped cancellation request integrity is missing';
  END IF;
  SELECT pg_get_functiondef('enforce_booking_participant_lifecycle()'::regprocedure) INTO participant_guard;
  SELECT pg_get_functiondef('enforce_booking_cancellation_scope_exclusivity()'::regprocedure) INTO scope_guard;
  IF participant_guard NOT ILIKE '%Terminal BookingParticipant status cannot be changed%' OR participant_guard NOT ILIKE '%New BookingParticipant must start ACTIVE%'
     OR scope_guard NOT ILIKE '%FOR UPDATE%' OR scope_guard NOT ILIKE '%BOOKING%' OR scope_guard NOT ILIKE '%PARTICIPANT%' THEN
    RAISE EXCEPTION 'M2D failed: one-way lifecycle or Booking-scope serialization guard is missing';
  END IF;
  SELECT pg_get_expr(indpred, indrelid) INTO booking_index_predicate FROM pg_index WHERE indexrelid = 'booking_cancellation_requests_active_booking_uq'::regclass;
  SELECT pg_get_expr(indpred, indrelid) INTO participant_index_predicate FROM pg_index WHERE indexrelid = 'booking_cancellation_requests_active_participant_uq'::regclass;
  IF booking_index_predicate NOT ILIKE '%BOOKING%' OR participant_index_predicate NOT ILIKE '%PARTICIPANT%' THEN
    RAISE EXCEPTION 'M2D failed: independent active cancellation scopes are not enforced';
  END IF;
END;
$m2d_catalog$;

CREATE TEMP TABLE m2d_scope_probe (
  booking_id UUID NOT NULL,
  participant_id UUID,
  scope_type VARCHAR(24) NOT NULL CHECK ((scope_type = 'BOOKING' AND participant_id IS NULL) OR (scope_type = 'PARTICIPANT' AND participant_id IS NOT NULL)),
  status VARCHAR(24) NOT NULL
);
CREATE UNIQUE INDEX m2d_scope_probe_booking_uq ON m2d_scope_probe (booking_id) WHERE scope_type = 'BOOKING' AND status IN ('SUBMITTED', 'UNDER_REVIEW');
CREATE UNIQUE INDEX m2d_scope_probe_participant_uq ON m2d_scope_probe (booking_id, participant_id) WHERE scope_type = 'PARTICIPANT' AND status IN ('SUBMITTED', 'UNDER_REVIEW');
INSERT INTO m2d_scope_probe VALUES
  ('11111111-1111-4111-8111-111111111111', NULL, 'BOOKING', 'SUBMITTED'),
  ('22222222-2222-4222-8222-222222222222', '33333333-3333-4333-8333-333333333333', 'PARTICIPANT', 'SUBMITTED'),
  ('22222222-2222-4222-8222-222222222222', '44444444-4444-4444-8444-444444444444', 'PARTICIPANT', 'UNDER_REVIEW');

DO $m2d_scope_behavior$
DECLARE rejected BOOLEAN := FALSE;
BEGIN
  BEGIN
    INSERT INTO m2d_scope_probe VALUES ('55555555-5555-4555-8555-555555555555', '66666666-6666-4666-8666-666666666666', 'BOOKING', 'SUBMITTED');
  EXCEPTION WHEN check_violation THEN rejected := TRUE;
  END;
  IF NOT rejected THEN RAISE EXCEPTION 'M2D failed: BOOKING scope accepted participant_id'; END IF;
  rejected := FALSE;
  BEGIN
    INSERT INTO m2d_scope_probe VALUES ('77777777-7777-4777-8777-777777777777', NULL, 'PARTICIPANT', 'SUBMITTED');
  EXCEPTION WHEN check_violation THEN rejected := TRUE;
  END;
  IF NOT rejected THEN RAISE EXCEPTION 'M2D failed: PARTICIPANT scope accepted NULL participant_id'; END IF;
  rejected := FALSE;
  BEGIN
    INSERT INTO m2d_scope_probe VALUES ('22222222-2222-4222-8222-222222222222', '33333333-3333-4333-8333-333333333333', 'PARTICIPANT', 'SUBMITTED');
  EXCEPTION WHEN unique_violation THEN rejected := TRUE;
  END;
  IF NOT rejected THEN RAISE EXCEPTION 'M2D failed: duplicate active participant cancellation request was accepted'; END IF;
END;
$m2d_scope_behavior$;

DROP TABLE m2d_scope_probe;
ROLLBACK;
