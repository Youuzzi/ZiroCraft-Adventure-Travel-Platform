-- Provision the narrowly scoped staff lifecycle permissions for individual Admin grants.
-- OWNER remains protected by the system authority; lifecycle targets are constrained in the service.
INSERT INTO permissions (code, description)
VALUES
  ('identity.user.manage', 'Mensuspend, mengaktifkan kembali, atau menonaktifkan akun ADMIN.'),
  ('identity.session.revoke', 'Mencabut seluruh sesi akun ADMIN lain.')
ON CONFLICT (code) DO NOTHING;
