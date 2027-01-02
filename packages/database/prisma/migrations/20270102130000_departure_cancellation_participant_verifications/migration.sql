BEGIN;

CREATE TABLE departure_cancellation_participant_verifications (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  departure_cancellation_participant_remedy_id UUID NOT NULL,
  action VARCHAR(24) NOT NULL,
  target_departure_id UUID,
  verified_by_user_id UUID NOT NULL,
  reason_hash CHAR(64) NOT NULL,
  verified_at TIMESTAMPTZ(6) NOT NULL DEFAULT clock_timestamp(),
  expires_at TIMESTAMPTZ(6) NOT NULL,
  consumed_at TIMESTAMPTZ(6),
  CONSTRAINT dcp_verification_remedy_fk
    FOREIGN KEY (departure_cancellation_participant_remedy_id)
    REFERENCES departure_cancellation_participant_remedies(id)
    ON DELETE RESTRICT ON UPDATE RESTRICT,
  CONSTRAINT dcp_verification_target_departure_fk
    FOREIGN KEY (target_departure_id)
    REFERENCES departures(id)
    ON DELETE RESTRICT ON UPDATE RESTRICT,
  CONSTRAINT dcp_verification_actor_fk
    FOREIGN KEY (verified_by_user_id)
    REFERENCES users(id)
    ON DELETE RESTRICT ON UPDATE RESTRICT,
  CONSTRAINT dcp_verification_action_ck
    CHECK (action IN ('OFFER_REPLACEMENT', 'FULL_REFUND', 'ACCEPT', 'DECLINE')),
  CONSTRAINT dcp_verification_target_ck
    CHECK (
      (action = 'FULL_REFUND' AND target_departure_id IS NULL)
      OR (action <> 'FULL_REFUND' AND target_departure_id IS NOT NULL)
    ),
  CONSTRAINT dcp_verification_reason_hash_ck
    CHECK (reason_hash ~ '^[0-9a-f]{64}$'),
  CONSTRAINT dcp_verification_expiry_ck
    CHECK (expires_at > verified_at AND expires_at <= verified_at + INTERVAL '5 minutes'),
  CONSTRAINT dcp_verification_consumed_ck
    CHECK (consumed_at IS NULL OR consumed_at >= verified_at)
);

CREATE INDEX dcp_verification_pending_lookup_idx
  ON departure_cancellation_participant_verifications (
    departure_cancellation_participant_remedy_id,
    action,
    target_departure_id,
    verified_by_user_id,
    expires_at
  )
  WHERE consumed_at IS NULL;

COMMIT;
