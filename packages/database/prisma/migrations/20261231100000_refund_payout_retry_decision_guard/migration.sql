-- Refund payout retry restores PROCESSING -> APPROVED after a terminal FAILED
-- attempt. That is not a new participant Refund decision; the payout lifecycle
-- guard independently requires all attempts terminal and no canonical payout.
-- Keep the REQUESTED -> APPROVED/REJECTED decision guard strict.
CREATE OR REPLACE FUNCTION guard_participant_refund_decision()
RETURNS trigger LANGUAGE plpgsql AS $function$
BEGIN
  IF NEW.status IS DISTINCT FROM OLD.status AND NEW.status IN ('APPROVED', 'REJECTED')
     AND NEW.booking_participant_id IS NOT NULL THEN
    IF OLD.status = 'PROCESSING' AND NEW.status = 'APPROVED' THEN
      RETURN NEW;
    END IF;

    IF OLD.status <> 'REQUESTED' OR NEW.decided_by_user_id IS NULL
       OR NEW.decided_at IS NULL OR NEW.decision_reason IS NULL
       OR LENGTH(BTRIM(NEW.decision_reason)) < 8
       OR LENGTH(BTRIM(NEW.decision_reason)) > 240 THEN
      RAISE EXCEPTION USING ERRCODE = '23514',
        MESSAGE = 'Participant Refund decision requires REQUESTED state, actor, timestamp and valid reason';
    END IF;
    IF NEW.status = 'APPROVED' AND NEW.approved_amount IS DISTINCT FROM NEW.requested_amount THEN
      RAISE EXCEPTION USING ERRCODE = '23514',
        MESSAGE = 'Approved participant Refund amount must equal server-calculated requested amount';
    END IF;
    IF NEW.status = 'REJECTED' AND NEW.approved_amount IS NOT NULL THEN
      RAISE EXCEPTION USING ERRCODE = '23514',
        MESSAGE = 'Rejected participant Refund cannot have an approved amount';
    END IF;
  END IF;
  RETURN NEW;
END;
$function$;
