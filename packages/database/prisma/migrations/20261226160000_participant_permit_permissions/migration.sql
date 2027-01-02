-- Permit-code access is granted per Admin account; never role-wide.
INSERT INTO permissions (code, description)
VALUES
  ('participant.permit.read', 'Membaca kode izin peserta yang tercatat pada Departure operasional.'),
  ('participant.permit.manage', 'Mencatat atau memperbarui kode izin resmi peserta pada Departure operasional.')
ON CONFLICT (code) DO NOTHING;
