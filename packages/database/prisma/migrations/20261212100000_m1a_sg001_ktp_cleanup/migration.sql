-- M1A: remove the obsolete KTP upload workflow while preserving typed address,
-- anonymous checkout context/slots, NIK ciphertext, and generic RestrictedEvidence.
-- This migration is deliberately fail-closed: it never deletes referenced evidence
-- metadata or guesses object-storage disposition.

DO $m1a_preflight$
DECLARE
  temporary_upload_count BIGINT;
  ktp_evidence_count BIGINT;
BEGIN
  IF to_regclass('public.temporary_restricted_uploads') IS NULL THEN
    RAISE EXCEPTION 'M1A preflight: temporary_restricted_uploads is missing; expected the known main baseline';
  END IF;

  SELECT count(*) INTO temporary_upload_count FROM temporary_restricted_uploads;
  IF temporary_upload_count <> 0 THEN
    RAISE EXCEPTION 'M1A preflight: % TemporaryRestrictedUpload rows remain; reconcile object-storage disposition before cleanup', temporary_upload_count;
  END IF;

  SELECT count(*) INTO ktp_evidence_count
  FROM restricted_evidence_records
  WHERE evidence_type = 'KTP_FRONT';
  IF ktp_evidence_count <> 0 THEN
    RAISE EXCEPTION 'M1A preflight: % KTP_FRONT RestrictedEvidence rows remain; preserve and disposition evidence before cleanup', ktp_evidence_count;
  END IF;
END;
$m1a_preflight$;

-- Remove only the KTP-dependent deferred trigger. Generic RestrictedEvidence
-- remains available to other installations and no longer gates Booking checkout.
DROP TRIGGER restricted_evidence_v1_checkout_complete_at_commit ON restricted_evidence_records;


-- Preserve ciphertext byte-for-byte while replacing the misleading legacy name.
ALTER TABLE booking_participants
  RENAME COLUMN ktp_address_ciphertext TO registered_address_ciphertext;

-- Keep all non-KTP V1 invariants: Booker contact, exact participant count,
-- required encrypted NIK/address, participant data, and completed context slot binding.
CREATE OR REPLACE FUNCTION enforce_v1_booking_checkout_completeness()
RETURNS trigger
LANGUAGE plpgsql
AS $function$
DECLARE
  target_booking_id UUID;
  intake_version SMALLINT;
  expected_participants INTEGER;
  target_booker_id UUID;
  actual_participants INTEGER;
BEGIN
  IF TG_TABLE_NAME = 'bookings' THEN
    target_booking_id := COALESCE(NEW.id, OLD.id);
  ELSE
    target_booking_id := COALESCE(NEW.booking_id, OLD.booking_id);
  END IF;

  SELECT checkout_intake_version, participant_count, booker_id
    INTO intake_version, expected_participants, target_booker_id
    FROM bookings WHERE id = target_booking_id;

  IF NOT FOUND OR intake_version <> 1 THEN
    RETURN NULL;
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM bookers
    WHERE id = target_booker_id
      AND email IS NOT NULL AND length(trim(email)) > 0
      AND phone IS NOT NULL AND length(trim(phone)) > 0
  ) THEN
    RAISE EXCEPTION 'V1 checkout Booking requires Booker email and phone';
  END IF;

  SELECT count(*) INTO actual_participants
  FROM booking_participants
  WHERE booking_id = target_booking_id
    AND intake_schema_version = 1;

  IF actual_participants <> expected_participants
     OR EXISTS (
       SELECT 1 FROM booking_participants
       WHERE booking_id = target_booking_id AND (
         intake_schema_version <> 1
         OR identity_reference_ciphertext IS NULL
         OR octet_length(identity_reference_ciphertext) = 0
         OR phone IS NULL OR length(trim(phone)) = 0
         OR date_of_birth IS NULL
         OR gender_code NOT IN ('MALE', 'FEMALE')
         OR registered_address_ciphertext IS NULL
         OR octet_length(registered_address_ciphertext) = 0
         OR hiking_booking_code IS NULL OR length(trim(hiking_booking_code)) = 0
         OR emergency_contact_name IS NULL OR length(trim(emergency_contact_name)) = 0
         OR emergency_contact_relationship IS NULL OR length(trim(emergency_contact_relationship)) = 0
         OR emergency_contact_phone IS NULL OR length(trim(emergency_contact_phone)) = 0
         OR checkout_participant_slot_id IS NULL
       )
     ) THEN
    RAISE EXCEPTION 'V1 checkout Booking requires exactly % complete participant records', expected_participants;
  END IF;

  IF EXISTS (
    SELECT 1
    FROM booking_participants bp
    LEFT JOIN checkout_participant_slots s
      ON s.id = bp.checkout_participant_slot_id
    LEFT JOIN public_checkout_contexts c
      ON c.id = s.checkout_context_id
    WHERE bp.booking_id = target_booking_id
      AND (
        s.id IS NULL
        OR c.booking_id IS DISTINCT FROM target_booking_id
        OR c.status <> 'COMPLETED'
        OR c.completed_at IS NULL
      )
  ) THEN
    RAISE EXCEPTION 'V1 participant checkout slot must belong to the same completed Booking context';
  END IF;

  RETURN NULL;
END;
$function$;

-- Completion now proves a one-to-one participant/slot set only. It has no
-- dependency on upload intents, KTP evidence, scanners, or RestrictedEvidence.
CREATE OR REPLACE FUNCTION enforce_public_checkout_context_completion()
RETURNS trigger
LANGUAGE plpgsql
AS $function$
DECLARE
  booking_departure_id UUID;
  booking_offer_id UUID;
  booking_participant_count INTEGER;
  booking_intake_version SMALLINT;
  slot_count INTEGER;
  participant_count INTEGER;
BEGIN
  IF NEW.status <> 'COMPLETED' THEN
    RETURN NULL;
  END IF;

  SELECT departure_id, private_trip_offer_id, participant_count, checkout_intake_version
    INTO booking_departure_id, booking_offer_id, booking_participant_count, booking_intake_version
    FROM bookings WHERE id = NEW.booking_id;

  IF NOT FOUND OR booking_intake_version <> 1 OR booking_participant_count <> NEW.participant_count THEN
    RAISE EXCEPTION 'Completed checkout context must reference a matching V1 Booking';
  END IF;

  IF (NEW.checkout_kind = 'OPEN_TRIP_BOOKING' AND (booking_departure_id IS DISTINCT FROM NEW.departure_id OR booking_offer_id IS NOT NULL))
     OR (NEW.checkout_kind = 'PRIVATE_TRIP_OFFER_ACCEPTANCE' AND (booking_offer_id IS DISTINCT FROM NEW.private_trip_offer_id OR booking_departure_id IS NOT NULL)) THEN
    RAISE EXCEPTION 'Completed checkout context target does not match Booking target';
  END IF;

  SELECT count(*) INTO slot_count
  FROM checkout_participant_slots
  WHERE checkout_context_id = NEW.id;
  IF slot_count <> NEW.participant_count THEN
    RAISE EXCEPTION 'Completed checkout context requires exactly one slot per participant';
  END IF;

  SELECT count(*) INTO participant_count
  FROM booking_participants
  WHERE booking_id = NEW.booking_id
    AND intake_schema_version = 1;
  IF participant_count <> NEW.participant_count THEN
    RAISE EXCEPTION 'Completed checkout context requires exactly one V1 participant per slot';
  END IF;

  IF EXISTS (
    SELECT 1
    FROM booking_participants bp
    LEFT JOIN checkout_participant_slots s
      ON s.id = bp.checkout_participant_slot_id
    WHERE bp.booking_id = NEW.booking_id
      AND (s.id IS NULL OR s.checkout_context_id IS DISTINCT FROM NEW.id)
  ) THEN
    RAISE EXCEPTION 'Every V1 participant must bind to a slot from the completed checkout context';
  END IF;

  RETURN NULL;
END;
$function$;

-- The context completion trigger remains; replace its implementation in place.
-- Drop only upload-specific objects after confirming the DB contains no rows.
DROP TRIGGER temporary_restricted_uploads_claimed_immutable ON temporary_restricted_uploads;
DROP TABLE temporary_restricted_uploads;
DROP FUNCTION prevent_claimed_temporary_upload_mutation();

DROP INDEX restricted_evidence_records_one_ktp_front_per_participant_uq;
ALTER TABLE restricted_evidence_records
  DROP CONSTRAINT restricted_evidence_records_ktp_front_pair_ck;

