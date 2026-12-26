DO $owner$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM roles WHERE code = 'OWNER' AND is_system = true) THEN
    RAISE EXCEPTION 'System OWNER role must exist before System Backup permissions are granted';
  END IF;
END;
$owner$;

INSERT INTO permissions (code, description)
VALUES
  ('system.backup.read', 'Membaca status dan riwayat backup serta restore.'),
  ('system.backup.create', 'Meminta backup manual terenkripsi melalui CMS.'),
  ('system.backup.download', 'Mengunduh recovery bundle terverifikasi secara privat.'),
  ('system.backup.restore', 'Mengunggah, memverifikasi, dan mengonfirmasi pemulihan sistem melalui CMS.')
ON CONFLICT (code) DO NOTHING;

INSERT INTO role_permissions (role_id, permission_id)
SELECT role.id, permission.id
FROM roles role
INNER JOIN permissions permission
  ON permission.code IN ('system.backup.read', 'system.backup.create', 'system.backup.download', 'system.backup.restore')
WHERE role.code = 'OWNER' AND role.is_system = true
ON CONFLICT (role_id, permission_id) DO NOTHING;
