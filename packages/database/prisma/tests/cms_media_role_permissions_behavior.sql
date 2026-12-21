-- Verify the default installation-level Owner and Admin CMS/Media permission grants.
\set ON_ERROR_STOP on

BEGIN;

DO $cms_media_role_grants$
DECLARE
  owner_role_id UUID;
  admin_role_id UUID;
  expected_permissions TEXT[] := ARRAY[
    'cms.page.read',
    'cms.page.create',
    'cms.page.update',
    'cms.page.preview',
    'cms.page.publish',
    'cms.media.read',
    'cms.media.upload',
    'cms.media.manage',
    'cms.team_member.read',
    'cms.team_member.create',
    'cms.team_member.preview',
    'cms.team_member.update',
    'cms.team_member.publish',
    'cms.team_member.archive',
    'cms.team_member.reorder'
  ];
  source_permissions TEXT[] := ARRAY[
    'cms.navigation.read',
    'cms.navigation.manage',
    'cms.faq.read',
    'cms.faq.manage',
    'cms.gallery.read',
    'cms.gallery.manage'
  ];
  missing_count INTEGER;
BEGIN
  SELECT id INTO owner_role_id FROM roles WHERE code = 'OWNER' AND is_system = true;
  SELECT id INTO admin_role_id FROM roles WHERE code = 'ADMIN' AND is_system = true;

  IF owner_role_id IS NULL OR admin_role_id IS NULL THEN
    RAISE EXCEPTION 'CMS/Media baseline system roles OWNER and ADMIN must exist';
  END IF;

  SELECT count(*) INTO missing_count
  FROM unnest(expected_permissions) AS expected(code)
  WHERE NOT EXISTS (SELECT 1 FROM permissions WHERE permissions.code = expected.code);
  IF missing_count <> 0 THEN
    RAISE EXCEPTION 'CMS/Media permission catalog is incomplete: % entries missing', missing_count;
  END IF;

  IF EXISTS (
    SELECT 1
    FROM unnest(expected_permissions) AS expected(code)
    WHERE NOT EXISTS (
      SELECT 1 FROM role_permissions grant_row
      INNER JOIN permissions permission ON permission.id = grant_row.permission_id
      WHERE grant_row.role_id = owner_role_id AND permission.code = expected.code
    )
  ) THEN
    RAISE EXCEPTION 'Owner must receive the complete CMS/Media baseline permission set';
  END IF;

  IF EXISTS (
    SELECT 1
    FROM unnest(source_permissions) AS expected(code)
    WHERE NOT EXISTS (
      SELECT 1 FROM role_permissions grant_row
      INNER JOIN permissions permission ON permission.id = grant_row.permission_id
      WHERE grant_row.role_id = owner_role_id AND permission.code = expected.code
    )
  ) THEN
    RAISE EXCEPTION 'Owner must receive all Navigation, FAQ, and Gallery source permissions';
  END IF;

  IF EXISTS (
    SELECT 1
    FROM unnest(source_permissions) AS expected(code)
    WHERE NOT EXISTS (
      SELECT 1 FROM role_permissions grant_row
      INNER JOIN permissions permission ON permission.id = grant_row.permission_id
      WHERE grant_row.role_id = admin_role_id AND permission.code = expected.code
    )
  ) THEN
    RAISE EXCEPTION 'Admin must receive all Navigation, FAQ, and Gallery source permissions';
  END IF;

  IF EXISTS (
    SELECT 1
    FROM unnest(array_remove(expected_permissions, 'cms.media.manage')) AS expected(code)
    WHERE NOT EXISTS (
      SELECT 1 FROM role_permissions grant_row
      INNER JOIN permissions permission ON permission.id = grant_row.permission_id
      WHERE grant_row.role_id = admin_role_id AND permission.code = expected.code
    )
  ) THEN
    RAISE EXCEPTION 'Admin must receive CMS/Media editing and publishing permissions';
  END IF;

  IF EXISTS (
    SELECT 1 FROM role_permissions grant_row
    INNER JOIN permissions permission ON permission.id = grant_row.permission_id
    WHERE grant_row.role_id = admin_role_id AND permission.code = 'cms.media.manage'
  ) THEN
    RAISE EXCEPTION 'Admin must not approve CMS media public visibility by default';
  END IF;

  IF EXISTS (
    SELECT 1 FROM role_permissions grant_row
    INNER JOIN permissions permission ON permission.id = grant_row.permission_id
    WHERE grant_row.role_id IN (owner_role_id, admin_role_id)
      AND (
        (permission.code LIKE 'finance.%' AND permission.code NOT IN ('finance.expense.read', 'finance.expense.create'))
        OR permission.code LIKE 'payment.%'
        OR permission.code LIKE 'booking.%'
        OR (permission.code LIKE 'scheduling.%' AND permission.code NOT IN (
          'scheduling.departure.read',
          'scheduling.departure.create',
          'scheduling.departure.update',
          'scheduling.departure.meeting_point.manage',
          'scheduling.departure.cancel'
        ))
        OR permission.code LIKE 'evidence.%'
      )
  ) THEN
    RAISE EXCEPTION 'CMS/Media baseline roles must not inherit Finance, Payment, Booking, Scheduling, or Evidence access';
  END IF;
END;
$cms_media_role_grants$;

ROLLBACK;
