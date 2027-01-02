-- Bukti Review melekat pada revision produk tertentu dan tidak ikut berpindah ke draft berikutnya.
-- OWNER dan ADMIN dapat melakukan Review sebagai bagian dari operasi Catalog rutin.
DO $required_roles$
BEGIN
  IF EXISTS (SELECT 1 FROM roles WHERE code IN ('OWNER', 'ADMIN') AND is_system = false) THEN
    RAISE EXCEPTION 'OWNER and ADMIN role codes are reserved for ZiroCraft system roles';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM roles WHERE code = 'OWNER' AND is_system = true)
     OR NOT EXISTS (SELECT 1 FROM roles WHERE code = 'ADMIN' AND is_system = true) THEN
    RAISE EXCEPTION 'System OWNER and ADMIN roles must exist before Catalog Review permissions are granted';
  END IF;
END;
$required_roles$;

CREATE TABLE travel_product_revision_reviews (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  travel_product_revision_id UUID NOT NULL,
  travel_product_id UUID NOT NULL,
  reviewed_by_user_id UUID NOT NULL,
  reviewed_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT travel_product_revision_reviews_revision_scope_fk
    FOREIGN KEY (travel_product_revision_id, travel_product_id)
    REFERENCES travel_product_revisions(id, travel_product_id)
    ON DELETE RESTRICT ON UPDATE RESTRICT,
  CONSTRAINT travel_product_revision_reviews_reviewer_fk
    FOREIGN KEY (reviewed_by_user_id) REFERENCES users(id)
    ON DELETE RESTRICT ON UPDATE RESTRICT
);

CREATE INDEX travel_product_revision_reviews_revision_reviewed_at_idx
  ON travel_product_revision_reviews(travel_product_revision_id, reviewed_at DESC, id);

CREATE OR REPLACE FUNCTION guard_travel_product_revision_review_insert()
RETURNS trigger LANGUAGE plpgsql AS $review_guard$
DECLARE
  current_revision_id UUID;
  revision_state VARCHAR(24);
BEGIN
  SELECT product.current_draft_revision_id, revision.publication_state
    INTO current_revision_id, revision_state
  FROM travel_products product
  INNER JOIN travel_product_revisions revision
    ON revision.id = NEW.travel_product_revision_id
   AND revision.travel_product_id = NEW.travel_product_id
  WHERE product.id = NEW.travel_product_id
  FOR UPDATE OF product;

  IF NOT FOUND
     OR current_revision_id IS DISTINCT FROM NEW.travel_product_revision_id
     OR revision_state IS DISTINCT FROM 'DRAFT' THEN
    RAISE EXCEPTION 'TravelProduct review evidence must reference the current DRAFT revision';
  END IF;

  RETURN NEW;
END;
$review_guard$;

CREATE TRIGGER travel_product_revision_reviews_current_draft_guard
BEFORE INSERT ON travel_product_revision_reviews
FOR EACH ROW EXECUTE FUNCTION guard_travel_product_revision_review_insert();

CREATE OR REPLACE FUNCTION prevent_travel_product_revision_review_mutation()
RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  RAISE EXCEPTION 'TravelProduct revision review evidence is append-only';
END;
$$;

CREATE TRIGGER travel_product_revision_reviews_immutable_trg
BEFORE UPDATE OR DELETE ON travel_product_revision_reviews
FOR EACH ROW EXECUTE FUNCTION prevent_travel_product_revision_review_mutation();

INSERT INTO permissions (code, description)
VALUES ('catalog.product.review', 'Mencatat bukti Review atas revision TravelProduct yang tersimpan.')
ON CONFLICT (code) DO NOTHING;

INSERT INTO role_permissions (role_id, permission_id)
SELECT role.id, permission.id
FROM roles role
CROSS JOIN permissions permission
WHERE role.code IN ('OWNER', 'ADMIN')
  AND role.is_system = true
  AND permission.code = 'catalog.product.review'
ON CONFLICT (role_id, permission_id) DO NOTHING;
