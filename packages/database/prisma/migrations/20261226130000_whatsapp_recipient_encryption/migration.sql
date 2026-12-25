-- WhatsApp recipient values must never remain in plaintext delivery columns.
-- Existing WhatsApp rows require an application-keyed encryption backfill; fail closed
-- rather than silently dropping or retaining their plaintext values.
DO $whatsapp_recipient_legacy_guard$
BEGIN
  IF EXISTS (
    SELECT 1
    FROM notification_deliveries
    WHERE channel = 'WHATSAPP'
  ) THEN
    RAISE EXCEPTION
      'WHATSAPP_RECIPIENT_ENCRYPTION_BACKFILL_REQUIRED: migrate existing WhatsApp recipients with the configured PII encryption and lookup HMAC keys before applying this migration';
  END IF;
END;
$whatsapp_recipient_legacy_guard$;

ALTER TABLE notification_deliveries
  ALTER COLUMN recipient DROP NOT NULL,
  ALTER COLUMN recipient_normalized DROP NOT NULL,
  ADD COLUMN recipient_ciphertext TEXT,
  ADD COLUMN recipient_lookup_hash VARCHAR(64),
  ADD COLUMN recipient_masked VARCHAR(32);

ALTER TABLE notification_deliveries
  ADD CONSTRAINT notification_deliveries_recipient_storage_ck
  CHECK (
    (
      channel = 'WHATSAPP'
      AND recipient IS NULL
      AND recipient_normalized IS NULL
      AND recipient_ciphertext IS NOT NULL
      AND length(recipient_ciphertext) > 0
      AND recipient_lookup_hash IS NOT NULL
      AND recipient_lookup_hash ~ '^[0-9a-f]{64}$'
      AND recipient_masked IS NOT NULL
    )
    OR
    (
      channel <> 'WHATSAPP'
      AND recipient IS NOT NULL
      AND recipient_normalized IS NOT NULL
      AND recipient_ciphertext IS NULL
      AND recipient_lookup_hash IS NULL
      AND recipient_masked IS NULL
    )
  );

-- Keep WhatsApp idempotency independent of the plaintext recipient columns.
CREATE UNIQUE INDEX notification_deliveries_whatsapp_recipient_key
  ON notification_deliveries (outbox_message_id, recipient_lookup_hash, channel)
  WHERE channel = 'WHATSAPP';
