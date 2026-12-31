BEGIN;
CREATE TEMP TABLE booking_participants_address_version_test
  (LIKE booking_participants INCLUDING DEFAULTS INCLUDING CONSTRAINTS);

DO $participant_address_version_behavior$
DECLARE
  rejected BOOLEAN := FALSE;
BEGIN
  BEGIN
    INSERT INTO booking_participants_address_version_test (
      participant_reference, booking_id, full_name, status,
      intake_schema_version, checkout_participant_slot_id,
      identity_reference_ciphertext, phone, phone_ciphertext,
      phone_lookup_hash, phone_masked, date_of_birth, gender_code,
      emergency_contact_name, emergency_contact_relationship, emergency_contact_phone,
      registered_address_ciphertext
    ) VALUES (
      'PAX-V1-MISSING-ADDRESS', gen_random_uuid(), 'Peserta V1', 'ACTIVE',
      1, gen_random_uuid(), decode('01', 'hex'), NULL, 'v1.fixture.ciphertext',
      repeat('c', 64), '+62********90', DATE '1990-01-01', 'MALE',
      'Kontak Darurat', 'Saudara', '+6281234567890', NULL
    );
  EXCEPTION WHEN check_violation THEN
    rejected := TRUE;
  END;

  IF NOT rejected THEN
    RAISE EXCEPTION 'V1 participant without registered address was accepted';
  END IF;

  INSERT INTO booking_participants_address_version_test (
    participant_reference, booking_id, full_name, status,
    intake_schema_version, checkout_participant_slot_id,
    identity_reference_ciphertext, phone, phone_ciphertext,
    phone_lookup_hash, phone_masked, date_of_birth, gender_code,
    emergency_contact_name, emergency_contact_relationship, emergency_contact_phone,
    registered_address_ciphertext
  ) VALUES (
    'PAX-V2-OPTIONAL-ADDRESS', gen_random_uuid(), 'Peserta V2', 'ACTIVE',
    2, gen_random_uuid(), decode('01', 'hex'), NULL, 'v1.fixture.ciphertext',
    repeat('d', 64), '+62********90', DATE '1990-01-01', 'MALE',
    'Kontak Darurat', 'Saudara', '+6281234567890', NULL
  );

  IF NOT EXISTS (
    SELECT 1 FROM booking_participants_address_version_test
    WHERE participant_reference = 'PAX-V2-OPTIONAL-ADDRESS'
      AND registered_address_ciphertext IS NULL
  ) THEN
    RAISE EXCEPTION 'V2 participant without optional address was not retained';
  END IF;
END;
$participant_address_version_behavior$;
ROLLBACK;
