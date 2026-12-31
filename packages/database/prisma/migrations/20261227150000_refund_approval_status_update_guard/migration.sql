-- Close the direct status-update path that could approve a Refund without
-- passing RefundDecisionService. A REQUESTED -> REJECTED transition remains
-- permitted so an ineligible Refund can still be rejected.
CREATE OR REPLACE FUNCTION validate_refund_customer_cancellation_approval() RETURNS trigger
LANGUAGE plpgsql
AS $function$
DECLARE
  cancellation_status VARCHAR(24);
  cancellation_scope VARCHAR(24);
  cancellation_participant_id UUID;
  cancellation_requested_by_type VARCHAR(24);
  participant_status VARCHAR(24);
BEGIN
  IF TG_OP = 'UPDATE' THEN
    IF OLD.status = 'REQUESTED' AND NEW.status = 'REJECTED' THEN
      RETURN NEW;
    END IF;
  END IF;

  IF NEW.booking_cancellation_request_id IS NULL THEN
    RETURN NEW;
  END IF;

  SELECT cancellation.status, cancellation.scope_type, cancellation.participant_id,
         cancellation.requested_by_type, participant.status
    INTO cancellation_status, cancellation_scope, cancellation_participant_id,
         cancellation_requested_by_type, participant_status
  FROM booking_cancellation_requests cancellation
  JOIN booking_participants participant
    ON participant.id = NEW.booking_participant_id
   AND participant.booking_id = NEW.booking_id
  WHERE cancellation.id = NEW.booking_cancellation_request_id
    AND cancellation.booking_id = NEW.booking_id;

  IF NOT FOUND
    OR cancellation_status IS DISTINCT FROM 'APPROVED'
    OR cancellation_requested_by_type IS DISTINCT FROM 'CUSTOMER'
    OR participant_status IS DISTINCT FROM 'CANCELLED'
    OR cancellation_scope NOT IN ('BOOKING', 'PARTICIPANT')
    OR (cancellation_scope = 'PARTICIPANT' AND cancellation_participant_id IS DISTINCT FROM NEW.booking_participant_id) THEN
    RAISE EXCEPTION 'refund requires approved customer cancellation and cancelled participant';
  END IF;
  RETURN NEW;
END;
$function$;

DROP TRIGGER IF EXISTS refund_customer_cancellation_approval_guard ON refunds;
CREATE TRIGGER refund_customer_cancellation_approval_guard
  BEFORE INSERT OR UPDATE OF booking_id, booking_participant_id, booking_cancellation_request_id, status, approved_amount
  ON refunds
  FOR EACH ROW EXECUTE FUNCTION validate_refund_customer_cancellation_approval();
