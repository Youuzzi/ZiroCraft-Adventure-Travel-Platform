INSERT INTO permissions (code, description)
VALUES ('payment.refund.approve', 'Menyetujui atau menolak Refund peserta dengan nominal yang dihitung server.')
ON CONFLICT (code) DO NOTHING;

-- No role-wide grant: Owner delegates this capability to individual Admin accounts.
DELETE FROM role_permissions
WHERE permission_id IN (SELECT id FROM permissions WHERE code = 'payment.refund.approve');

CREATE OR REPLACE FUNCTION guard_participant_refund_decision()
RETURNS trigger LANGUAGE plpgsql AS $function$
BEGIN
  IF NEW.status IS DISTINCT FROM OLD.status AND NEW.status IN ('APPROVED', 'REJECTED')
     AND NEW.booking_participant_id IS NOT NULL THEN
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

CREATE TRIGGER participant_refund_decision_guard
BEFORE UPDATE ON refunds
FOR EACH ROW EXECUTE FUNCTION guard_participant_refund_decision();
