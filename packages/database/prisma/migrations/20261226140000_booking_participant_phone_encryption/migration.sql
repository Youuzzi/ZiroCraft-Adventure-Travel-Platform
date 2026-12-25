-- Participant phone numbers are WhatsApp destinations and must not remain plaintext.
-- Existing installations with legacy participant phones require an application-keyed backfill.
DO $participant_phone_legacy_guard$
BEGIN
  IF EXISTS (SELECT 1 FROM booking_participants WHERE phone IS NOT NULL) THEN
    RAISE EXCEPTION 'PARTICIPANT_PHONE_ENCRYPTION_BACKFILL_REQUIRED: encrypt existing participant phones with configured application keys before applying this migration';
  END IF;
END;
$participant_phone_legacy_guard$;

ALTER TABLE booking_participants
  ADD COLUMN phone_ciphertext TEXT,
  ADD COLUMN phone_lookup_hash VARCHAR(64),
  ADD COLUMN phone_masked VARCHAR(32);

ALTER TABLE booking_participants
  ADD CONSTRAINT booking_participants_phone_storage_ck CHECK (
    phone IS NULL AND (
      (phone_ciphertext IS NULL AND phone_lookup_hash IS NULL AND phone_masked IS NULL)
      OR (phone_ciphertext IS NOT NULL AND length(phone_ciphertext) > 0
        AND phone_lookup_hash IS NOT NULL AND phone_lookup_hash ~ '^[0-9a-f]{64}$'
        AND phone_masked IS NOT NULL AND length(phone_masked) > 0)
    )
  );
CREATE INDEX booking_participants_phone_lookup_hash_idx
  ON booking_participants (phone_lookup_hash) WHERE phone_lookup_hash IS NOT NULL;

ALTER TABLE booking_participants
  DROP CONSTRAINT booking_participants_v1_required_fields_ck,
  ADD CONSTRAINT booking_participants_v1_required_fields_ck CHECK (
    intake_schema_version = 0 OR (
      checkout_participant_slot_id IS NOT NULL
      AND identity_reference_ciphertext IS NOT NULL AND octet_length(identity_reference_ciphertext) > 0
      AND phone IS NULL AND phone_ciphertext IS NOT NULL AND length(phone_ciphertext) > 0
      AND phone_lookup_hash IS NOT NULL AND phone_lookup_hash ~ '^[0-9a-f]{64}$'
      AND phone_masked IS NOT NULL AND length(phone_masked) > 0
      AND date_of_birth IS NOT NULL AND gender_code IS NOT NULL AND gender_code IN ('MALE', 'FEMALE')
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
  address_required BOOLEAN := FALSE;
  participant_requirements JSONB;
BEGIN
  IF TG_TABLE_NAME = 'bookings' THEN
    target_booking_id := COALESCE(NEW.id, OLD.id);
  ELSE
    target_booking_id := COALESCE(NEW.booking_id, OLD.booking_id);
  END IF;

  SELECT checkout_intake_version, participant_count, booker_id
    INTO intake_version, expected_participants, target_booker_id
    FROM bookings WHERE id = target_booking_id;

  IF NOT FOUND OR intake_version NOT IN (1, 2) THEN RETURN NULL; END IF;

  IF NOT EXISTS (
    SELECT 1 FROM bookers WHERE id = target_booker_id
      AND email IS NOT NULL AND length(trim(email)) > 0
      AND phone IS NOT NULL AND length(trim(phone)) > 0
  ) THEN RAISE EXCEPTION 'V1 checkout Booking requires Booker email and phone'; END IF;

  SELECT count(*) INTO actual_participants FROM booking_participants
    WHERE booking_id = target_booking_id AND intake_schema_version = intake_version;

  IF actual_participants <> expected_participants OR EXISTS (
    SELECT 1 FROM booking_participants WHERE booking_id = target_booking_id AND (
      intake_schema_version <> intake_version
      OR checkout_participant_slot_id IS NULL
      OR identity_reference_ciphertext IS NULL OR octet_length(identity_reference_ciphertext) = 0
      OR phone IS NOT NULL OR phone_ciphertext IS NULL OR length(trim(phone_ciphertext)) = 0
      OR phone_lookup_hash IS NULL OR phone_lookup_hash !~ '^[0-9a-f]{64}
      OR date_of_birth IS NULL
      OR gender_code IS NULL OR gender_code NOT IN ('MALE', 'FEMALE')
      OR (intake_version = 1 AND
        (registered_address_ciphertext IS NULL OR octet_length(registered_address_ciphertext) = 0))
      OR (intake_version = 2 AND registered_address_ciphertext IS NOT NULL
        AND octet_length(registered_address_ciphertext) = 0)
      OR emergency_contact_name IS NULL OR length(trim(emergency_contact_name)) = 0
      OR emergency_contact_relationship IS NULL OR length(trim(emergency_contact_relationship)) = 0
      OR emergency_contact_phone IS NULL OR length(trim(emergency_contact_phone)) = 0
    )
  ) THEN RAISE EXCEPTION 'V1 checkout Booking requires exactly % complete participant records', expected_participants; END IF;

  IF intake_version = 2 THEN
    SELECT snapshot.snapshot_data #> '{sourceSnapshot,travelProduct,participantRequirements}'
      INTO participant_requirements
    FROM booking_price_snapshots snapshot
    WHERE snapshot.booking_id = target_booking_id;

    IF NOT FOUND THEN
      RAISE EXCEPTION 'V1 checkout Booking requires an immutable participant requirements snapshot';
    END IF;

    IF participant_requirements IS NOT NULL
       AND jsonb_typeof(participant_requirements) <> 'object' THEN
      RAISE EXCEPTION 'V1 checkout participant requirements snapshot is invalid';
    END IF;

    IF participant_requirements ? 'registeredAddressRequired'
       AND jsonb_typeof(participant_requirements->'registeredAddressRequired') <> 'boolean' THEN
      RAISE EXCEPTION 'V1 checkout registered-address requirement must be boolean';
    END IF;

    address_required := COALESCE((participant_requirements->>'registeredAddressRequired')::boolean, FALSE);

    IF address_required AND EXISTS (
      SELECT 1 FROM booking_participants
      WHERE booking_id = target_booking_id
        AND (registered_address_ciphertext IS NULL OR octet_length(registered_address_ciphertext) = 0)
    ) THEN
      RAISE EXCEPTION 'V1 checkout requires participant address for this Trip';
    END IF;
  END IF;

  IF EXISTS (
    SELECT 1 FROM booking_participants bp
    JOIN checkout_participant_slots s ON s.id = bp.checkout_participant_slot_id
    JOIN public_checkout_contexts c ON c.id = s.checkout_context_id
    WHERE bp.booking_id = target_booking_id
      AND (c.booking_id IS DISTINCT FROM target_booking_id OR c.status <> 'COMPLETED' OR c.completed_at IS NULL)
  ) THEN RAISE EXCEPTION 'V1 participant checkout slot must belong to the same completed Booking context'; END IF;

  RETURN NULL;
END;
$function$; OR phone_masked IS NULL
      OR date_of_birth IS NULL
      OR gender_code IS NULL OR gender_code NOT IN ('MALE', 'FEMALE')
      OR (intake_version = 1 AND
        (registered_address_ciphertext IS NULL OR octet_length(registered_address_ciphertext) = 0))
      OR (intake_version = 2 AND registered_address_ciphertext IS NOT NULL
        AND octet_length(registered_address_ciphertext) = 0)
      OR emergency_contact_name IS NULL OR length(trim(emergency_contact_name)) = 0
      OR emergency_contact_relationship IS NULL OR length(trim(emergency_contact_relationship)) = 0
      OR emergency_contact_phone IS NULL OR length(trim(emergency_contact_phone)) = 0
    )
  ) THEN RAISE EXCEPTION 'V1 checkout Booking requires exactly % complete participant records', expected_participants; END IF;

  IF intake_version = 2 THEN
    SELECT snapshot.snapshot_data #> '{sourceSnapshot,travelProduct,participantRequirements}'
      INTO participant_requirements
    FROM booking_price_snapshots snapshot
    WHERE snapshot.booking_id = target_booking_id;

    IF NOT FOUND THEN
      RAISE EXCEPTION 'V1 checkout Booking requires an immutable participant requirements snapshot';
    END IF;

    IF participant_requirements IS NOT NULL
       AND jsonb_typeof(participant_requirements) <> 'object' THEN
      RAISE EXCEPTION 'V1 checkout participant requirements snapshot is invalid';
    END IF;

    IF participant_requirements ? 'registeredAddressRequired'
       AND jsonb_typeof(participant_requirements->'registeredAddressRequired') <> 'boolean' THEN
      RAISE EXCEPTION 'V1 checkout registered-address requirement must be boolean';
    END IF;

    address_required := COALESCE((participant_requirements->>'registeredAddressRequired')::boolean, FALSE);

    IF address_required AND EXISTS (
      SELECT 1 FROM booking_participants
      WHERE booking_id = target_booking_id
        AND (registered_address_ciphertext IS NULL OR octet_length(registered_address_ciphertext) = 0)
    ) THEN
      RAISE EXCEPTION 'V1 checkout requires participant address for this Trip';
    END IF;
  END IF;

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
