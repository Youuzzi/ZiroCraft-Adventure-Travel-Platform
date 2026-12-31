-- Distinguish provider acceptance, provider send, delivery and read receipts.
-- A read receipt implies the message was delivered, so both terminal receipt states
-- require delivered_at while ACCEPTED and SENT must keep it NULL.
ALTER TABLE notification_deliveries
  DROP CONSTRAINT notification_deliveries_status_ck,
  DROP CONSTRAINT notification_deliveries_delivered_at_ck,
  ADD CONSTRAINT notification_deliveries_status_ck
    CHECK (status IN ('PENDING', 'PROCESSING', 'ACCEPTED', 'SENT', 'RETRY_WAIT', 'DELIVERED', 'READ', 'FAILED', 'CANCELLED')),
  ADD CONSTRAINT notification_deliveries_delivered_at_ck
    CHECK ((status IN ('DELIVERED', 'READ')) = (delivered_at IS NOT NULL));
