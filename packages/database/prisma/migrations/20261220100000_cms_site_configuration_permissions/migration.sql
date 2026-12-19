-- SiteConfiguration is installation-wide and Owner-only in the V1 baseline.
-- Admin access is intentionally not granted by this migration.
DO $reserved_owner$
BEGIN
  IF EXISTS (
    SELECT 1 FROM roles
    WHERE code = 'OWNER' AND is_system = false
  ) THEN
    RAISE EXCEPTION 'OWNER role code is reserved for the ZiroCraft system role';
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM roles
    WHERE code = 'OWNER' AND is_system = true
  ) THEN
    RAISE EXCEPTION 'System OWNER role must exist before SiteConfiguration permissions are granted';
  END IF;
END;
$reserved_owner$;

INSERT INTO permissions (code, description)
VALUES
  ('cms.site_configuration.read', 'Membaca konfigurasi website dan preview revisi SiteConfiguration.'),
  ('cms.site_configuration.manage', 'Mengubah draft, mempublikasikan, dan membatalkan publikasi SiteConfiguration.')
ON CONFLICT (code) DO NOTHING;

INSERT INTO role_permissions (role_id, permission_id)
SELECT role.id, permission.id
FROM roles role
INNER JOIN permissions permission
  ON permission.code IN ('cms.site_configuration.read', 'cms.site_configuration.manage')
WHERE role.code = 'OWNER' AND role.is_system = true
ON CONFLICT (role_id, permission_id) DO NOTHING;
