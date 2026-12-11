-- M2G: explicit AuditEvent actor provenance.
-- Backfill only the identity that can be proven by the existing actor_user_id.
-- Historical rows with no actor_user_id remain unattributed; never infer a worker,
-- provider, bootstrap, or human actor from action/request text or timestamps.

ALTER TABLE audit_events
  ADD COLUMN actor_type VARCHAR(24),
  ADD COLUMN actor_reference VARCHAR(160);

UPDATE audit_events
SET actor_type = 'HUMAN'
WHERE actor_user_id IS NOT NULL;

ALTER TABLE audit_events
  ADD CONSTRAINT audit_events_actor_provenance_ck CHECK (
    (actor_type IS NULL AND actor_user_id IS NULL AND actor_reference IS NULL)
    OR
    (actor_type = 'HUMAN' AND actor_user_id IS NOT NULL AND actor_reference IS NULL)
    OR
    (actor_type IN ('SYSTEM_WORKER', 'PROVIDER', 'BOOTSTRAP')
      AND actor_user_id IS NULL
      AND actor_reference IS NOT NULL
      AND length(btrim(actor_reference)) > 0)
  );

CREATE INDEX audit_events_actor_type_created_idx
  ON audit_events (actor_type, created_at DESC);

CREATE INDEX audit_events_actor_reference_created_idx
  ON audit_events (actor_reference, created_at DESC)
  WHERE actor_reference IS NOT NULL;

CREATE OR REPLACE FUNCTION enforce_audit_event_actor_provenance()
RETURNS trigger
LANGUAGE plpgsql
AS $function$
BEGIN
  IF NEW.actor_type IS NULL THEN
    RAISE EXCEPTION USING ERRCODE = '23514',
      MESSAGE = 'New AuditEvent requires explicit actor provenance';
  END IF;

  IF NEW.actor_type = 'HUMAN' THEN
    IF NEW.actor_user_id IS NULL OR NEW.actor_reference IS NOT NULL THEN
      RAISE EXCEPTION USING ERRCODE = '23514',
        MESSAGE = 'HUMAN AuditEvent requires actor_user_id and forbids actor_reference';
    END IF;
  ELSIF NEW.actor_type IN ('SYSTEM_WORKER', 'PROVIDER', 'BOOTSTRAP') THEN
    IF NEW.actor_user_id IS NOT NULL
       OR NEW.actor_reference IS NULL
       OR length(btrim(NEW.actor_reference)) = 0 THEN
      RAISE EXCEPTION USING ERRCODE = '23514',
        MESSAGE = 'Non-human AuditEvent requires nonblank actor_reference and no actor_user_id';
    END IF;
  ELSE
    RAISE EXCEPTION USING ERRCODE = '23514',
      MESSAGE = 'Unsupported AuditEvent actor_type';
  END IF;

  RETURN NEW;
END;
$function$;

CREATE TRIGGER audit_events_actor_provenance_required
BEFORE INSERT ON audit_events
FOR EACH ROW
EXECUTE FUNCTION enforce_audit_event_actor_provenance();
