-- OWNER and ADMIN receive source-management permissions for Navigation, FAQ, and Gallery
-- following the explicit Owner approval recorded in SecuritySpecification.md §3.1.
DO $reserved_roles$
BEGIN
  IF EXISTS (
    SELECT 1 FROM roles
    WHERE code IN ('OWNER', 'ADMIN') AND is_system = false
  ) THEN
    RAISE EXCEPTION 'OWNER and ADMIN role codes are reserved for ZiroCraft system roles';
  END IF;
END;
$reserved_roles$;

INSERT INTO permissions (code, description)
VALUES
  ('cms.navigation.read', 'Membaca source menu dan item navigasi CMS.'),
  ('cms.navigation.manage', 'Mengelola item menu navigasi CMS.'),
  ('cms.faq.read', 'Membaca source FAQ CMS.'),
  ('cms.faq.manage', 'Mengelola source FAQ CMS.'),
  ('cms.gallery.read', 'Membaca metadata album dan item galeri CMS.'),
  ('cms.gallery.manage', 'Mengelola album dan item galeri CMS.')
ON CONFLICT (code) DO NOTHING;

INSERT INTO role_permissions (role_id, permission_id)
SELECT role.id, permission.id
FROM roles role
INNER JOIN permissions permission ON permission.code IN (
  'cms.navigation.read',
  'cms.navigation.manage',
  'cms.faq.read',
  'cms.faq.manage',
  'cms.gallery.read',
  'cms.gallery.manage'
)
WHERE role.code IN ('OWNER', 'ADMIN') AND role.is_system = true
ON CONFLICT (role_id, permission_id) DO NOTHING;
