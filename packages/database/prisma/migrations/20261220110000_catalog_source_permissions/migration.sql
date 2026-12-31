-- OWNER and ADMIN both manage operational Catalog source data for Destinations and Experience Categories.
-- This grant is intentionally limited to these two source domains.
DO $required_roles$
BEGIN
  IF EXISTS (
    SELECT 1 FROM roles
    WHERE code IN ('OWNER', 'ADMIN') AND is_system = false
  ) THEN
    RAISE EXCEPTION 'OWNER and ADMIN role codes are reserved for ZiroCraft system roles';
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM roles
    WHERE code = 'OWNER' AND is_system = true
  ) THEN
    RAISE EXCEPTION 'System OWNER role must exist before Catalog permissions are granted';
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM roles
    WHERE code = 'ADMIN' AND is_system = true
  ) THEN
    RAISE EXCEPTION 'System ADMIN role must exist before Catalog permissions are granted';
  END IF;
END;
$required_roles$;

INSERT INTO permissions (code, description)
VALUES
  ('catalog.destination.read', 'Membaca source data destinasi wisata.'),
  ('catalog.destination.manage', 'Membuat, mengubah, mengaktifkan, menonaktifkan, dan mengarsipkan destinasi wisata.'),
  ('catalog.experience_category.read', 'Membaca source data kategori pengalaman wisata.'),
  ('catalog.experience_category.manage', 'Membuat, mengubah, mengaktifkan, menonaktifkan, dan mengarsipkan kategori pengalaman wisata.')
ON CONFLICT (code) DO NOTHING;

INSERT INTO role_permissions (role_id, permission_id)
SELECT role.id, permission.id
FROM roles role
INNER JOIN permissions permission
  ON permission.code IN (
    'catalog.destination.read',
    'catalog.destination.manage',
    'catalog.experience_category.read',
    'catalog.experience_category.manage'
  )
WHERE role.code IN ('OWNER', 'ADMIN') AND role.is_system = true
ON CONFLICT (role_id, permission_id) DO NOTHING;
