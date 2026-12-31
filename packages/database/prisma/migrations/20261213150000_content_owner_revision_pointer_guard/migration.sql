CREATE OR REPLACE FUNCTION enforce_draft_revision_pointer()
RETURNS trigger
LANGUAGE plpgsql
AS $func$
DECLARE
  v_owner_status text;
  v_draft_revision_id uuid;
  v_published_revision_id uuid;
  v_draft_revision_state text;
  v_published_revision_state text;
BEGIN
  IF TG_TABLE_NAME = 'pages' THEN
    SELECT p.status, p.current_draft_revision_id, p.published_revision_id
      INTO v_owner_status, v_draft_revision_id, v_published_revision_id
      FROM pages AS p WHERE p.id = NEW.id;
    IF v_draft_revision_id IS NOT NULL THEN
      SELECT r.publication_state INTO v_draft_revision_state
        FROM page_revisions AS r WHERE r.id = v_draft_revision_id;
    END IF;
    IF v_published_revision_id IS NOT NULL THEN
      SELECT r.publication_state INTO v_published_revision_state
        FROM page_revisions AS r WHERE r.id = v_published_revision_id;
    END IF;
  ELSIF TG_TABLE_NAME = 'travel_products' THEN
    SELECT p.status, p.current_draft_revision_id, p.published_revision_id
      INTO v_owner_status, v_draft_revision_id, v_published_revision_id
      FROM travel_products AS p WHERE p.id = NEW.id;
    IF v_draft_revision_id IS NOT NULL THEN
      SELECT r.publication_state INTO v_draft_revision_state
        FROM travel_product_revisions AS r WHERE r.id = v_draft_revision_id;
    END IF;
    IF v_published_revision_id IS NOT NULL THEN
      SELECT r.publication_state INTO v_published_revision_state
        FROM travel_product_revisions AS r WHERE r.id = v_published_revision_id;
    END IF;
  ELSE
    SELECT s.status, s.current_draft_revision_id, s.published_revision_id
      INTO v_owner_status, v_draft_revision_id, v_published_revision_id
      FROM site_configurations AS s WHERE s.id = NEW.id;
    IF v_draft_revision_id IS NOT NULL THEN
      SELECT r.publication_state INTO v_draft_revision_state
        FROM site_configuration_revisions AS r WHERE r.id = v_draft_revision_id;
    END IF;
    IF v_published_revision_id IS NOT NULL THEN
      SELECT r.publication_state INTO v_published_revision_state
        FROM site_configuration_revisions AS r WHERE r.id = v_published_revision_id;
    END IF;
  END IF;

  IF v_owner_status = 'DRAFT' AND v_draft_revision_id IS NULL THEN
    RAISE EXCEPTION 'DRAFT content owner must reference its current draft revision at transaction commit';
  END IF;
  IF v_draft_revision_id IS NOT NULL AND v_draft_revision_state IS DISTINCT FROM 'DRAFT' THEN
    RAISE EXCEPTION 'current_draft_revision_id must point to a DRAFT revision';
  END IF;
  IF v_published_revision_id IS NOT NULL AND v_published_revision_state IS DISTINCT FROM 'PUBLISHED' THEN
    RAISE EXCEPTION 'published_revision_id must point to the current PUBLISHED revision';
  END IF;
  RETURN NULL;
END;
$func$;
