ALTER TABLE travel_products
  ADD COLUMN availability_status VARCHAR(3) NOT NULL DEFAULT 'ON',
  ADD COLUMN availability_reason VARCHAR(240),
  ADD COLUMN availability_changed_at TIMESTAMPTZ(6),
  ADD COLUMN availability_changed_by_user_id UUID;

ALTER TABLE travel_products
  ADD CONSTRAINT travel_products_availability_status_ck
    CHECK (availability_status IN ('ON', 'OFF')),
  ADD CONSTRAINT travel_products_availability_reason_ck
    CHECK (
      (availability_reason IS NULL OR length(btrim(availability_reason)) BETWEEN 8 AND 240)
      AND (availability_status <> 'OFF' OR availability_reason IS NOT NULL)
    ),
  ADD CONSTRAINT travel_products_availability_changed_by_fk
    FOREIGN KEY (availability_changed_by_user_id) REFERENCES users(id)
    ON DELETE RESTRICT ON UPDATE RESTRICT;

-- ON is the column default. Only legacy UNPUBLISHED products need a data
-- transition; avoid no-op UPDATEs on DRAFT owners because the deferred CMS
-- revision-pointer guard validates every updated TravelProduct at commit.
UPDATE travel_products
SET availability_status = 'OFF',
    availability_reason = 'Status sebelumnya tidak dipublikasikan saat migrasi',
    availability_changed_at = updated_at
WHERE status = 'UNPUBLISHED';

CREATE INDEX travel_products_public_availability_idx
  ON travel_products(status, availability_status, updated_at DESC);

INSERT INTO permissions (code, description)
VALUES ('catalog.product.availability.manage', 'Mengubah status operasional ON/OFF TravelProduct tanpa mengubah publikasi.')
ON CONFLICT (code) DO NOTHING;

INSERT INTO role_permissions (role_id, permission_id)
SELECT role.id, permission.id
FROM roles role CROSS JOIN permissions permission
WHERE role.code = 'OWNER' AND role.is_system = true
  AND permission.code = 'catalog.product.availability.manage'
ON CONFLICT (role_id, permission_id) DO NOTHING;
