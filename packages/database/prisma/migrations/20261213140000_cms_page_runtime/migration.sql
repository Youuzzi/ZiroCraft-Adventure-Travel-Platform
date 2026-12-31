INSERT INTO permissions (code, description) VALUES
  ('cms.page.read', 'Membaca daftar halaman CMS.'),
  ('cms.page.create', 'Membuat halaman CMS.'),
  ('cms.page.update', 'Membuat revision draft halaman CMS.'),
  ('cms.page.preview', 'Melihat preview draft halaman CMS.'),
  ('cms.page.publish', 'Mempublikasikan atau menurunkan publikasi halaman CMS.')
ON CONFLICT (code) DO NOTHING;

CREATE UNIQUE INDEX IF NOT EXISTS pages_slug_uq ON pages (lower(slug));
CREATE UNIQUE INDEX IF NOT EXISTS page_revisions_one_draft_per_page_uq
  ON page_revisions (page_id) WHERE publication_state = 'DRAFT';
CREATE INDEX IF NOT EXISTS pages_public_lookup_idx
  ON pages (slug, published_revision_id) WHERE status = 'PUBLISHED';

CREATE UNIQUE INDEX IF NOT EXISTS slug_redirects_page_old_slug_uq
  ON slug_redirects (lower(old_slug)) WHERE entity_type = 'PAGE';
