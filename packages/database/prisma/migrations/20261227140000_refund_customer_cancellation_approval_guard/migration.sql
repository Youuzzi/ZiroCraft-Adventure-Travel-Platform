-- A customer-cancellation Refund is only valid after the cancellation request
-- has been approved and the participant has entered the CANCELLED lifecycle state.
-- Operator-cancellation Refunds remain governed by DepartureCancellationResolution.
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

CREATE TRIGGER refund_customer_cancellation_approval_guard
  BEFORE INSERT OR UPDATE OF booking_id, booking_participant_id, booking_cancellation_request_id
  ON refunds
  FOR EACH ROW EXECUTE FUNCTION validate_refund_customer_cancellation_approval();


-- The payout path is a separate trust boundary: block both attempt creation
-- and canonical payout insertion if a customer cancellation is no longer valid.
CREATE OR REPLACE FUNCTION validate_refund_payout_customer_cancellation_approval() RETURNS trigger
LANGUAGE plpgsql
AS $function$
DECLARE
  refund_booking_id UUID;
  refund_participant_id UUID;
  cancellation_request_id UUID;
  cancellation_status VARCHAR(24);
  cancellation_scope VARCHAR(24);
  cancellation_participant_id UUID;
  cancellation_requested_by_type VARCHAR(24);
  participant_status VARCHAR(24);
BEGIN
  SELECT refund.booking_id, refund.booking_participant_id, refund.booking_cancellation_request_id
    INTO refund_booking_id, refund_participant_id, cancellation_request_id
  FROM refunds refund WHERE refund.id = NEW.refund_id;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'refund payout requires an existing Refund';
  END IF;
  IF cancellation_request_id IS NULL THEN
    RETURN NEW;
  END IF;

  SELECT cancellation.status, cancellation.scope_type, cancellation.participant_id,
         cancellation.requested_by_type, participant.status
    INTO cancellation_status, cancellation_scope, cancellation_participant_id,
         cancellation_requested_by_type, participant_status
  FROM booking_cancellation_requests cancellation
  JOIN booking_participants participant
    ON participant.id = refund_participant_id
   AND participant.booking_id = refund_booking_id
  WHERE cancellation.id = cancellation_request_id
    AND cancellation.booking_id = refund_booking_id;

  IF NOT FOUND
    OR cancellation_status IS DISTINCT FROM 'APPROVED'
    OR cancellation_requested_by_type IS DISTINCT FROM 'CUSTOMER'
    OR participant_status IS DISTINCT FROM 'CANCELLED'
    OR cancellation_scope NOT IN ('BOOKING', 'PARTICIPANT')
    OR (cancellation_scope = 'PARTICIPANT' AND cancellation_participant_id IS DISTINCT FROM refund_participant_id) THEN
    RAISE EXCEPTION 'refund payout requires approved customer cancellation and cancelled participant';
  END IF;
  RETURN NEW;
END;
$function$;

CREATE TRIGGER refund_payout_attempt_customer_cancellation_approval_guard
  BEFORE INSERT OR UPDATE OF refund_id ON refund_payout_attempts
  FOR EACH ROW EXECUTE FUNCTION validate_refund_payout_customer_cancellation_approval();

CREATE TRIGGER refund_payout_customer_cancellation_approval_guard
  BEFORE INSERT OR UPDATE OF refund_id ON refund_payouts
  FOR EACH ROW EXECUTE FUNCTION validate_refund_payout_customer_cancellation_approval();
