-- Owner-approved: the official hiking/permit code may be unavailable at public checkout.
-- NUN owns destination registration; Admin records the official code when issued.
-- Checkout identity remains NIK text + typed registered address; no KTP image/evidence upload is required.

ALTER TABLE booking_participants
  DROP CONSTRAINT booking_participants_v1_required_fields_ck,
  ADD CONSTRAINT booking_participants_v1_required_fields_ck CHECK (
    intake_schema_version = 0
    OR (
      checkout_participant_slot_id IS NOT NULL
      AND identity_reference_ciphertext IS NOT NULL AND octet_length(identity_reference_ciphertext) > 0
      AND phone IS NOT NULL AND length(trim(phone)) > 0
      AND date_of_birth IS NOT NULL
      AND gender_code IS NOT NULL AND gender_code IN ('MALE', 'FEMALE')
      AND registered_address_ciphertext IS NOT NULL AND octet_length(registered_address_ciphertext) > 0
      AND emergency_contact_name IS NOT NULL AND length(trim(emergency_contact_name)) > 0
      AND emergency_contact_relationship IS NOT NULL AND length(trim(emergency_contact_relationship)) > 0
      AND emergency_contact_phone IS NOT NULL AND length(trim(emergency_contact_phone)) > 0
    )
  );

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

  IF NOT FOUND OR intake_version <> 1 THEN RETURN NULL; END IF;

  IF NOT EXISTS (
    SELECT 1 FROM bookers WHERE id = target_booker_id
      AND email IS NOT NULL AND length(trim(email)) > 0
      AND phone IS NOT NULL AND length(trim(phone)) > 0
  ) THEN RAISE EXCEPTION 'V1 checkout Booking requires Booker email and phone'; END IF;

  SELECT count(*) INTO actual_participants FROM booking_participants
    WHERE booking_id = target_booking_id AND intake_schema_version = 1;

  IF actual_participants <> expected_participants OR EXISTS (
    SELECT 1 FROM booking_participants WHERE booking_id = target_booking_id AND (
      intake_schema_version <> 1
      OR checkout_participant_slot_id IS NULL
      OR identity_reference_ciphertext IS NULL OR octet_length(identity_reference_ciphertext) = 0
      OR phone IS NULL OR length(trim(phone)) = 0
      OR date_of_birth IS NULL
      OR gender_code IS NULL OR gender_code NOT IN ('MALE', 'FEMALE')
      OR registered_address_ciphertext IS NULL OR octet_length(registered_address_ciphertext) = 0
      OR emergency_contact_name IS NULL OR length(trim(emergency_contact_name)) = 0
      OR emergency_contact_relationship IS NULL OR length(trim(emergency_contact_relationship)) = 0
      OR emergency_contact_phone IS NULL OR length(trim(emergency_contact_phone)) = 0
    )
  ) THEN RAISE EXCEPTION 'V1 checkout Booking requires exactly % complete participant records', expected_participants; END IF;

  IF EXISTS (
    SELECT 1 FROM booking_participants bp
    JOIN checkout_participant_slots s ON s.id = bp.checkout_participant_slot_id
    JOIN public_checkout_contexts c ON c.id = s.checkout_context_id
    WHERE bp.booking_id = target_booking_id
      AND (c.booking_id IS DISTINCT FROM target_booking_id OR c.status <> 'COMPLETED' OR c.completed_at IS NULL)
  ) THEN RAISE EXCEPTION 'V1 participant checkout slot must belong to the same completed Booking context'; END IF;

  RETURN NULL;
END;
$function$;
