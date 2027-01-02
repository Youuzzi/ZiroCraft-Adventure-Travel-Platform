-- Verify Owner baseline and ensure Admin has no role-wide CMS/Media grants.
\set ON_ERROR_STOP on
BEGIN;
DO $cms_media_role_grants$
DECLARE owner_role_id UUID; admin_role_id UUID; missing_count INTEGER;
  expected_permissions TEXT[] := ARRAY[
    'cms.page.read','cms.page.create','cms.page.update','cms.page.preview','cms.page.publish',
    'cms.media.read','cms.media.upload','cms.media.manage',
    'cms.team_member.read','cms.team_member.create','cms.team_member.preview','cms.team_member.update',
    'cms.team_member.publish','cms.team_member.archive','cms.team_member.reorder',
    'cms.navigation.read','cms.navigation.manage','cms.faq.read','cms.faq.manage','cms.gallery.read','cms.gallery.manage'
  ];
BEGIN
  SELECT id INTO owner_role_id FROM roles WHERE code='OWNER' AND is_system=true;
  SELECT id INTO admin_role_id FROM roles WHERE code='ADMIN' AND is_system=true;
  IF owner_role_id IS NULL OR admin_role_id IS NULL THEN RAISE EXCEPTION 'System roles missing'; END IF;
  SELECT count(*) INTO missing_count FROM unnest(expected_permissions) e(code)
    WHERE NOT EXISTS (SELECT 1 FROM permissions p WHERE p.code=e.code);
  IF missing_count<>0 THEN RAISE EXCEPTION 'CMS permission catalog incomplete: %',missing_count; END IF;
  IF EXISTS (SELECT 1 FROM unnest(expected_permissions) e(code)
    WHERE NOT EXISTS (SELECT 1 FROM role_permissions rp JOIN permissions p ON p.id=rp.permission_id
      WHERE rp.role_id=owner_role_id AND p.code=e.code)) THEN
    RAISE EXCEPTION 'OWNER must receive complete CMS/Media baseline';
  END IF;
  IF EXISTS (SELECT 1 FROM role_permissions WHERE role_id=admin_role_id) THEN
    RAISE EXCEPTION 'ADMIN must not receive role-wide CMS/Media permissions';
  END IF;
  IF EXISTS (SELECT 1 FROM role_permissions rp JOIN permissions p ON p.id=rp.permission_id
    WHERE rp.role_id=owner_role_id AND (p.code LIKE 'payment.%' OR p.code LIKE 'booking.%'
      OR (p.code LIKE 'finance.%' AND p.code NOT IN ('finance.expense.read','finance.expense.create'))
      OR p.code LIKE 'evidence.%')) THEN
    RAISE EXCEPTION 'Owner CMS/Media permissions must not imply unrelated domains';
  END IF;
END;
$cms_media_role_grants$;
ROLLBACK;