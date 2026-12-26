-- Participant contact details are exposed only through an explicit per-user grant.
-- OWNER authorization continues to use the existing MFA-protected system bypass.
INSERT INTO permissions (code, description)
VALUES (
  'participant.pii.read',
  'Membaca nama dan kontak peserta untuk kebutuhan operasional yang sah, termasuk pengingat pelunasan.'
)
ON CONFLICT (code) DO NOTHING;

DELETE FROM role_permissions
WHERE permission_id = (SELECT id FROM permissions WHERE code = 'participant.pii.read');
