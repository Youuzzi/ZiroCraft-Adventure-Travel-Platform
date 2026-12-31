-- Owner mengelola assignment role; Owner dan Admin dapat membaca katalog/assignment.
INSERT INTO permissions (code, description)
VALUES
  ('identity.role.read', 'Membaca katalog role dan assignment role staf.'),
  ('identity.role.manage', 'Memberikan atau mencabut role staf yang secara eksplisit dapat didelegasikan.')
ON CONFLICT (code) DO NOTHING;

DO $required_roles$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM roles WHERE code = 'OWNER' AND is_system = true) THEN
    RAISE EXCEPTION 'OWNER system role must exist before identity role delegation is enabled';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM roles WHERE code = 'ADMIN' AND is_system = true) THEN
    RAISE EXCEPTION 'ADMIN system role must exist before identity role delegation is enabled';
  END IF;
END;
$required_roles$;

INSERT INTO role_permissions (role_id, permission_id)
SELECT role.id, permission.id FROM roles role
INNER JOIN permissions permission ON permission.code IN ('identity.role.read', 'identity.role.manage')
WHERE role.code = 'OWNER' AND role.is_system = true
ON CONFLICT (role_id, permission_id) DO NOTHING;

INSERT INTO role_permissions (role_id, permission_id)
SELECT role.id, permission.id FROM roles role
INNER JOIN permissions permission ON permission.code = 'identity.role.read'
WHERE role.code = 'ADMIN' AND role.is_system = true
ON CONFLICT (role_id, permission_id) DO NOTHING;
