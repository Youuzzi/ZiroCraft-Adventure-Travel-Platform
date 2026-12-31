-- Baseline CMS and Media grants for the installation-level Owner and Admin roles.
-- Owner is not a platform administrator and receives no operational or Finance grants here.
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
  ('cms.page.read', 'Membaca halaman dan revisi CMS dalam scope instalasi.'),
  ('cms.page.create', 'Membuat draf halaman CMS.'),
  ('cms.page.update', 'Mengubah draf halaman CMS dengan pemeriksaan revisi.'),
  ('cms.page.preview', 'Melihat preview draf halaman CMS secara privat.'),
  ('cms.page.publish', 'Menerbitkan atau membatalkan publikasi halaman CMS.'),
  ('cms.media.read', 'Membaca metadata media dengan purpose CMS_CONTENT.'),
  ('cms.media.upload', 'Mengunggah media CMS ke private quarantine.'),
  ('cms.media.manage', 'Melakukan rescan dan persetujuan visibilitas publik media CMS.'),
  ('cms.team_member.read', 'Membaca profil Tim/Pemandu CMS.'),
  ('cms.team_member.create', 'Membuat draf profil Tim/Pemandu.'),
  ('cms.team_member.preview', 'Melihat preview privat revisi profil Tim/Pemandu.'),
  ('cms.team_member.update', 'Mengubah draf profil Tim/Pemandu.'),
  ('cms.team_member.publish', 'Menerbitkan atau membatalkan publikasi profil Tim/Pemandu.'),
  ('cms.team_member.archive', 'Mengarsipkan profil Tim/Pemandu.'),
  ('cms.team_member.reorder', 'Mengubah urutan profil Tim/Pemandu.')
ON CONFLICT (code) DO NOTHING;

INSERT INTO roles (code, name, description, is_system)
VALUES
  ('OWNER', 'Owner', 'Pemilik instalasi klien; hak akses mengikuti grants eksplisit dan tidak otomatis mencakup seluruh operasi bisnis.', true),
  ('ADMIN', 'Admin', 'Staf Admin instalasi dengan hak pengelolaan CMS; tidak memperoleh Finance atau operasi bisnis secara implisit.', true)
ON CONFLICT (code) DO NOTHING;

WITH role_grants(role_code, permission_code) AS (
  VALUES
    ('OWNER', 'cms.page.read'),
    ('OWNER', 'cms.page.create'),
    ('OWNER', 'cms.page.update'),
    ('OWNER', 'cms.page.preview'),
    ('OWNER', 'cms.page.publish'),
    ('OWNER', 'cms.media.read'),
    ('OWNER', 'cms.media.upload'),
    ('OWNER', 'cms.media.manage'),
    ('OWNER', 'cms.team_member.read'),
    ('OWNER', 'cms.team_member.create'),
    ('OWNER', 'cms.team_member.preview'),
    ('OWNER', 'cms.team_member.update'),
    ('OWNER', 'cms.team_member.publish'),
    ('OWNER', 'cms.team_member.archive'),
    ('OWNER', 'cms.team_member.reorder'),
    ('ADMIN', 'cms.page.read'),
    ('ADMIN', 'cms.page.create'),
    ('ADMIN', 'cms.page.update'),
    ('ADMIN', 'cms.page.preview'),
    ('ADMIN', 'cms.page.publish'),
    ('ADMIN', 'cms.media.read'),
    ('ADMIN', 'cms.media.upload'),
    ('ADMIN', 'cms.team_member.read'),
    ('ADMIN', 'cms.team_member.create'),
    ('ADMIN', 'cms.team_member.preview'),
    ('ADMIN', 'cms.team_member.update'),
    ('ADMIN', 'cms.team_member.publish'),
    ('ADMIN', 'cms.team_member.archive'),
    ('ADMIN', 'cms.team_member.reorder')
)
INSERT INTO role_permissions (role_id, permission_id)
SELECT role.id, permission.id
FROM role_grants grant_row
INNER JOIN roles role ON role.code = grant_row.role_code
INNER JOIN permissions permission ON permission.code = grant_row.permission_code
ON CONFLICT (role_id, permission_id) DO NOTHING;
