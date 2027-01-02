-- Export and download are separate per-user capabilities. They are not
-- assigned to the ADMIN role globally; Owner grants them to named Admin users.
INSERT INTO permissions (code, description)
VALUES
  ('finance.report.export', 'Membuat export privat laporan Finance setelah verifikasi MFA terbaru.'),
  ('finance.report.download', 'Mengunduh export privat laporan Finance setelah verifikasi MFA terbaru.')
ON CONFLICT (code) DO NOTHING;
