-- Customer cancellation intake and decision are separate delegated capabilities.
DO $required_roles$
BEGIN
  IF EXISTS (SELECT 1 FROM roles WHERE code IN ('OWNER', 'ADMIN') AND is_system = false) THEN
    RAISE EXCEPTION 'OWNER and ADMIN role codes are reserved for ZiroCraft system roles';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM roles WHERE code = 'OWNER' AND is_system = true)
     OR NOT EXISTS (SELECT 1 FROM roles WHERE code = 'ADMIN' AND is_system = true) THEN
    RAISE EXCEPTION 'System OWNER and ADMIN roles must exist before Booking cancellation permissions are registered';
  END IF;
END;
$required_roles$;

INSERT INTO permissions (code, description)
VALUES
  ('booking.cancellation.create', 'Mencatat permintaan pembatalan pelanggan pada scope Booking atau peserta.'),
  ('booking.cancellation.review', 'Membaca dan memutuskan permintaan pembatalan pelanggan sesuai kebijakan bisnis.')
ON CONFLICT (code) DO NOTHING;

-- No role-wide grant: Owner delegates each capability to individual Admin accounts.
DELETE FROM role_permissions
WHERE permission_id IN (
  SELECT id FROM permissions
  WHERE code IN ('booking.cancellation.create', 'booking.cancellation.review')
);
