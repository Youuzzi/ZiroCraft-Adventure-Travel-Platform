ALTER TABLE audit_events
  ADD COLUMN actor_display_name VARCHAR(160);

UPDATE audit_events event
SET actor_display_name = actor.display_name
FROM users actor
WHERE event.actor_user_id = actor.id
  AND event.actor_display_name IS NULL;

INSERT INTO permissions (code, description)
VALUES ('audit.read', 'Membaca Audit Log immutable dengan filter dan detail event.')
ON CONFLICT (code) DO NOTHING;

INSERT INTO role_permissions (role_id, permission_id)
SELECT role.id, permission.id
FROM roles role CROSS JOIN permissions permission
WHERE role.code = 'OWNER' AND role.is_system = true
  AND permission.code = 'audit.read'
ON CONFLICT (role_id, permission_id) DO NOTHING;

CREATE OR REPLACE FUNCTION snapshot_audit_actor_display_name()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public
AS $$
BEGIN
  IF NEW.actor_user_id IS NOT NULL THEN
    SELECT actor.display_name
      INTO NEW.actor_display_name
    FROM public.users actor
    WHERE actor.id = NEW.actor_user_id;
  END IF;
  RETURN NEW;
END;
$$;

REVOKE ALL ON FUNCTION snapshot_audit_actor_display_name() FROM PUBLIC;
CREATE TRIGGER audit_events_actor_display_name_snapshot
BEFORE INSERT ON audit_events
FOR EACH ROW EXECUTE FUNCTION snapshot_audit_actor_display_name();
