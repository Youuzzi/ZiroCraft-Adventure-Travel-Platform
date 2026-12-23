-- Remove the abandoned Destination/SIMAKSI address policy without rewriting history.
-- Historical migration 20261224100000 remains immutable; this forward migration drops only
-- its Destination policy artifacts. Booking participant ciphertext and immutable snapshots
-- are retained. Intake version 1 keeps its historical mandatory-address invariant; version 2
-- reads the per-Trip requirement from the immutable Booking price snapshot.

ALTER TABLE destinations
  DROP CONSTRAINT IF EXISTS destinations_registered_address_policy_ck,
  DROP COLUMN IF EXISTS registered_address_policy;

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
      OR phone IS NULL OR length(trim(phone)) = 0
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
