-- Booking read access is intentionally separate from Departure schedule/capacity access.
DO $required_roles$
BEGIN
  IF EXISTS (SELECT 1 FROM roles WHERE code IN ('OWNER', 'ADMIN') AND is_system = false) THEN
    RAISE EXCEPTION 'OWNER and ADMIN role codes are reserved for ZiroCraft system roles';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM roles WHERE code = 'OWNER' AND is_system = true)
     OR NOT EXISTS (SELECT 1 FROM roles WHERE code = 'ADMIN' AND is_system = true) THEN
    RAISE EXCEPTION 'System OWNER and ADMIN roles must exist before Booking permissions are granted';
  END IF;
END;
$required_roles$;

INSERT INTO permissions (code, description)
VALUES ('booking.read', 'Membaca Booking yang telah dikonfirmasi melalui pembayaran terverifikasi, termasuk ringkasan Booker dan pembayaran.')
ON CONFLICT (code) DO NOTHING;

INSERT INTO role_permissions (role_id, permission_id)
SELECT role.id, permission.id
FROM roles role
INNER JOIN permissions permission ON permission.code = 'booking.read'
WHERE role.code IN ('OWNER', 'ADMIN') AND role.is_system = true
ON CONFLICT (role_id, permission_id) DO NOTHING;
