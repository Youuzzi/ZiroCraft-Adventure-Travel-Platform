-- Verify explicit Catalog source permissions for both active human system roles.
\set ON_ERROR_STOP on

BEGIN;

DO $catalog_source_role_grants$
DECLARE
  owner_role_id UUID;
  admin_role_id UUID;
  expected_permissions TEXT[] := ARRAY[
    'catalog.destination.read',
    'catalog.destination.manage',
    'catalog.experience_category.read',
    'catalog.experience_category.manage',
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
  ];
  missing_count INTEGER;
BEGIN
  SELECT id INTO owner_role_id FROM roles WHERE code = 'OWNER' AND is_system = true;
  SELECT id INTO admin_role_id FROM roles WHERE code = 'ADMIN' AND is_system = true;

  IF owner_role_id IS NULL OR admin_role_id IS NULL THEN
    RAISE EXCEPTION 'Catalog source permissions require both OWNER and ADMIN system roles';
  END IF;

  SELECT count(*) INTO missing_count
  FROM unnest(expected_permissions) AS expected(code)
  WHERE NOT EXISTS (SELECT 1 FROM permissions WHERE permissions.code = expected.code);
  IF missing_count <> 0 THEN
    RAISE EXCEPTION 'Catalog source permission catalog is incomplete: % entries missing', missing_count;
  END IF;

  IF EXISTS (
    SELECT 1
    FROM unnest(expected_permissions) AS expected(code)
    CROSS JOIN (VALUES (owner_role_id), (admin_role_id)) AS active_role(role_id)
    WHERE NOT EXISTS (
      SELECT 1
      FROM role_permissions grant_row
      INNER JOIN permissions permission ON permission.id = grant_row.permission_id
      WHERE grant_row.role_id = active_role.role_id
        AND permission.code = expected.code
    )
  ) THEN
    RAISE EXCEPTION 'Both OWNER and ADMIN must receive every approved Catalog and Pricing permission';
  END IF;

  IF EXISTS (
    SELECT 1
    FROM role_permissions grant_row
    INNER JOIN permissions permission ON permission.id = grant_row.permission_id
    WHERE grant_row.role_id IN (owner_role_id, admin_role_id)
      AND permission.code IN ('booking.manage', 'payment.manage', 'refund.manage')
  ) THEN
    RAISE EXCEPTION 'Catalog/Pricing grants must not imply Booking, Payment, or Refund permissions';
  END IF;

  IF EXISTS (
    SELECT 1
    FROM role_permissions grant_row
    INNER JOIN permissions permission ON permission.id = grant_row.permission_id
    WHERE grant_row.role_id = admin_role_id
      AND permission.code IN ('cms.media.manage', 'cms.site_configuration.read', 'cms.site_configuration.manage')
  ) THEN
    RAISE EXCEPTION 'ADMIN Catalog permissions must not grant Owner-only CMS media or SiteConfiguration management';
  END IF;

  IF NOT EXISTS (
    SELECT 1
    FROM role_permissions grant_row
    INNER JOIN permissions permission ON permission.id = grant_row.permission_id
    WHERE grant_row.role_id = owner_role_id AND permission.code = 'cms.media.manage'
  ) THEN
    RAISE EXCEPTION 'OWNER must retain existing CMS media management permission';
  END IF;
END;
$catalog_source_role_grants$;

ROLLBACK;
