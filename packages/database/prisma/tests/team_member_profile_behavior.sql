-- Team Directory persistence, revision lifecycle, media purpose and publication invariants.
\set ON_ERROR_STOP on
BEGIN;
SET CONSTRAINTS ALL DEFERRED;

DO $team_directory_privileges$
BEGIN
  IF (SELECT count(*) FROM permissions WHERE code IN (
    'cms.media.read', 'cms.media.upload', 'cms.media.manage',
    'catalog.product.media.read', 'catalog.product.media.upload', 'catalog.product.media.manage',
    'cms.team_member.read', 'cms.team_member.preview', 'cms.team_member.create',
    'cms.team_member.update', 'cms.team_member.publish', 'cms.team_member.archive', 'cms.team_member.reorder'
  )) <> 13 THEN
    RAISE EXCEPTION 'CMS/Catalog media and Team Directory permission catalog is incomplete';
  END IF;
  IF NOT has_table_privilege('media_delivery_manager', 'team_member_profiles', 'SELECT')
     OR NOT has_table_privilege('media_delivery_manager', 'team_member_profile_revisions', 'SELECT')
     OR NOT has_table_privilege('media_delivery_manager', 'team_member_profile_revision_media', 'SELECT')
     OR NOT has_table_privilege('media_public_delivery', 'team_member_profiles', 'SELECT')
     OR NOT has_table_privilege('media_public_delivery', 'team_member_profile_revisions', 'SELECT')
     OR NOT has_table_privilege('media_public_delivery', 'team_member_profile_revision_media', 'SELECT')
     OR NOT has_table_privilege('media_cache_invalidation', 'team_member_profile_revision_media', 'SELECT')
     OR NOT has_table_privilege('media_cleanup_worker', 'team_member_profile_revision_media', 'SELECT')
     OR has_table_privilege('media_public_delivery', 'team_member_profiles', 'UPDATE') THEN
    RAISE EXCEPTION 'Team Directory media roles do not match least-privilege grants';
  END IF;
END;
$team_directory_privileges$;

SELECT gen_random_uuid() AS profile_id,
       gen_random_uuid() AS revision_id,
       gen_random_uuid() AS media_asset_id,
       gen_random_uuid() AS wrong_purpose_asset_id,
       gen_random_uuid() AS pending_asset_id
\gset

INSERT INTO media_assets (
  id, storage_key, original_filename, mime_type, size_bytes, checksum,
  purpose, visibility, scan_status
) VALUES
  (:'media_asset_id'::uuid, 'private/quarantine/team-directory-' || :'media_asset_id',
   'team-portrait.jpg', 'image/jpeg', 2048, repeat('a',64),
   'CMS_CONTENT', 'PRIVATE', 'PENDING_SCAN'),
  (:'wrong_purpose_asset_id'::uuid, 'private/quarantine/team-directory-wrong-' || :'wrong_purpose_asset_id',
   'wrong-purpose.jpg', 'image/jpeg', 2048, repeat('b',64),
   'CATALOG_CONTENT', 'PRIVATE', 'PENDING_SCAN'),
  (:'pending_asset_id'::uuid, 'private/quarantine/team-directory-pending-' || :'pending_asset_id',
   'pending-scan.jpg', 'image/jpeg', 2048, repeat('c',64),
   'CMS_CONTENT', 'PRIVATE', 'PENDING_SCAN');

SET SESSION AUTHORIZATION media_runtime_app_test;
UPDATE media_assets SET storage_object_version = 'team-directory-source-v1'
WHERE id = :'media_asset_id'::uuid;
RESET SESSION AUTHORIZATION;

SET SESSION AUTHORIZATION media_scanner;
UPDATE media_assets
SET scan_status = 'CLEAN', scanned_at = clock_timestamp(),
    scan_engine = 'ci-team-directory', scan_engine_version = '1.0.0', scan_result_code = 'NO_THREATS'
WHERE id = :'media_asset_id'::uuid;
RESET SESSION AUTHORIZATION;

SET SESSION AUTHORIZATION media_variant_processor;
INSERT INTO media_asset_variants (
  media_asset_id, profile, source_object_version, source_checksum,
  storage_key, storage_object_version, mime_type, size_bytes, checksum, width, height
) VALUES
  (:'media_asset_id'::uuid, 'PUBLIC_THUMBNAIL', 'team-directory-source-v1', repeat('a',64),
   'private/derived/' || :'media_asset_id' || '/thumbnail', 'team-directory-thumb-v1',
   'image/jpeg', 12000, repeat('d',64), 480, 320),
  (:'media_asset_id'::uuid, 'PUBLIC_DISPLAY', 'team-directory-source-v1', repeat('a',64),
   'private/derived/' || :'media_asset_id' || '/display', 'team-directory-display-v1',
   'image/jpeg', 90000, repeat('e',64), 1600, 1067);
RESET SESSION AUTHORIZATION;

INSERT INTO team_member_profiles (id, slug, category_code)
VALUES (:'profile_id'::uuid, 'team-directory-guide', 'GUIDE');

INSERT INTO team_member_profile_revisions (
  id, team_member_profile_id, revision_number, content_snapshot, status
) VALUES (
  :'revision_id'::uuid, :'profile_id'::uuid, 1,
  jsonb_build_object(
    'displayName', 'NUN Guide',
    'roleLabel', 'Guide',
    'biography', 'Experienced outdoor guide.',
    'experienceLabel', '18 years',
    'experienceStartYear', 2008,
    'tripCount', 0,
    'ratingValue', NULL,
    'reviewCount', NULL,
    'specialties', jsonb_build_array('Mountain trekking', 'Camping'),
    'credentials', jsonb_build_array(jsonb_build_object('name', 'Outdoor First Aid', 'issuer', 'Training Provider', 'year', 2024))
  ),
  'DRAFT'
);

UPDATE team_member_profiles
SET current_draft_revision_id = :'revision_id'::uuid, version = version + 1
WHERE id = :'profile_id'::uuid;

INSERT INTO team_member_profile_revision_media (
  team_member_profile_id, team_member_profile_revision_id, media_asset_id,
  usage_role, sort_order, alt_text
) VALUES (
  :'profile_id'::uuid, :'revision_id'::uuid, :'media_asset_id'::uuid,
  'PORTRAIT', 0, 'NUN Adventure guide portrait'
);

SELECT set_config('sg008.team_profile_id', :'profile_id', false);
SELECT set_config('sg008.team_revision_id', :'revision_id', false);
SELECT set_config('sg008.team_wrong_purpose_asset_id', :'wrong_purpose_asset_id', false);
SELECT set_config('sg008.team_pending_asset_id', :'pending_asset_id', false);
SELECT set_config('sg008.team_media_asset_id', :'media_asset_id', false);

DO $media_association_guards$
DECLARE caught BOOLEAN := false;
BEGIN
  BEGIN
    INSERT INTO team_member_profile_revision_media (
      team_member_profile_id, team_member_profile_revision_id, media_asset_id, usage_role
    ) VALUES (
      current_setting('sg008.team_profile_id')::uuid,
      current_setting('sg008.team_revision_id')::uuid,
      current_setting('sg008.team_wrong_purpose_asset_id')::uuid, 'GALLERY_IMAGE'
    );
  EXCEPTION WHEN OTHERS THEN caught := true;
  END;
  IF NOT caught THEN RAISE EXCEPTION 'Team Directory must reject non-CMS_CONTENT media'; END IF;

  caught := false;
  BEGIN
    INSERT INTO team_member_profile_revision_media (
      team_member_profile_id, team_member_profile_revision_id, media_asset_id, usage_role
    ) VALUES (
      current_setting('sg008.team_profile_id')::uuid,
      current_setting('sg008.team_revision_id')::uuid,
      current_setting('sg008.team_pending_asset_id')::uuid, 'GALLERY_IMAGE'
    );
  EXCEPTION WHEN OTHERS THEN caught := true;
  END;
  IF NOT caught THEN RAISE EXCEPTION 'Team Directory must reject media that is not CLEAN'; END IF;

  caught := false;
  BEGIN
    INSERT INTO team_member_profile_revision_media (
      team_member_profile_id, team_member_profile_revision_id, media_asset_id, usage_role
    ) VALUES (
      current_setting('sg008.team_profile_id')::uuid,
      current_setting('sg008.team_revision_id')::uuid,
      current_setting('sg008.team_media_asset_id')::uuid, 'PORTRAIT'
    );
  EXCEPTION WHEN OTHERS THEN caught := true;
  END;
  IF NOT caught THEN RAISE EXCEPTION 'A profile revision may have only one portrait'; END IF;

  caught := false;
  BEGIN
    UPDATE team_member_profile_revision_media SET caption = 'Changed'
    WHERE team_member_profile_revision_id = current_setting('sg008.team_revision_id')::uuid;
  EXCEPTION WHEN OTHERS THEN caught := true;
  END;
  IF NOT caught THEN RAISE EXCEPTION 'Team Directory media associations must be immutable'; END IF;
END;
$media_association_guards$;

DO $private_media_publish_guard$
DECLARE caught BOOLEAN := false;
BEGIN
  BEGIN
    UPDATE team_member_profile_revisions
    SET status = 'PUBLISHED', published_at = clock_timestamp()
    WHERE id = current_setting('sg008.team_revision_id')::uuid;
    UPDATE team_member_profiles
    SET status = 'ACTIVE', published_revision_id = current_setting('sg008.team_revision_id')::uuid,
        current_draft_revision_id = NULL, version = version + 1
    WHERE id = current_setting('sg008.team_profile_id')::uuid;
    SET CONSTRAINTS ALL IMMEDIATE;
  EXCEPTION WHEN OTHERS THEN caught := true;
  END;
  IF NOT caught THEN RAISE EXCEPTION 'Private Team Directory media must block publication'; END IF;
END;
$private_media_publish_guard$;

SET SESSION AUTHORIZATION media_delivery_manager;
UPDATE media_assets SET visibility = 'PUBLIC' WHERE id = :'media_asset_id'::uuid;
RESET SESSION AUTHORIZATION;

UPDATE team_member_profile_revisions
SET status = 'PUBLISHED', published_at = clock_timestamp()
WHERE id = :'revision_id'::uuid;
UPDATE team_member_profiles
SET status = 'ACTIVE', published_revision_id = :'revision_id'::uuid,
    current_draft_revision_id = NULL, version = version + 1
WHERE id = :'profile_id'::uuid;
SET CONSTRAINTS ALL IMMEDIATE;

DO $published_profile_guards$
DECLARE caught BOOLEAN := false;
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM team_member_profiles owner
    INNER JOIN team_member_profile_revisions revision ON revision.id = owner.published_revision_id
    WHERE owner.id = current_setting('sg008.team_profile_id')::uuid
      AND owner.status = 'ACTIVE' AND revision.status = 'PUBLISHED'
  ) THEN
    RAISE EXCEPTION 'Published Team Directory profile pointer is inconsistent';
  END IF;

  BEGIN
    UPDATE team_member_profile_revisions
    SET content_snapshot = jsonb_set(content_snapshot, '{displayName}', '"Tampered"')
    WHERE id = current_setting('sg008.team_revision_id')::uuid;
  EXCEPTION WHEN OTHERS THEN caught := true;
  END;
  IF NOT caught THEN RAISE EXCEPTION 'Published Team Directory revision content must be immutable'; END IF;
END;
$published_profile_guards$;

ROLLBACK;
