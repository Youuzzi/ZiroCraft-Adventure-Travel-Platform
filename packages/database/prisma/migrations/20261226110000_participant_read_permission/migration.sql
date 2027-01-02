-- Operational participant access is granted per Admin account, never role-wide.
INSERT INTO permissions (code, description)
VALUES (
  'participant.read',
  'Membaca data operasional minimum peserta pada Participants workspace tanpa membuka PII atau identitas penuh.'
)
ON CONFLICT (code) DO NOTHING;

DELETE FROM role_permissions
WHERE permission_id = (SELECT id FROM permissions WHERE code = 'participant.read');
