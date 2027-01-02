-- CrewProfile and Departure crew roster are routine V1 operations for OWNER and ADMIN.
-- Private crew contact access remains OWNER-only by default and separately audited.
DO $required_roles$
BEGIN
  IF EXISTS (SELECT 1 FROM roles WHERE code IN ('OWNER', 'ADMIN') AND is_system = false) THEN
    RAISE EXCEPTION 'OWNER and ADMIN role codes are reserved for ZiroCraft system roles';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM roles WHERE code = 'OWNER' AND is_system = true)
     OR NOT EXISTS (SELECT 1 FROM roles WHERE code = 'ADMIN' AND is_system = true) THEN
    RAISE EXCEPTION 'System OWNER and ADMIN roles must exist before Crew permissions are granted';
  END IF;
END;
$required_roles$;

INSERT INTO permissions (code, description)
VALUES
  ('crew.read', 'Membaca field operasional CrewProfile.'),
  ('crew.manage', 'Membuat, mengubah, dan menonaktifkan CrewProfile.'),
  ('operations.crew.roster.read', 'Membaca roster kru pada Departure yang berwenang.'),
  ('operations.crew.roster.manage', 'Mengelola roster kru pada Departure yang berwenang.'),
  ('crew.pii.read', 'Membaca kontak privat kru dalam scope Departure dengan alasan dan audit.')
ON CONFLICT (code) DO NOTHING;

INSERT INTO role_permissions (role_id, permission_id)
SELECT role.id, permission.id
FROM roles role
INNER JOIN permissions permission
  ON permission.code IN (
    'crew.read',
    'crew.manage',
    'operations.crew.roster.read',
    'operations.crew.roster.manage'
  )
WHERE role.code IN ('OWNER', 'ADMIN') AND role.is_system = true
ON CONFLICT (role_id, permission_id) DO NOTHING;

INSERT INTO role_permissions (role_id, permission_id)
SELECT role.id, permission.id
FROM roles role
INNER JOIN permissions permission ON permission.code = 'crew.pii.read'
WHERE role.code = 'OWNER' AND role.is_system = true
ON CONFLICT (role_id, permission_id) DO NOTHING;
