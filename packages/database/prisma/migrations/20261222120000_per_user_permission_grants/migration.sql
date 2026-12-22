-- Per-user Admin permissions. ADMIN no longer receives role-wide operational grants.
DO $required_roles$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM roles WHERE code = 'OWNER' AND is_system = true)
     OR NOT EXISTS (SELECT 1 FROM roles WHERE code = 'ADMIN' AND is_system = true) THEN
    RAISE EXCEPTION 'System OWNER and ADMIN roles must exist before per-user permissions are enabled';
  END IF;
END;
$required_roles$;

CREATE TABLE user_permission_grants (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE RESTRICT ON UPDATE RESTRICT,
  permission_id UUID NOT NULL REFERENCES permissions(id) ON DELETE RESTRICT ON UPDATE RESTRICT,
  granted_by_user_id UUID NOT NULL REFERENCES users(id) ON DELETE RESTRICT ON UPDATE RESTRICT,
  revoked_by_user_id UUID REFERENCES users(id) ON DELETE RESTRICT ON UPDATE RESTRICT,
  reason VARCHAR(240) NOT NULL,
  created_at TIMESTAMPTZ(6) NOT NULL DEFAULT NOW(),
  revoked_at TIMESTAMPTZ(6),
  CONSTRAINT user_permission_grants_revocation_pair_ck
    CHECK ((revoked_at IS NULL AND revoked_by_user_id IS NULL)
        OR (revoked_at IS NOT NULL AND revoked_by_user_id IS NOT NULL)),
  CONSTRAINT user_permission_grants_reason_ck CHECK (length(btrim(reason)) BETWEEN 8 AND 240)
);
CREATE UNIQUE INDEX user_permission_grants_one_active_uq
  ON user_permission_grants(user_id, permission_id) WHERE revoked_at IS NULL;
CREATE INDEX user_permission_grants_user_history_idx
  ON user_permission_grants(user_id, created_at DESC);

CREATE OR REPLACE FUNCTION guard_user_permission_grants_mutation()
RETURNS TRIGGER LANGUAGE plpgsql AS $$
BEGIN
  IF TG_OP = 'DELETE' THEN
    RAISE EXCEPTION 'User permission grant history is immutable; revoke instead' USING ERRCODE = '55000';
  END IF;
  IF TG_OP = 'INSERT' THEN
    IF NOT EXISTS (SELECT 1 FROM user_roles ur JOIN roles r ON r.id = ur.role_id
                   WHERE ur.user_id = NEW.user_id AND r.code = 'ADMIN' AND r.is_system = true) THEN
      RAISE EXCEPTION 'Permission grants may only target an ADMIN account' USING ERRCODE = '23514';
    END IF;
    IF NOT EXISTS (SELECT 1 FROM user_roles ur JOIN roles r ON r.id = ur.role_id
                   WHERE ur.user_id = NEW.granted_by_user_id AND r.code = 'OWNER' AND r.is_system = true) THEN
      RAISE EXCEPTION 'Only an OWNER may grant an Admin permission' USING ERRCODE = '23514';
    END IF;
    RETURN NEW;
  END IF;
  IF TG_OP = 'UPDATE' THEN
    IF OLD.revoked_at IS NOT NULL
       OR NEW.id IS DISTINCT FROM OLD.id
       OR NEW.user_id IS DISTINCT FROM OLD.user_id
       OR NEW.permission_id IS DISTINCT FROM OLD.permission_id
       OR NEW.granted_by_user_id IS DISTINCT FROM OLD.granted_by_user_id
       OR NEW.reason IS DISTINCT FROM OLD.reason
       OR NEW.created_at IS DISTINCT FROM OLD.created_at
       OR NEW.revoked_at IS NULL OR NEW.revoked_by_user_id IS NULL
       OR NOT EXISTS (SELECT 1 FROM user_roles ur JOIN roles r ON r.id = ur.role_id
                      WHERE ur.user_id = NEW.revoked_by_user_id AND r.code = 'OWNER' AND r.is_system = true) THEN
      RAISE EXCEPTION 'User permission grant rows may only be revoked once by OWNER' USING ERRCODE = '55000';
    END IF;
    RETURN NEW;
  END IF;
  RETURN NEW;
END;
$$;
CREATE TRIGGER user_permission_grants_guard
BEFORE INSERT OR UPDATE OR DELETE ON user_permission_grants
FOR EACH ROW EXECUTE FUNCTION guard_user_permission_grants_mutation();

INSERT INTO permissions (code, description)
VALUES
  ('identity.permission.read', 'Membaca katalog permission dan assignment permission per akun Admin.'),
  ('identity.permission.manage', 'Memberikan atau mencabut permission individual pada akun Admin.')
ON CONFLICT (code) DO NOTHING;

INSERT INTO role_permissions (role_id, permission_id)
SELECT role.id, permission.id
FROM roles role CROSS JOIN permissions permission
WHERE role.code = 'OWNER' AND role.is_system = true
  AND permission.code IN ('identity.permission.read', 'identity.permission.manage')
ON CONFLICT (role_id, permission_id) DO NOTHING;

DELETE FROM role_permissions
WHERE role_id = (SELECT id FROM roles WHERE code = 'ADMIN' AND is_system = true);
