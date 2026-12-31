BEGIN;
DO $whatsapp_recipient_storage$
DECLARE
  v_outbox_id UUID := gen_random_uuid();
  v_rejected BOOLEAN := FALSE;
BEGIN
  INSERT INTO outbox_messages (
    id, deduplication_key, event_type, aggregate_type, aggregate_id, payload, status
  ) VALUES (
    v_outbox_id, 'whatsapp-storage-test:' || gen_random_uuid()::text,
    'WHATSAPP_TEST', 'TEST', gen_random_uuid(), '{}'::jsonb, 'PENDING'
  );

  -- Plaintext WhatsApp recipients must be rejected even when legacy fields are populated.
  BEGIN
    INSERT INTO notification_deliveries (
      outbox_message_id, recipient, recipient_normalized, channel, status
    ) VALUES (
      v_outbox_id, '+6281234567890', '+6281234567890', 'WHATSAPP', 'PENDING'
    );
  EXCEPTION WHEN check_violation THEN
    v_rejected := TRUE;
  END;
  IF NOT v_rejected THEN
    RAISE EXCEPTION 'WhatsApp plaintext recipient storage was accepted';
  END IF;

  -- Encrypted storage without a lookup hash must also be rejected.
  v_rejected := FALSE;
  BEGIN
    INSERT INTO notification_deliveries (
      outbox_message_id, recipient_ciphertext, recipient_masked, channel, status
    ) VALUES (
      v_outbox_id, 'v1.fixture.ciphertext', '+62*********90', 'WHATSAPP', 'PENDING'
    );
  EXCEPTION WHEN check_violation THEN
    v_rejected := TRUE;
  END;
  IF NOT v_rejected THEN
    RAISE EXCEPTION 'WhatsApp encrypted recipient without lookup hash was accepted';
  END IF;

  INSERT INTO notification_deliveries (
    outbox_message_id, recipient_ciphertext, recipient_lookup_hash,
    recipient_masked, channel, status
  ) VALUES (
    v_outbox_id, 'v1.fixture.ciphertext', repeat('a', 64),
    '+62*********90', 'WHATSAPP', 'PENDING'
  );

  -- The partial unique index makes retries/deduplication stable without plaintext.
  v_rejected := FALSE;
  BEGIN
    INSERT INTO notification_deliveries (
      outbox_message_id, recipient_ciphertext, recipient_lookup_hash,
      recipient_masked, channel, status
    ) VALUES (
      v_outbox_id, 'v1.other-ciphertext', repeat('a', 64),
      '+62*********90', 'WHATSAPP', 'PENDING'
    );
  EXCEPTION WHEN unique_violation THEN
    v_rejected := TRUE;
  END;
  IF NOT v_rejected THEN
    RAISE EXCEPTION 'Duplicate WhatsApp delivery recipient was accepted';
  END IF;

  -- Non-WhatsApp channels retain the existing recipient representation.
  INSERT INTO notification_deliveries (
    outbox_message_id, recipient, recipient_normalized, channel, status
  ) VALUES (
    v_outbox_id, 'owner@example.test', 'owner@example.test', 'EMAIL', 'PENDING'
  );
END;
$whatsapp_recipient_storage$;
ROLLBACK;
