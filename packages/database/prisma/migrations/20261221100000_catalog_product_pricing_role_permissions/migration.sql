-- OWNER and ADMIN share the operational V1 Catalog and Pricing permissions.
-- CMS SiteConfiguration and CMS media management remain separate Owner-only grants.
DO $required_roles$
BEGIN
  IF EXISTS (
    SELECT 1 FROM roles
    WHERE code IN ('OWNER', 'ADMIN') AND is_system = false
  ) THEN
    RAISE EXCEPTION 'OWNER and ADMIN role codes are reserved for ZiroCraft system roles';
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM roles
    WHERE code = 'OWNER' AND is_system = true
  ) THEN
    RAISE EXCEPTION 'System OWNER role must exist before Catalog/Pricing permissions are granted';
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM roles
    WHERE code = 'ADMIN' AND is_system = true
  ) THEN
    RAISE EXCEPTION 'System ADMIN role must exist before Catalog/Pricing permissions are granted';
  END IF;
END;
$required_roles$;

INSERT INTO permissions (code, description)
VALUES
  ('catalog.product.read', 'Membaca TravelProduct dan revision dalam scope Catalog.'),
  ('catalog.product.create', 'Membuat TravelProduct draft.'),
  ('catalog.product.update', 'Mengubah TravelProduct draft dan revision yang belum dipublikasikan.'),
  ('catalog.product.publish', 'Menerbitkan atau menarik publikasi TravelProduct revision.'),
  ('catalog.product.media.read', 'Membaca metadata media purpose CATALOG_CONTENT.'),
  ('catalog.product.media.upload', 'Mengunggah media Catalog ke private quarantine.'),
  ('catalog.product.media.manage', 'Mengelola asosiasi media Catalog dan mempromosikan media yang memenuhi syarat menjadi PUBLIC.'),
  ('catalog.itinerary.read', 'Membaca itinerary Catalog.'),
  ('catalog.itinerary.manage', 'Mengelola itinerary Catalog.'),
  ('pricing.package.read', 'Membaca PricePackage dan tier harga.'),
  ('pricing.package.manage', 'Mengelola PricePackage, tier, inclusion, dan konfigurasi harga.'),
  ('pricing.meeting_point.read', 'Membaca master Meeting Point dan fee mapping.'),
  ('pricing.meeting_point.manage', 'Mengelola master Meeting Point dan fee mapping.'),
  ('pricing.add_on.read', 'Membaca Add-on dan eligibility.'),
  ('pricing.add_on.manage', 'Mengelola Add-on dan eligibility.')
ON CONFLICT (code) DO NOTHING;

INSERT INTO role_permissions (role_id, permission_id)
SELECT role.id, permission.id
FROM roles role
INNER JOIN permissions permission
  ON permission.code IN (
    'catalog.product.read',
    'catalog.product.create',
    'catalog.product.update',
    'catalog.product.publish',
    'catalog.product.media.read',
    'catalog.product.media.upload',
    'catalog.product.media.manage',
    'catalog.itinerary.read',
    'catalog.itinerary.manage',
    'pricing.package.read',
    'pricing.package.manage',
    'pricing.meeting_point.read',
    'pricing.meeting_point.manage',
    'pricing.add_on.read',
    'pricing.add_on.manage'
  )
WHERE role.code IN ('OWNER', 'ADMIN') AND role.is_system = true
ON CONFLICT (role_id, permission_id) DO NOTHING;
