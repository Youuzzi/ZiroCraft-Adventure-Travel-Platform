-- SG-001: Booker-managed public checkout, participant identity fields and temporary KTP uploads.
-- Legacy rows remain readable: intake version 0 preserves nullable historical fields.
-- V1 checkout rows are guarded by conditional checks and deferred completeness triggers.

ALTER TABLE bookings
  ADD COLUMN checkout_intake_version SMALLINT NOT NULL DEFAULT 0,
  ADD COLUMN data_attested_by_booker BOOLEAN NOT NULL DEFAULT FALSE,
  ADD COLUMN data_attested_at TIMESTAMPTZ(6),
  ADD COLUMN attestation_text_version VARCHAR(40);

ALTER TABLE booking_participants
  ADD COLUMN checkout_participant_slot_id UUID,
  ADD COLUMN date_of_birth DATE,
  ADD COLUMN gender_code VARCHAR(24),
  ADD COLUMN ktp_address_ciphertext BYTEA,
  ADD COLUMN hiking_booking_code VARCHAR(100),
  ADD COLUMN emergency_contact_relationship VARCHAR(80),
  ADD COLUMN health_notes_ciphertext BYTEA,
  ADD COLUMN intake_schema_version SMALLINT NOT NULL DEFAULT 0;

CREATE TABLE public_checkout_contexts (
  id UUID NOT NULL DEFAULT gen_random_uuid(),
  context_token_hash BYTEA NOT NULL,
  checkout_kind VARCHAR(32) NOT NULL,
  departure_id UUID,
  private_trip_offer_id UUID,
  booking_id UUID,
  participant_count INTEGER NOT NULL,
  status VARCHAR(24) NOT NULL,
  expires_at TIMESTAMPTZ(6) NOT NULL,
  absolute_expires_at TIMESTAMPTZ(6) NOT NULL,
  last_activity_at TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  completed_at TIMESTAMPTZ(6),
  created_at TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT public_checkout_contexts_pkey PRIMARY KEY (id)
);

CREATE TABLE checkout_participant_slots (
  id UUID NOT NULL DEFAULT gen_random_uuid(),
  checkout_context_id UUID NOT NULL,
  slot_number INTEGER NOT NULL,
  created_at TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT checkout_participant_slots_pkey PRIMARY KEY (id)
);

CREATE TABLE temporary_restricted_uploads (
  id UUID NOT NULL DEFAULT gen_random_uuid(),
  checkout_context_id UUID NOT NULL,
  participant_slot_id UUID NOT NULL,
  evidence_type VARCHAR(40) NOT NULL,
  storage_key VARCHAR(500) NOT NULL,
  expected_mime_type VARCHAR(100) NOT NULL,
  verified_mime_type VARCHAR(100),
  size_bytes BIGINT,
  checksum VARCHAR(128),
  encryption_key_reference VARCHAR(240),
  storage_object_version VARCHAR(240),
  upload_status VARCHAR(24) NOT NULL,
  scan_status VARCHAR(24) NOT NULL,
  scan_completed_at TIMESTAMPTZ(6),
  scanner_engine VARCHAR(80),
  scanner_version VARCHAR(80),
  scan_result_code VARCHAR(80),
  expires_at TIMESTAMPTZ(6) NOT NULL,
  claimed_at TIMESTAMPTZ(6),
  delete_reserved_at TIMESTAMPTZ(6),
  deleted_at TIMESTAMPTZ(6),
  claimed_evidence_record_id UUID,
  created_at TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT temporary_restricted_uploads_pkey PRIMARY KEY (id)
);

-- Fail safely if existing KTP_FRONT evidence cannot be attached to one exact participant/Booking.
DO $preflight$
BEGIN
  IF EXISTS (
    SELECT 1 FROM restricted_evidence_records
    WHERE evidence_type = 'KTP_FRONT' AND (participant_id IS NULL OR booking_id IS NULL)
  ) THEN
    RAISE EXCEPTION 'SG-001 preflight: existing KTP_FRONT evidence has no complete participant/Booking pair';
  END IF;
  IF EXISTS (
    SELECT 1
    FROM restricted_evidence_records e
    JOIN booking_participants p ON p.id = e.participant_id
    WHERE e.evidence_type = 'KTP_FRONT' AND e.booking_id IS DISTINCT FROM p.booking_id
  ) THEN
    RAISE EXCEPTION 'SG-001 preflight: existing KTP_FRONT evidence participant and Booking do not match';
  END IF;
  IF EXISTS (
    SELECT 1
    FROM restricted_evidence_records
    WHERE evidence_type = 'KTP_FRONT' AND participant_id IS NOT NULL AND booking_id IS NOT NULL
    GROUP BY participant_id, booking_id
    HAVING count(*) > 1
  ) THEN
    RAISE EXCEPTION 'SG-001 preflight: duplicate KTP_FRONT evidence exists for a participant/Booking';
  END IF;
END;
$preflight$;

-- Enforce at most one KTP_FRONT archive record per participant; combined with deferred completeness, this guarantees exactly one.
CREATE UNIQUE INDEX restricted_evidence_records_one_ktp_front_per_participant_uq
  ON restricted_evidence_records (participant_id)
  WHERE evidence_type = 'KTP_FRONT';

-- Composite targets prevent cross-booking evidence and cross-context slot binding.
CREATE UNIQUE INDEX booking_participants_id_booking_id_key
  ON booking_participants (id, booking_id);

ALTER TABLE restricted_evidence_records
  ADD CONSTRAINT restricted_evidence_records_participant_booking_fkey
  FOREIGN KEY (participant_id, booking_id)
  REFERENCES booking_participants (id, booking_id)
  MATCH SIMPLE ON DELETE RESTRICT ON UPDATE RESTRICT,
  ADD CONSTRAINT restricted_evidence_records_ktp_front_pair_ck
  CHECK (evidence_type <> 'KTP_FRONT' OR (participant_id IS NOT NULL AND booking_id IS NOT NULL));

ALTER TABLE public_checkout_contexts
  ADD CONSTRAINT public_checkout_contexts_token_hash_length_ck CHECK (octet_length(context_token_hash) = 32),
  ADD CONSTRAINT public_checkout_contexts_context_token_hash_key UNIQUE (context_token_hash),
  ADD CONSTRAINT public_checkout_contexts_booking_id_key UNIQUE (booking_id),
  ADD CONSTRAINT public_checkout_contexts_departure_id_fkey
    FOREIGN KEY (departure_id) REFERENCES departures(id) ON DELETE RESTRICT ON UPDATE RESTRICT,
  ADD CONSTRAINT public_checkout_contexts_private_trip_offer_id_fkey
    FOREIGN KEY (private_trip_offer_id) REFERENCES private_trip_offers(id) ON DELETE RESTRICT ON UPDATE RESTRICT,
  ADD CONSTRAINT public_checkout_contexts_booking_id_fkey
    FOREIGN KEY (booking_id) REFERENCES bookings(id) ON DELETE RESTRICT ON UPDATE RESTRICT,
  ADD CONSTRAINT public_checkout_contexts_kind_target_ck CHECK (
    (checkout_kind = 'OPEN_TRIP_BOOKING' AND departure_id IS NOT NULL AND private_trip_offer_id IS NULL)
    OR
    (checkout_kind = 'PRIVATE_TRIP_OFFER_ACCEPTANCE' AND departure_id IS NULL AND private_trip_offer_id IS NOT NULL)
  ),
  ADD CONSTRAINT public_checkout_contexts_participant_count_ck CHECK (participant_count > 0),
  ADD CONSTRAINT public_checkout_contexts_status_ck CHECK (status IN ('ACTIVE', 'COMPLETED', 'EXPIRED', 'REVOKED')),
  ADD CONSTRAINT public_checkout_contexts_expiry_ck CHECK (expires_at > created_at),
  ADD CONSTRAINT public_checkout_contexts_absolute_expiry_ck CHECK (absolute_expires_at > created_at AND expires_at <= absolute_expires_at),
  ADD CONSTRAINT public_checkout_contexts_completion_ck CHECK (
    (status = 'COMPLETED' AND booking_id IS NOT NULL AND completed_at IS NOT NULL)
    OR
    (status <> 'COMPLETED' AND booking_id IS NULL AND completed_at IS NULL)
  );

ALTER TABLE checkout_participant_slots
  ADD CONSTRAINT checkout_participant_slots_checkout_context_id_fkey
    FOREIGN KEY (checkout_context_id) REFERENCES public_checkout_contexts(id) ON DELETE RESTRICT ON UPDATE RESTRICT,
  ADD CONSTRAINT checkout_participant_slots_number_ck CHECK (slot_number > 0);

CREATE UNIQUE INDEX checkout_participant_slots_checkout_context_id_slot_number_key
  ON checkout_participant_slots (checkout_context_id, slot_number);
CREATE UNIQUE INDEX checkout_participant_slots_id_checkout_context_id_key
  ON checkout_participant_slots (id, checkout_context_id);
ALTER TABLE booking_participants
  ADD CONSTRAINT booking_participants_checkout_participant_slot_id_fkey
  FOREIGN KEY (checkout_participant_slot_id) REFERENCES checkout_participant_slots(id) ON DELETE RESTRICT ON UPDATE RESTRICT;
CREATE UNIQUE INDEX booking_participants_checkout_participant_slot_id_key
  ON booking_participants (checkout_participant_slot_id);

ALTER TABLE temporary_restricted_uploads
  ADD CONSTRAINT temporary_restricted_uploads_checkout_context_id_fkey
    FOREIGN KEY (checkout_context_id) REFERENCES public_checkout_contexts(id) ON DELETE RESTRICT ON UPDATE RESTRICT,
  ADD CONSTRAINT temporary_restricted_uploads_participant_slot_id_checkout_context_id_fkey
    FOREIGN KEY (participant_slot_id, checkout_context_id)
    REFERENCES checkout_participant_slots(id, checkout_context_id) ON DELETE RESTRICT ON UPDATE RESTRICT,
  ADD CONSTRAINT temporary_restricted_uploads_claimed_evidence_record_id_fkey
    FOREIGN KEY (claimed_evidence_record_id) REFERENCES restricted_evidence_records(id) ON DELETE RESTRICT ON UPDATE RESTRICT,
  ADD CONSTRAINT temporary_restricted_uploads_storage_key_key UNIQUE (storage_key),
  ADD CONSTRAINT temporary_restricted_uploads_claimed_evidence_record_id_key UNIQUE (claimed_evidence_record_id),
  ADD CONSTRAINT temporary_restricted_uploads_evidence_type_ck CHECK (evidence_type = 'KTP_FRONT'),
  ADD CONSTRAINT temporary_restricted_uploads_upload_status_ck CHECK (upload_status IN ('AUTHORIZED', 'UPLOADED', 'CLAIMED', 'EXPIRED', 'REVOKED', 'DELETING', 'DELETED')),
  ADD CONSTRAINT temporary_restricted_uploads_scan_status_ck CHECK (scan_status IN ('PENDING', 'CLEAN', 'REJECTED', 'ERROR')),
  ADD CONSTRAINT temporary_restricted_uploads_scan_provenance_ck CHECK (
    (scan_status = 'PENDING' AND scan_completed_at IS NULL AND scanner_engine IS NULL AND scanner_version IS NULL AND scan_result_code IS NULL)
    OR
    (scan_status IN ('CLEAN', 'REJECTED', 'ERROR') AND scan_completed_at IS NOT NULL AND scanner_engine IS NOT NULL AND length(trim(scanner_engine)) > 0 AND scanner_version IS NOT NULL AND length(trim(scanner_version)) > 0 AND scan_result_code IS NOT NULL AND length(trim(scan_result_code)) > 0)
  ),
  ADD CONSTRAINT temporary_restricted_uploads_expected_mime_ck CHECK (expected_mime_type IN ('image/jpeg', 'image/png', 'image/heic', 'image/heif')),
  ADD CONSTRAINT temporary_restricted_uploads_verified_mime_ck CHECK (verified_mime_type IS NULL OR verified_mime_type IN ('image/jpeg', 'image/png', 'image/heic', 'image/heif')),
  ADD CONSTRAINT temporary_restricted_uploads_size_ck CHECK (size_bytes IS NULL OR size_bytes BETWEEN 1 AND 10485760),
  ADD CONSTRAINT temporary_restricted_uploads_expiry_ck CHECK (expires_at > created_at),
  ADD CONSTRAINT temporary_restricted_uploads_state_ck CHECK (
    (upload_status = 'AUTHORIZED' AND scan_status = 'PENDING' AND size_bytes IS NULL AND checksum IS NULL AND encryption_key_reference IS NULL AND storage_object_version IS NULL AND claimed_at IS NULL AND claimed_evidence_record_id IS NULL AND delete_reserved_at IS NULL AND deleted_at IS NULL)
    OR
    (upload_status = 'UPLOADED' AND size_bytes IS NOT NULL AND checksum IS NOT NULL AND encryption_key_reference IS NOT NULL AND storage_object_version IS NOT NULL AND verified_mime_type IS NOT NULL AND claimed_at IS NULL AND claimed_evidence_record_id IS NULL AND delete_reserved_at IS NULL AND deleted_at IS NULL)
    OR
    (upload_status = 'CLAIMED' AND scan_status = 'CLEAN' AND size_bytes IS NOT NULL AND checksum IS NOT NULL AND encryption_key_reference IS NOT NULL AND storage_object_version IS NOT NULL AND claimed_at IS NOT NULL AND claimed_evidence_record_id IS NOT NULL AND delete_reserved_at IS NULL AND deleted_at IS NULL)
    OR
    (upload_status = 'DELETING' AND claimed_at IS NULL AND claimed_evidence_record_id IS NULL AND delete_reserved_at IS NOT NULL AND deleted_at IS NULL)
    OR
    (upload_status = 'DELETED' AND claimed_at IS NULL AND claimed_evidence_record_id IS NULL AND delete_reserved_at IS NOT NULL AND deleted_at IS NOT NULL)
    OR
    (upload_status IN ('EXPIRED', 'REVOKED') AND claimed_at IS NULL AND claimed_evidence_record_id IS NULL AND delete_reserved_at IS NULL AND deleted_at IS NULL)
  );

CREATE UNIQUE INDEX temporary_restricted_uploads_one_active_slot_evidence_uq
  ON temporary_restricted_uploads (participant_slot_id, evidence_type)
  WHERE upload_status IN ('AUTHORIZED', 'UPLOADED') AND scan_status <> 'REJECTED';
CREATE UNIQUE INDEX temporary_restricted_uploads_one_claimed_slot_evidence_uq
  ON temporary_restricted_uploads (participant_slot_id, evidence_type)
  WHERE upload_status = 'CLAIMED';
CREATE INDEX public_checkout_contexts_status_expires_at_absolute_expires_at_idx
  ON public_checkout_contexts (status, expires_at, absolute_expires_at);
CREATE INDEX temporary_restricted_uploads_checkout_context_id_upload_status_expires_at_idx
  ON temporary_restricted_uploads (checkout_context_id, upload_status, expires_at);
CREATE INDEX temporary_restricted_uploads_participant_slot_id_evidence_type_upload_status_idx
  ON temporary_restricted_uploads (participant_slot_id, evidence_type, upload_status);

CREATE UNIQUE INDEX restricted_evidence_records_one_ktp_front_per_participant_uq
  ON restricted_evidence_records (participant_id, booking_id)
  WHERE evidence_type = 'KTP_FRONT' AND participant_id IS NOT NULL AND booking_id IS NOT NULL;

ALTER TABLE bookings
  ADD CONSTRAINT bookings_checkout_intake_version_ck CHECK (checkout_intake_version IN (0, 1)),
  ADD CONSTRAINT bookings_booker_attestation_ck CHECK (
    (checkout_intake_version = 0 AND data_attested_by_booker = FALSE AND data_attested_at IS NULL AND attestation_text_version IS NULL)
    OR
    (checkout_intake_version = 1 AND data_attested_by_booker = TRUE AND data_attested_at IS NOT NULL AND attestation_text_version IS NOT NULL AND length(trim(attestation_text_version)) > 0)
  );

ALTER TABLE booking_participants
  ADD CONSTRAINT booking_participants_intake_schema_version_ck CHECK (intake_schema_version IN (0, 1)),
  ADD CONSTRAINT booking_participants_gender_code_ck CHECK (gender_code IS NULL OR gender_code IN ('MALE', 'FEMALE')),
  ADD CONSTRAINT booking_participants_v1_required_fields_ck CHECK (
    intake_schema_version = 0
    OR
    (
      checkout_participant_slot_id IS NOT NULL
      AND identity_reference_ciphertext IS NOT NULL AND octet_length(identity_reference_ciphertext) > 0
      AND phone IS NOT NULL AND length(trim(phone)) > 0
      AND date_of_birth IS NOT NULL
      AND gender_code IS NOT NULL AND gender_code IN ('MALE', 'FEMALE')
      AND ktp_address_ciphertext IS NOT NULL AND octet_length(ktp_address_ciphertext) > 0
      AND hiking_booking_code IS NOT NULL AND length(trim(hiking_booking_code)) > 0
      AND emergency_contact_name IS NOT NULL AND length(trim(emergency_contact_name)) > 0
      AND emergency_contact_relationship IS NOT NULL AND length(trim(emergency_contact_relationship)) > 0
      AND emergency_contact_phone IS NOT NULL AND length(trim(emergency_contact_phone)) > 0
    )
  );

-- The deferred guard preserves legacy rows while ensuring that a V1 Booking is never
-- committed with an incomplete Booker, participant roster or missing KTP_FRONT evidence.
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
  actual_ktp_fronts INTEGER;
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
    WHERE booking_id = target_booking_id AND intake_schema_version = 1;

  IF actual_participants <> expected_participants
     OR EXISTS (
       SELECT 1 FROM booking_participants
       WHERE booking_id = target_booking_id AND (
         intake_schema_version <> 1
         OR identity_reference_ciphertext IS NULL
         OR phone IS NULL OR length(trim(phone)) = 0
         OR date_of_birth IS NULL
         OR gender_code NOT IN ('MALE', 'FEMALE')
         OR ktp_address_ciphertext IS NULL
         OR hiking_booking_code IS NULL OR length(trim(hiking_booking_code)) = 0
         OR emergency_contact_name IS NULL OR length(trim(emergency_contact_name)) = 0
         OR emergency_contact_relationship IS NULL OR length(trim(emergency_contact_relationship)) = 0
         OR emergency_contact_phone IS NULL OR length(trim(emergency_contact_phone)) = 0
       )
     ) THEN
    RAISE EXCEPTION 'V1 checkout Booking requires exactly % complete participant records', expected_participants;
  END IF;

  SELECT count(*) INTO actual_ktp_fronts
    FROM restricted_evidence_records
    WHERE booking_id = target_booking_id
      AND evidence_type = 'KTP_FRONT'
      AND participant_id IN (SELECT id FROM booking_participants WHERE booking_id = target_booking_id);

  IF EXISTS (
    SELECT 1
    FROM booking_participants bp
    JOIN restricted_evidence_records e
      ON e.participant_id = bp.id AND e.booking_id = bp.booking_id AND e.evidence_type = 'KTP_FRONT'
    LEFT JOIN temporary_restricted_uploads u
      ON u.claimed_evidence_record_id = e.id AND u.upload_status = 'CLAIMED'
    LEFT JOIN public_checkout_contexts c
      ON c.id = u.checkout_context_id AND c.booking_id = target_booking_id
    WHERE bp.booking_id = target_booking_id
      AND (u.id IS NULL OR u.participant_slot_id IS DISTINCT FROM bp.checkout_participant_slot_id OR c.id IS NULL OR c.status <> 'COMPLETED' OR c.completed_at IS NULL)
  ) THEN
    RAISE EXCEPTION 'V1 KTP_FRONT evidence and claimed upload must remain bound to the participant checkout slot';
  END IF;

  IF EXISTS (
    SELECT 1
    FROM booking_participants bp
    JOIN checkout_participant_slots s ON s.id = bp.checkout_participant_slot_id
    JOIN public_checkout_contexts c ON c.id = s.checkout_context_id
    WHERE bp.booking_id = target_booking_id AND (c.booking_id IS DISTINCT FROM target_booking_id OR c.status <> 'COMPLETED' OR c.completed_at IS NULL)
  ) THEN
    RAISE EXCEPTION 'V1 participant checkout slot must belong to the same completed Booking context';
  END IF;

  IF actual_ktp_fronts <> expected_participants THEN
    RAISE EXCEPTION 'V1 checkout Booking requires exactly one KTP_FRONT evidence record per participant';
  END IF;

  RETURN NULL;
END;
$function$;

CREATE CONSTRAINT TRIGGER bookings_v1_checkout_complete_at_commit
  AFTER INSERT OR UPDATE ON bookings
  DEFERRABLE INITIALLY DEFERRED
  FOR EACH ROW EXECUTE FUNCTION enforce_v1_booking_checkout_completeness();
CREATE CONSTRAINT TRIGGER booking_participants_v1_checkout_complete_at_commit
  AFTER INSERT OR UPDATE OR DELETE ON booking_participants
  DEFERRABLE INITIALLY DEFERRED
  FOR EACH ROW EXECUTE FUNCTION enforce_v1_booking_checkout_completeness();
CREATE CONSTRAINT TRIGGER restricted_evidence_v1_checkout_complete_at_commit
  AFTER INSERT OR UPDATE OR DELETE ON restricted_evidence_records
  DEFERRABLE INITIALLY DEFERRED
  FOR EACH ROW EXECUTE FUNCTION enforce_v1_booking_checkout_completeness();


-- Completed context must match the resulting Booking, all participant slots and claimed uploads.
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
  claimed_upload_count INTEGER;
  correctly_bound_claim_count INTEGER;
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
    FROM checkout_participant_slots WHERE checkout_context_id = NEW.id;
  IF slot_count <> NEW.participant_count THEN
    RAISE EXCEPTION 'Completed checkout context requires exactly one slot per participant';
  END IF;

  SELECT count(*) INTO claimed_upload_count
    FROM temporary_restricted_uploads
    WHERE checkout_context_id = NEW.id AND upload_status = 'CLAIMED' AND evidence_type = 'KTP_FRONT';
  IF claimed_upload_count <> NEW.participant_count THEN
    RAISE EXCEPTION 'Completed checkout context requires one claimed KTP_FRONT upload per slot';
  END IF;

  SELECT count(*) INTO correctly_bound_claim_count
    FROM temporary_restricted_uploads u
    JOIN restricted_evidence_records e ON e.id = u.claimed_evidence_record_id
    JOIN booking_participants p ON p.id = e.participant_id AND p.booking_id = e.booking_id
    WHERE u.checkout_context_id = NEW.id
      AND u.upload_status = 'CLAIMED'
      AND e.booking_id = NEW.booking_id
      AND p.checkout_participant_slot_id = u.participant_slot_id;
  IF correctly_bound_claim_count <> NEW.participant_count THEN
    RAISE EXCEPTION 'Every claimed KTP_FRONT upload must belong to its exact BookingParticipant slot';
  END IF;

  RETURN NULL;
END;
$function$;

CREATE CONSTRAINT TRIGGER public_checkout_contexts_completion_guard
  AFTER INSERT OR UPDATE ON public_checkout_contexts
  DEFERRABLE INITIALLY DEFERRED
  FOR EACH ROW EXECUTE FUNCTION enforce_public_checkout_context_completion();


-- Checkout target/count/token and participant slots are immutable after issuance.
CREATE OR REPLACE FUNCTION protect_public_checkout_context_identity()
RETURNS trigger
LANGUAGE plpgsql
AS $function$
BEGIN
  IF ROW(OLD.context_token_hash, OLD.checkout_kind, OLD.departure_id, OLD.private_trip_offer_id, OLD.participant_count, OLD.absolute_expires_at)
     IS DISTINCT FROM
     ROW(NEW.context_token_hash, NEW.checkout_kind, NEW.departure_id, NEW.private_trip_offer_id, NEW.participant_count, NEW.absolute_expires_at) THEN
    RAISE EXCEPTION 'Public checkout context identity, target, participant count and absolute expiry are immutable';
  END IF;
  RETURN NEW;
END;
$function$;

CREATE TRIGGER public_checkout_contexts_identity_immutable
  BEFORE UPDATE ON public_checkout_contexts
  FOR EACH ROW EXECUTE FUNCTION protect_public_checkout_context_identity();

CREATE OR REPLACE FUNCTION reject_checkout_participant_slot_mutation()
RETURNS trigger
LANGUAGE plpgsql
AS $function$
BEGIN
  RAISE EXCEPTION 'Checkout participant slots are immutable; revoke the context and issue a new one';
  RETURN NULL;
END;
$function$;

CREATE TRIGGER checkout_participant_slots_immutable
  BEFORE UPDATE OR DELETE ON checkout_participant_slots
  FOR EACH ROW EXECUTE FUNCTION reject_checkout_participant_slot_mutation();


-- Intake version is monotonic: historical/legacy rows cannot be downgraded to bypass V1 guards.
CREATE OR REPLACE FUNCTION prevent_intake_version_downgrade()
RETURNS trigger
LANGUAGE plpgsql
AS $function$
BEGIN
  IF TG_TABLE_NAME = 'bookings' AND OLD.checkout_intake_version = 1 AND NEW.checkout_intake_version <> 1 THEN
    RAISE EXCEPTION 'Booking checkout intake version cannot be downgraded';
  END IF;
  IF TG_TABLE_NAME = 'booking_participants' AND OLD.intake_schema_version = 1 AND NEW.intake_schema_version <> 1 THEN
    RAISE EXCEPTION 'BookingParticipant intake schema version cannot be downgraded';
  END IF;
  RETURN NEW;
END;
$function$;

CREATE TRIGGER bookings_checkout_intake_version_monotonic
  BEFORE UPDATE OF checkout_intake_version ON bookings
  FOR EACH ROW EXECUTE FUNCTION prevent_intake_version_downgrade();
CREATE TRIGGER booking_participants_intake_schema_version_monotonic
  BEFORE UPDATE OF intake_schema_version ON booking_participants
  FOR EACH ROW EXECUTE FUNCTION prevent_intake_version_downgrade();

-- A claimed temporary upload is immutable; evidence corrections use an audited domain workflow.
CREATE OR REPLACE FUNCTION prevent_claimed_temporary_upload_mutation()
RETURNS trigger
LANGUAGE plpgsql
AS $function$
BEGIN
  IF OLD.upload_status = 'CLAIMED' THEN
    RAISE EXCEPTION 'Claimed temporary evidence upload is immutable';
  END IF;
  IF TG_OP = 'DELETE' THEN
    RETURN OLD;
  END IF;
  RETURN NEW;
END;
$function$;

CREATE TRIGGER temporary_restricted_uploads_claimed_immutable
  BEFORE UPDATE OR DELETE ON temporary_restricted_uploads
  FOR EACH ROW EXECUTE FUNCTION prevent_claimed_temporary_upload_mutation();

-- DP must be at least 50% and strictly less than 100%; FULL remains exactly 100%.
ALTER TABLE payment_obligations
  DROP CONSTRAINT payment_obligations_deposit_amount_ck;
ALTER TABLE payment_obligations
  ADD CONSTRAINT payment_obligations_deposit_amount_ck CHECK (
    (payment_plan = 'FULL' AND deposit_amount IS NULL)
    OR
    (payment_plan = 'DEPOSIT_AND_BALANCE'
      AND deposit_amount IS NOT NULL
      AND deposit_amount >= round(amount_due * 0.50, 2)
      AND deposit_amount < amount_due)
  );
