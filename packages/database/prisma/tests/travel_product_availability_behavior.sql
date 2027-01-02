BEGIN;
DO $travel_product_availability_behavior$
DECLARE
  owner_id UUID := gen_random_uuid();
  owner_role_id UUID;
  product_id UUID := gen_random_uuid();
  revision_id UUID := gen_random_uuid();
  public_count BIGINT;
  pointer_id UUID;
  publication_status TEXT;
  off_rejected BOOLEAN := false;
BEGIN
  SELECT id INTO owner_role_id FROM roles WHERE code = 'OWNER' AND is_system = true;
  IF owner_role_id IS NULL THEN RAISE EXCEPTION 'OWNER role missing'; END IF;
  INSERT INTO users (id,email,normalized_email,display_name,password_hash,status)
  VALUES (owner_id,'trip-availability-owner@example.test','trip-availability-owner@example.test','Owner Availability Test','!','ACTIVE');
  INSERT INTO user_roles (user_id,role_id) VALUES (owner_id,owner_role_id);

  INSERT INTO travel_products (id, slug, participation_type, status)
  VALUES (product_id, 'availability-contract-test', 'OPEN_TRIP', 'DRAFT');

  INSERT INTO travel_product_revisions (
    id, travel_product_id, revision_number, content_snapshot, publication_state, edited_by_user_id
  ) VALUES (
    revision_id, product_id, 1,
    '{"schemaVersion":1,"templateVersion":1,"content":{"title":"Trip availability test","description":"Konten untuk pengujian status operasional."},"destinations":[],"experienceCategories":[],"packages":[]}'::jsonb,
    'DRAFT', owner_id
  );

  UPDATE travel_products SET current_draft_revision_id = revision_id WHERE id = product_id;
  INSERT INTO travel_product_revision_reviews (id, travel_product_revision_id, travel_product_id, reviewed_by_user_id)
  VALUES (gen_random_uuid(), revision_id, product_id, owner_id);
  UPDATE travel_product_revisions SET publication_state = 'PUBLISHED', published_at = NOW()
  WHERE id = revision_id;
  UPDATE travel_products
  SET status = 'PUBLISHED', published_revision_id = revision_id, current_draft_revision_id = NULL
  WHERE id = product_id;

  SELECT count(*) INTO public_count
  FROM travel_products product
  INNER JOIN travel_product_revisions revision ON revision.id = product.published_revision_id
    AND revision.travel_product_id = product.id AND revision.publication_state = 'PUBLISHED'
  WHERE product.id = product_id AND product.status = 'PUBLISHED' AND product.availability_status = 'ON';
  IF public_count <> 1 THEN RAISE EXCEPTION 'Published ON Trip must be publicly eligible'; END IF;

  UPDATE travel_products
  SET availability_status = 'OFF', availability_reason = 'Penutupan akses kawasan',
      availability_changed_at = NOW(), availability_changed_by_user_id = owner_id
  WHERE id = product_id;

  SELECT count(*) INTO public_count
  FROM travel_products product
  INNER JOIN travel_product_revisions revision ON revision.id = product.published_revision_id
    AND revision.travel_product_id = product.id AND revision.publication_state = 'PUBLISHED'
  WHERE product.id = product_id AND product.status = 'PUBLISHED' AND product.availability_status = 'ON';
  IF public_count <> 0 THEN RAISE EXCEPTION 'OFF Trip must be hidden from public eligibility'; END IF;

  SELECT published_revision_id, status INTO pointer_id, publication_status
  FROM travel_products WHERE id = product_id;
  IF pointer_id <> revision_id OR publication_status <> 'PUBLISHED' THEN
    RAISE EXCEPTION 'OFF must preserve publication status and published revision';
  END IF;

  UPDATE travel_products
  SET availability_status = 'ON', availability_reason = 'Kondisi operasional sudah diperiksa kembali',
      availability_changed_at = NOW(), availability_changed_by_user_id = owner_id
  WHERE id = product_id;

  SELECT count(*) INTO public_count
  FROM travel_products product
  INNER JOIN travel_product_revisions revision ON revision.id = product.published_revision_id
    AND revision.travel_product_id = product.id AND revision.publication_state = 'PUBLISHED'
  WHERE product.id = product_id AND product.status = 'PUBLISHED' AND product.availability_status = 'ON';
  IF public_count <> 1 THEN RAISE EXCEPTION 'Re-enabled Trip must restore public eligibility'; END IF;

  BEGIN
    UPDATE travel_products SET availability_status = 'OFF', availability_reason = NULL WHERE id = product_id;
  EXCEPTION WHEN check_violation THEN off_rejected := true;
  END;
  IF NOT off_rejected THEN RAISE EXCEPTION 'OFF without reason must be rejected'; END IF;
END;
$travel_product_availability_behavior$;
ROLLBACK;
