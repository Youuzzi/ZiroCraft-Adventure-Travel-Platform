DO $required_roles$
BEGIN
  IF EXISTS (SELECT 1 FROM roles WHERE code IN ('OWNER', 'ADMIN') AND is_system = false) THEN
    RAISE EXCEPTION 'OWNER and ADMIN role codes are reserved for ZiroCraft system roles';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM roles WHERE code = 'OWNER' AND is_system = true)
     OR NOT EXISTS (SELECT 1 FROM roles WHERE code = 'ADMIN' AND is_system = true) THEN
    RAISE EXCEPTION 'System OWNER and ADMIN roles must exist before Scheduling permissions are granted';
  END IF;
END;
$required_roles$;

INSERT INTO permissions (code, description)
VALUES
  ('scheduling.departure.create', 'Membuat Departure dengan validasi produk, paket, jadwal, dan kapasitas.'),
  ('scheduling.departure.update', 'Mengubah jadwal dan kapasitas Departure sesuai state serta allocation aktif.'),
  ('scheduling.departure.meeting_point.manage', 'Mengelola mapping Meeting Point dan itinerary pada Departure Open Trip.'),
  ('scheduling.departure.cancel', 'Membatalkan Departure sebagai operator dengan step-up, reason, dan resolution.')
ON CONFLICT (code) DO NOTHING;

INSERT INTO role_permissions (role_id, permission_id)
SELECT role.id, permission.id
FROM roles role
INNER JOIN permissions permission
  ON permission.code IN (
    'scheduling.departure.create',
    'scheduling.departure.update',
    'scheduling.departure.meeting_point.manage',
    'scheduling.departure.cancel'
  )
WHERE role.code IN ('OWNER', 'ADMIN') AND role.is_system = true
ON CONFLICT (role_id, permission_id) DO NOTHING;
