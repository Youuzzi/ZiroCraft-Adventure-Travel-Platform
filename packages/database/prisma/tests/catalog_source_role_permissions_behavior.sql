-- Owner retains Catalog/Pricing authority. ADMIN permissions are assigned per User, never role-wide.
\set ON_ERROR_STOP on
BEGIN;
DO $catalog_source_role_grants$
DECLARE owner_role_id UUID; admin_role_id UUID; missing_count INTEGER;
  expected_permissions TEXT[] := ARRAY[
    'catalog.destination.read','catalog.destination.manage',
    'catalog.experience_category.read','catalog.experience_category.manage',
    'catalog.product.read','catalog.product.create','catalog.product.update','catalog.product.publish',
    'catalog.product.media.read','catalog.product.media.upload','catalog.product.media.manage',
    'catalog.itinerary.read','catalog.itinerary.manage','pricing.package.read','pricing.package.manage',
    'pricing.meeting_point.read','pricing.meeting_point.manage','pricing.add_on.read','pricing.add_on.manage'
  ];
BEGIN
  SELECT id INTO owner_role_id FROM roles WHERE code='OWNER' AND is_system=true;
  SELECT id INTO admin_role_id FROM roles WHERE code='ADMIN' AND is_system=true;
  IF owner_role_id IS NULL OR admin_role_id IS NULL THEN RAISE EXCEPTION 'System roles missing'; END IF;
  SELECT count(*) INTO missing_count FROM unnest(expected_permissions) e(code)
    WHERE NOT EXISTS (SELECT 1 FROM permissions p WHERE p.code=e.code);
  IF missing_count<>0 THEN RAISE EXCEPTION 'Catalog permission catalog incomplete: %',missing_count; END IF;
  IF EXISTS (SELECT 1 FROM unnest(expected_permissions) e(code)
    WHERE NOT EXISTS (SELECT 1 FROM role_permissions rp JOIN permissions p ON p.id=rp.permission_id
      WHERE rp.role_id=owner_role_id AND p.code=e.code)) THEN
    RAISE EXCEPTION 'OWNER is missing Catalog/Pricing permissions';
  END IF;
  IF EXISTS (SELECT 1 FROM role_permissions WHERE role_id=admin_role_id) THEN
    RAISE EXCEPTION 'ADMIN must not receive role-wide permissions; grants belong to individual users';
  END IF;
  IF EXISTS (SELECT 1 FROM role_permissions rp JOIN permissions p ON p.id=rp.permission_id
    WHERE rp.role_id=owner_role_id AND p.code IN ('booking.manage','payment.manage','refund.manage')) THEN
    RAISE EXCEPTION 'Catalog/Pricing baseline must not imply Booking, Payment, or Refund permissions';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM role_permissions rp JOIN permissions p ON p.id=rp.permission_id
    WHERE rp.role_id=owner_role_id AND p.code='cms.media.manage') THEN
    RAISE EXCEPTION 'OWNER must retain CMS media management';
  END IF;
END;
$catalog_source_role_grants$;
ROLLBACK;