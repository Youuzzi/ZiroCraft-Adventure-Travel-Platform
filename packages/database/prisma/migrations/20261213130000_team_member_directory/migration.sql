-- Public Team Directory is a CMS aggregate, separate from operational CrewProfile and Identity.
INSERT INTO permissions (code, description) VALUES
  ('cms.media.read', 'Membaca metadata Media Library CMS.'),
  ('cms.media.upload', 'Membuat dan menyelesaikan upload media CMS.'),
  ('cms.media.manage', 'Menyetujui publikasi dan meminta retry scan media CMS.'),
  ('catalog.product.media.read', 'Membaca metadata Media Library Catalog.'),
  ('catalog.product.media.upload', 'Membuat dan menyelesaikan upload media Catalog.'),
  ('catalog.product.media.manage', 'Menyetujui publikasi dan meminta retry scan media Catalog.'),
  ('cms.team_member.read', 'Membaca daftar profil Team Directory di Admin.'),
  ('cms.team_member.preview', 'Melihat preview revision Team Directory yang belum dipublikasikan.'),
  ('cms.team_member.create', 'Membuat profil Team Directory.'),
  ('cms.team_member.update', 'Membuat revision draft profil Team Directory.'),
  ('cms.team_member.publish', 'Mempublikasikan dan menurunkan publikasi profil Team Directory.'),
  ('cms.team_member.archive', 'Mengarsipkan profil Team Directory.'),
  ('cms.team_member.reorder', 'Mengubah urutan profil Team Directory.')
ON CONFLICT (code) DO UPDATE SET description = EXCLUDED.description;

CREATE TABLE team_member_profiles (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  slug VARCHAR(180) NOT NULL,
  category_code VARCHAR(24) NOT NULL,
  status VARCHAR(24) NOT NULL DEFAULT 'INACTIVE',
  sort_order INTEGER NOT NULL DEFAULT 0,
  current_draft_revision_id UUID,
  published_revision_id UUID,
  version INTEGER NOT NULL DEFAULT 1,
  created_at TIMESTAMPTZ(6) NOT NULL DEFAULT clock_timestamp(),
  updated_at TIMESTAMPTZ(6) NOT NULL DEFAULT clock_timestamp(),
  CONSTRAINT team_member_profiles_slug_ck CHECK (
    slug = lower(slug) AND slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'
  ),
  CONSTRAINT team_member_profiles_category_ck CHECK (
    category_code IN ('GUIDE', 'ASSISTANT', 'PORTER', 'DOCUMENTER', 'ADMIN')
  ),
  CONSTRAINT team_member_profiles_status_ck CHECK (
    status IN ('ACTIVE', 'INACTIVE', 'ARCHIVED')
  ),
  CONSTRAINT team_member_profiles_sort_order_ck CHECK (sort_order >= 0),
  CONSTRAINT team_member_profiles_version_ck CHECK (version > 0),
  CONSTRAINT team_member_profiles_distinct_pointers_ck CHECK (
    (current_draft_revision_id IS NULL OR published_revision_id IS NULL OR current_draft_revision_id <> published_revision_id)
  ),
  CONSTRAINT team_member_profiles_active_published_ck CHECK (
    status <> 'ACTIVE' OR published_revision_id IS NOT NULL
  ),
  CONSTRAINT team_member_profiles_archived_draft_ck CHECK (
    status <> 'ARCHIVED' OR current_draft_revision_id IS NULL
  )
);

CREATE UNIQUE INDEX team_member_profiles_slug_uq ON team_member_profiles(slug);
CREATE INDEX team_member_profiles_public_directory_idx
  ON team_member_profiles(status, sort_order, id);
CREATE INDEX team_member_profiles_admin_filter_idx
  ON team_member_profiles(category_code, status, sort_order, id);

CREATE TABLE team_member_profile_revisions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  team_member_profile_id UUID NOT NULL,
  revision_number INTEGER NOT NULL,
  content_snapshot JSONB NOT NULL,
  status VARCHAR(24) NOT NULL DEFAULT 'DRAFT',
  edited_by_user_id UUID,
  created_at TIMESTAMPTZ(6) NOT NULL DEFAULT clock_timestamp(),
  published_at TIMESTAMPTZ(6),
  CONSTRAINT team_member_profile_revisions_owner_fk
    FOREIGN KEY (team_member_profile_id) REFERENCES team_member_profiles(id)
    ON DELETE RESTRICT ON UPDATE RESTRICT,
  CONSTRAINT team_member_profile_revisions_editor_fk
    FOREIGN KEY (edited_by_user_id) REFERENCES users(id)
    ON DELETE RESTRICT ON UPDATE RESTRICT,
  CONSTRAINT team_member_profile_revisions_number_ck CHECK (revision_number > 0),
  CONSTRAINT team_member_profile_revisions_status_ck CHECK (
    status IN ('DRAFT', 'PUBLISHED', 'SUPERSEDED', 'DISCARDED')
  ),
  CONSTRAINT team_member_profile_revisions_published_at_ck CHECK (
    (status IN ('PUBLISHED', 'SUPERSEDED') AND published_at IS NOT NULL)
    OR (status IN ('DRAFT', 'DISCARDED') AND published_at IS NULL)
  ),
  CONSTRAINT team_member_profile_revisions_snapshot_ck CHECK (
    jsonb_typeof(content_snapshot) = 'object'
    AND COALESCE(
      jsonb_typeof(content_snapshot->'displayName') = 'string'
      AND length(btrim(content_snapshot->>'displayName')) BETWEEN 1 AND 180,
      FALSE
    )
    AND (NOT (content_snapshot ? 'roleLabel')
      OR content_snapshot->'roleLabel' = 'null'::jsonb
      OR (jsonb_typeof(content_snapshot->'roleLabel') = 'string'
        AND length(content_snapshot->>'roleLabel') <= 120))
    AND (NOT (content_snapshot ? 'biography')
      OR content_snapshot->'biography' = 'null'::jsonb
      OR (jsonb_typeof(content_snapshot->'biography') = 'string'
        AND length(content_snapshot->>'biography') <= 10000))
    AND (NOT (content_snapshot ? 'experienceLabel')
      OR content_snapshot->'experienceLabel' = 'null'::jsonb
      OR (jsonb_typeof(content_snapshot->'experienceLabel') = 'string'
        AND length(content_snapshot->>'experienceLabel') <= 160))
    AND (NOT (content_snapshot ? 'experienceStartYear')
      OR content_snapshot->'experienceStartYear' = 'null'::jsonb
      OR (jsonb_typeof(content_snapshot->'experienceStartYear') = 'number'
        AND (content_snapshot->>'experienceStartYear')::numeric >= 1900
        AND trunc((content_snapshot->>'experienceStartYear')::numeric) = (content_snapshot->>'experienceStartYear')::numeric))
    AND (NOT (content_snapshot ? 'tripCount')
      OR content_snapshot->'tripCount' = 'null'::jsonb
      OR (jsonb_typeof(content_snapshot->'tripCount') = 'number'
        AND (content_snapshot->>'tripCount')::numeric >= 0
        AND trunc((content_snapshot->>'tripCount')::numeric) = (content_snapshot->>'tripCount')::numeric))
    AND (
      ((NOT (content_snapshot ? 'ratingValue') OR content_snapshot->'ratingValue' = 'null'::jsonb)
       AND (NOT (content_snapshot ? 'reviewCount') OR content_snapshot->'reviewCount' = 'null'::jsonb))
      OR
      (jsonb_typeof(content_snapshot->'ratingValue') = 'number'
       AND (content_snapshot->>'ratingValue')::numeric BETWEEN 0 AND 5
       AND jsonb_typeof(content_snapshot->'reviewCount') = 'number'
       AND (content_snapshot->>'reviewCount')::numeric >= 1
       AND trunc((content_snapshot->>'reviewCount')::numeric) = (content_snapshot->>'reviewCount')::numeric)
    )
    AND jsonb_typeof(content_snapshot->'specialties') = 'array'
    AND jsonb_array_length(content_snapshot->'specialties') <= 20
    AND jsonb_typeof(content_snapshot->'credentials') = 'array'
    AND jsonb_array_length(content_snapshot->'credentials') <= 30
  ),
  CONSTRAINT team_member_profile_revisions_owner_number_uq
    UNIQUE (team_member_profile_id, revision_number),
  CONSTRAINT team_member_profile_revisions_id_owner_uq
    UNIQUE (id, team_member_profile_id)
);

CREATE UNIQUE INDEX team_member_profile_revisions_one_draft_uq
  ON team_member_profile_revisions(team_member_profile_id)
  WHERE status = 'DRAFT';
CREATE INDEX team_member_profile_revisions_owner_status_idx
  ON team_member_profile_revisions(team_member_profile_id, status, revision_number DESC);

ALTER TABLE team_member_profiles
  ADD CONSTRAINT team_member_profiles_current_draft_fk
    FOREIGN KEY (current_draft_revision_id, id)
    REFERENCES team_member_profile_revisions(id, team_member_profile_id)
    ON DELETE RESTRICT ON UPDATE RESTRICT DEFERRABLE INITIALLY DEFERRED,
  ADD CONSTRAINT team_member_profiles_published_revision_fk
    FOREIGN KEY (published_revision_id, id)
    REFERENCES team_member_profile_revisions(id, team_member_profile_id)
    ON DELETE RESTRICT ON UPDATE RESTRICT DEFERRABLE INITIALLY DEFERRED;

CREATE TABLE team_member_profile_revision_media (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  team_member_profile_id UUID NOT NULL,
  team_member_profile_revision_id UUID NOT NULL,
  media_asset_id UUID NOT NULL,
  usage_role VARCHAR(24) NOT NULL,
  sort_order INTEGER NOT NULL DEFAULT 0,
  alt_text VARCHAR(500),
  caption VARCHAR(500),
  created_at TIMESTAMPTZ(6) NOT NULL DEFAULT clock_timestamp(),
  CONSTRAINT team_member_profile_revision_media_owner_revision_fk
    FOREIGN KEY (team_member_profile_revision_id, team_member_profile_id)
    REFERENCES team_member_profile_revisions(id, team_member_profile_id)
    ON DELETE RESTRICT ON UPDATE RESTRICT,
  CONSTRAINT team_member_profile_revision_media_asset_fk
    FOREIGN KEY (media_asset_id) REFERENCES media_assets(id)
    ON DELETE RESTRICT ON UPDATE RESTRICT,
  CONSTRAINT team_member_profile_revision_media_role_ck CHECK (
    usage_role IN ('PORTRAIT', 'GALLERY_IMAGE')
  ),
  CONSTRAINT team_member_profile_revision_media_sort_ck CHECK (sort_order >= 0),
  CONSTRAINT team_member_profile_revision_media_alt_text_ck CHECK (
    alt_text IS NULL OR length(btrim(alt_text)) > 0
  ),
  CONSTRAINT team_member_profile_revision_media_caption_ck CHECK (
    caption IS NULL OR length(btrim(caption)) > 0
  ),
  CONSTRAINT team_member_profile_revision_media_unique_uq
    UNIQUE (team_member_profile_revision_id, media_asset_id, usage_role)
);

CREATE UNIQUE INDEX team_member_profile_revision_media_one_portrait_uq
  ON team_member_profile_revision_media(team_member_profile_revision_id)
  WHERE usage_role = 'PORTRAIT';
CREATE INDEX team_member_profile_revision_media_asset_idx
  ON team_member_profile_revision_media(media_asset_id, team_member_profile_revision_id);

CREATE OR REPLACE FUNCTION validate_team_member_profile_snapshot()
RETURNS trigger
LANGUAGE plpgsql
AS $func$
DECLARE
  item JSONB;
  current_year INTEGER := EXTRACT(YEAR FROM CURRENT_DATE)::INTEGER;
BEGIN
  IF NEW.content_snapshot ? 'experienceStartYear'
     AND NEW.content_snapshot->'experienceStartYear' <> 'null'::jsonb
     AND (NEW.content_snapshot->>'experienceStartYear')::NUMERIC > current_year THEN
    RAISE EXCEPTION 'Team member experience start year cannot be in the future';
  END IF;

  FOR item IN SELECT value FROM jsonb_array_elements(NEW.content_snapshot->'specialties')
  LOOP
    IF jsonb_typeof(item) <> 'string' OR length(btrim(item #>> '{}')) NOT BETWEEN 1 AND 120 THEN
      RAISE EXCEPTION 'Team member specialties must be non-empty strings up to 120 characters';
    END IF;
  END LOOP;

  FOR item IN SELECT value FROM jsonb_array_elements(NEW.content_snapshot->'credentials')
  LOOP
    IF jsonb_typeof(item) <> 'object' THEN
      RAISE EXCEPTION 'Team member credential snapshot is invalid';
    END IF;
    IF jsonb_typeof(item->'name') <> 'string'
       OR length(btrim(item->>'name')) NOT BETWEEN 1 AND 180 THEN
      RAISE EXCEPTION 'Team member credential name is invalid';
    END IF;
    IF item ? 'issuer' AND item->'issuer' <> 'null'::jsonb
       AND jsonb_typeof(item->'issuer') <> 'string' THEN
      RAISE EXCEPTION 'Team member credential issuer is invalid';
    END IF;
    IF item ? 'year' AND item->'year' <> 'null'::jsonb THEN
      IF jsonb_typeof(item->'year') <> 'number' THEN
        RAISE EXCEPTION 'Team member credential year is invalid';
      END IF;
      IF trunc((item->>'year')::numeric) <> (item->>'year')::numeric
         OR (item->>'year')::numeric NOT BETWEEN 1900 AND current_year THEN
        RAISE EXCEPTION 'Team member credential year is invalid';
      END IF;
    END IF;
    IF item ? 'displayNote' AND item->'displayNote' <> 'null'::jsonb
       AND (jsonb_typeof(item->'displayNote') <> 'string' OR length(item->>'displayNote') > 500) THEN
      RAISE EXCEPTION 'Team member credential display note is invalid';
    END IF;
  END LOOP;
  RETURN NEW;
END;
$func$;

CREATE TRIGGER team_member_profile_snapshot_validate
  BEFORE INSERT ON team_member_profile_revisions
  FOR EACH ROW EXECUTE FUNCTION validate_team_member_profile_snapshot();

CREATE OR REPLACE FUNCTION guard_team_member_profile_revision_lifecycle()
RETURNS trigger
LANGUAGE plpgsql
AS $func$
BEGIN
  IF TG_OP = 'INSERT' THEN
    IF NEW.status <> 'DRAFT' OR NEW.published_at IS NOT NULL THEN
      RAISE EXCEPTION 'New team member profile revisions must start DRAFT';
    END IF;
    RETURN NEW;
  END IF;

  IF NEW.team_member_profile_id IS DISTINCT FROM OLD.team_member_profile_id
     OR NEW.revision_number IS DISTINCT FROM OLD.revision_number
     OR NEW.content_snapshot IS DISTINCT FROM OLD.content_snapshot
     OR NEW.edited_by_user_id IS DISTINCT FROM OLD.edited_by_user_id
     OR NEW.created_at IS DISTINCT FROM OLD.created_at THEN
    RAISE EXCEPTION 'Team member profile revision content and identity are immutable';
  END IF;

  IF NEW.status = OLD.status THEN
    IF NEW.published_at IS DISTINCT FROM OLD.published_at THEN
      RAISE EXCEPTION 'Team member revision publication timestamp is lifecycle-controlled';
    END IF;
    RETURN NEW;
  END IF;

  IF OLD.status = 'DRAFT' AND NEW.status = 'DISCARDED' THEN
    IF NEW.published_at IS NOT NULL THEN
      RAISE EXCEPTION 'Discarded team member draft cannot have published_at';
    END IF;
  ELSIF OLD.status = 'DRAFT' AND NEW.status = 'PUBLISHED' THEN
    IF NEW.published_at IS NULL THEN
      RAISE EXCEPTION 'Published team member revision requires published_at';
    END IF;
    IF EXISTS (
      SELECT 1
      FROM team_member_profile_revision_media association
      INNER JOIN media_assets asset ON asset.id = association.media_asset_id
      WHERE association.team_member_profile_revision_id = NEW.id
        AND (asset.purpose <> 'CMS_CONTENT' OR asset.scan_status <> 'CLEAN'
          OR asset.visibility <> 'PUBLIC' OR asset.public_delivery_blocked_at IS NOT NULL
          OR asset.storage_delete_reserved_at IS NOT NULL
          OR asset.storage_delete_started_at IS NOT NULL OR asset.storage_deleted_at IS NOT NULL
          OR asset.storage_object_version IS NULL
          OR NOT EXISTS (
            SELECT 1 FROM media_asset_variants variant
            WHERE variant.media_asset_id = asset.id AND variant.profile = 'PUBLIC_THUMBNAIL'
              AND variant.source_object_version = asset.storage_object_version
              AND variant.source_checksum = asset.checksum
          )
          OR NOT EXISTS (
            SELECT 1 FROM media_asset_variants variant
            WHERE variant.media_asset_id = asset.id AND variant.profile = 'PUBLIC_DISPLAY'
              AND variant.source_object_version = asset.storage_object_version
              AND variant.source_checksum = asset.checksum
          ))
    ) THEN
      RAISE EXCEPTION 'Team member profile publish requires CLEAN and PUBLIC CMS media';
    END IF;
  ELSIF OLD.status = 'PUBLISHED' AND NEW.status = 'SUPERSEDED' THEN
    IF NEW.published_at IS DISTINCT FROM OLD.published_at THEN
      RAISE EXCEPTION 'Superseded team member revision retains its original publication timestamp';
    END IF;
  ELSE
    RAISE EXCEPTION 'Invalid team member profile revision transition: % -> %', OLD.status, NEW.status;
  END IF;
  RETURN NEW;
END;
$func$;

CREATE TRIGGER team_member_profile_revision_lifecycle_guard
  BEFORE INSERT OR UPDATE ON team_member_profile_revisions
  FOR EACH ROW EXECUTE FUNCTION guard_team_member_profile_revision_lifecycle();


CREATE OR REPLACE FUNCTION validate_team_member_profile_revision_pointer_change()
RETURNS trigger
LANGUAGE plpgsql
AS $func$
DECLARE profile_row team_member_profiles%ROWTYPE; current_revision_status VARCHAR(24);
BEGIN
  SELECT * INTO profile_row FROM team_member_profiles WHERE id = NEW.team_member_profile_id;
  IF NOT FOUND THEN RETURN NULL; END IF;
  SELECT status INTO current_revision_status FROM team_member_profile_revisions WHERE id = NEW.id;
  IF NOT FOUND THEN RETURN NULL; END IF;
  IF profile_row.current_draft_revision_id = NEW.id AND current_revision_status <> 'DRAFT' THEN
    RAISE EXCEPTION 'Current team member draft pointer must reference a DRAFT revision';
  END IF;
  IF profile_row.published_revision_id = NEW.id AND current_revision_status <> 'PUBLISHED' THEN
    RAISE EXCEPTION 'Current team member published pointer must reference a PUBLISHED revision';
  END IF;
  IF current_revision_status = 'PUBLISHED' AND profile_row.published_revision_id IS DISTINCT FROM NEW.id THEN
    RAISE EXCEPTION 'A PUBLISHED team member revision must be selected by its owner pointer';
  END IF;
  RETURN NULL;
END;
$func$;

CREATE CONSTRAINT TRIGGER team_member_profile_revision_pointer_integrity
  AFTER INSERT OR UPDATE ON team_member_profile_revisions
  DEFERRABLE INITIALLY DEFERRED
  FOR EACH ROW EXECUTE FUNCTION validate_team_member_profile_revision_pointer_change();

CREATE OR REPLACE FUNCTION guard_team_member_profile_revision_media()
RETURNS trigger
LANGUAGE plpgsql
AS $func$
DECLARE revision_status VARCHAR(24); asset_purpose VARCHAR(32); asset_scan_status VARCHAR(24);
  delete_reserved_at TIMESTAMPTZ(6); delete_started_at TIMESTAMPTZ(6); deleted_at TIMESTAMPTZ(6);
BEGIN
  IF TG_OP <> 'INSERT' THEN
    RAISE EXCEPTION 'Team member profile revision media associations are immutable';
  END IF;

  PERFORM 1 FROM team_member_profiles
  WHERE id = NEW.team_member_profile_id
  FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Team member profile owner was not found';
  END IF;
  SELECT status INTO revision_status
  FROM team_member_profile_revisions
  WHERE id = NEW.team_member_profile_revision_id
    AND team_member_profile_id = NEW.team_member_profile_id
  FOR UPDATE;
  IF revision_status IS DISTINCT FROM 'DRAFT' OR NOT EXISTS (
    SELECT 1 FROM team_member_profiles
    WHERE id = NEW.team_member_profile_id AND current_draft_revision_id = NEW.team_member_profile_revision_id
  ) THEN
    RAISE EXCEPTION 'Team member media can only be attached to the current draft revision';
  END IF;

  SELECT purpose, scan_status, storage_delete_reserved_at, storage_delete_started_at, storage_deleted_at
  INTO asset_purpose, asset_scan_status, delete_reserved_at, delete_started_at, deleted_at
  FROM media_assets WHERE id = NEW.media_asset_id FOR UPDATE;
  IF NOT FOUND OR asset_purpose <> 'CMS_CONTENT' OR asset_scan_status <> 'CLEAN'
     OR delete_reserved_at IS NOT NULL OR delete_started_at IS NOT NULL OR deleted_at IS NOT NULL THEN
    RAISE EXCEPTION 'Team member media must be a CLEAN CMS_CONTENT asset without deletion reservation';
  END IF;
  RETURN NEW;
END;
$func$;

CREATE TRIGGER team_member_profile_revision_media_guard
  BEFORE INSERT OR UPDATE OR DELETE ON team_member_profile_revision_media
  FOR EACH ROW EXECUTE FUNCTION guard_team_member_profile_revision_media();

CREATE OR REPLACE FUNCTION guard_team_member_profile_lifecycle()
RETURNS trigger
LANGUAGE plpgsql
AS $func$
DECLARE published_state VARCHAR(24); draft_state VARCHAR(24);
BEGIN
  IF TG_OP = 'INSERT' THEN
    IF NEW.status <> 'INACTIVE' OR NEW.version <> 1 OR NEW.published_revision_id IS NOT NULL THEN
      RAISE EXCEPTION 'New team member profiles must start INACTIVE at version 1';
    END IF;
    RETURN NEW;
  END IF;

  IF NEW.id IS DISTINCT FROM OLD.id OR NEW.slug IS DISTINCT FROM OLD.slug
     OR NEW.category_code IS DISTINCT FROM OLD.category_code
     OR NEW.created_at IS DISTINCT FROM OLD.created_at THEN
    RAISE EXCEPTION 'Team member profile identity is immutable';
  END IF;
  IF NEW.version <> OLD.version + 1 THEN
    RAISE EXCEPTION 'Team member profile version must increment exactly once';
  END IF;
  IF OLD.status = 'ARCHIVED' AND NEW.status <> 'ARCHIVED' THEN
    RAISE EXCEPTION 'Archived team member profiles are terminal';
  END IF;
  IF NEW.status IS DISTINCT FROM OLD.status AND NOT (
    (OLD.status = 'INACTIVE' AND NEW.status IN ('ACTIVE', 'ARCHIVED'))
    OR (OLD.status = 'ACTIVE' AND NEW.status IN ('INACTIVE', 'ARCHIVED'))
  ) THEN
    RAISE EXCEPTION 'Invalid team member profile transition: % -> %', OLD.status, NEW.status;
  END IF;
  IF NEW.status = 'ACTIVE' AND NEW.published_revision_id IS NULL THEN
    RAISE EXCEPTION 'Active team member profile requires a published revision';
  END IF;
  IF NEW.status = 'ARCHIVED' AND NEW.current_draft_revision_id IS NOT NULL THEN
    RAISE EXCEPTION 'Archived team member profile cannot retain an active draft pointer';
  END IF;
  IF NEW.current_draft_revision_id IS NOT NULL THEN
    SELECT status INTO draft_state FROM team_member_profile_revisions
    WHERE id = NEW.current_draft_revision_id AND team_member_profile_id = NEW.id;
    IF draft_state IS DISTINCT FROM 'DRAFT' THEN
      RAISE EXCEPTION 'Current draft pointer must reference a DRAFT revision';
    END IF;
  END IF;
  IF NEW.published_revision_id IS NOT NULL THEN
    SELECT status INTO published_state FROM team_member_profile_revisions
    WHERE id = NEW.published_revision_id AND team_member_profile_id = NEW.id;
    IF published_state IS DISTINCT FROM 'PUBLISHED' THEN
      RAISE EXCEPTION 'Published pointer must reference a PUBLISHED revision';
    END IF;
  END IF;

  NEW.updated_at := clock_timestamp();
  RETURN NEW;
END;
$func$;

CREATE TRIGGER team_member_profile_lifecycle_guard
  BEFORE INSERT OR UPDATE ON team_member_profiles
  FOR EACH ROW EXECUTE FUNCTION guard_team_member_profile_lifecycle();

CREATE OR REPLACE FUNCTION validate_team_member_profile_revision_pointers()
RETURNS trigger
LANGUAGE plpgsql
AS $func$
DECLARE profile_row team_member_profiles%ROWTYPE; draft_state VARCHAR(24); published_state VARCHAR(24);
BEGIN
  SELECT * INTO profile_row FROM team_member_profiles WHERE id = NEW.id;
  IF NOT FOUND THEN RETURN NULL; END IF;

  IF profile_row.current_draft_revision_id IS NOT NULL THEN
    SELECT status INTO draft_state FROM team_member_profile_revisions
    WHERE id = profile_row.current_draft_revision_id AND team_member_profile_id = profile_row.id;
    IF draft_state IS DISTINCT FROM 'DRAFT' THEN
      RAISE EXCEPTION 'Team member current draft pointer is inconsistent';
    END IF;
  END IF;
  IF EXISTS (
    SELECT 1 FROM team_member_profile_revisions
    WHERE team_member_profile_id = profile_row.id AND status = 'DRAFT'
      AND id IS DISTINCT FROM profile_row.current_draft_revision_id
  ) THEN
    RAISE EXCEPTION 'Team member profile has an unreferenced DRAFT revision';
  END IF;
  IF profile_row.published_revision_id IS NOT NULL THEN
    SELECT status INTO published_state FROM team_member_profile_revisions
    WHERE id = profile_row.published_revision_id AND team_member_profile_id = profile_row.id;
    IF published_state IS DISTINCT FROM 'PUBLISHED' THEN
      RAISE EXCEPTION 'Team member published pointer is inconsistent';
    END IF;
  END IF;
  IF EXISTS (
    SELECT 1 FROM team_member_profile_revisions
    WHERE team_member_profile_id = profile_row.id AND status = 'PUBLISHED'
      AND id IS DISTINCT FROM profile_row.published_revision_id
  ) THEN
    RAISE EXCEPTION 'Team member profile has an unreferenced PUBLISHED revision';
  END IF;
  IF profile_row.status = 'ACTIVE' AND profile_row.published_revision_id IS NULL THEN
    RAISE EXCEPTION 'Active team member profile requires a published pointer';
  END IF;
  RETURN NULL;
END;
$func$;

CREATE CONSTRAINT TRIGGER team_member_profile_pointer_integrity
  AFTER INSERT OR UPDATE ON team_member_profiles
  DEFERRABLE INITIALLY DEFERRED
  FOR EACH ROW EXECUTE FUNCTION validate_team_member_profile_revision_pointers();

GRANT SELECT ON team_member_profiles, team_member_profile_revisions, team_member_profile_revision_media
  TO media_delivery_manager, media_public_delivery, media_cache_invalidation, media_cleanup_worker;
GRANT SELECT ON team_member_profile_revision_media, team_member_profile_revisions, team_member_profiles
  TO media_cleanup_worker;
