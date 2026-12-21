-- Package-specific exclusions are editable source data and are copied into a
-- future immutable TravelProductRevision snapshot by the Catalog publication flow.
CREATE TABLE package_exclusions (
  id UUID NOT NULL DEFAULT gen_random_uuid(),
  price_package_id UUID NOT NULL,
  title VARCHAR(180) NOT NULL,
  description TEXT,
  sort_order INTEGER NOT NULL DEFAULT 0,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT package_exclusions_pkey PRIMARY KEY (id),
  CONSTRAINT package_exclusions_sort_order_ck CHECK (sort_order >= 0),
  CONSTRAINT package_exclusions_price_package_id_fkey FOREIGN KEY (price_package_id)
    REFERENCES price_packages (id) ON DELETE RESTRICT ON UPDATE RESTRICT
);

CREATE INDEX package_exclusions_price_package_id_sort_order_id_idx
  ON package_exclusions (price_package_id, sort_order, id);
