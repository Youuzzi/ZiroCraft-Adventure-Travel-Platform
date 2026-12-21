ALTER TABLE product_facilities
  ADD COLUMN sort_order integer NOT NULL DEFAULT 0;

WITH ranked AS (
  SELECT id, row_number() OVER (PARTITION BY travel_product_id ORDER BY name, id) - 1 AS position
  FROM product_facilities
)
UPDATE product_facilities AS target
SET sort_order = ranked.position
FROM ranked
WHERE target.id = ranked.id;

ALTER TABLE product_facilities
  ADD CONSTRAINT product_facilities_sort_order_ck CHECK (sort_order >= 0);

ALTER TABLE product_requirements
  ADD COLUMN sort_order integer NOT NULL DEFAULT 0;

WITH ranked AS (
  SELECT id, row_number() OVER (PARTITION BY travel_product_id ORDER BY title, id) - 1 AS position
  FROM product_requirements
)
UPDATE product_requirements AS target
SET sort_order = ranked.position
FROM ranked
WHERE target.id = ranked.id;

ALTER TABLE product_requirements
  ADD CONSTRAINT product_requirements_sort_order_ck CHECK (sort_order >= 0);

ALTER TABLE product_safety_notices
  ADD COLUMN sort_order integer NOT NULL DEFAULT 0;

WITH ranked AS (
  SELECT id, row_number() OVER (PARTITION BY travel_product_id ORDER BY title, id) - 1 AS position
  FROM product_safety_notices
)
UPDATE product_safety_notices AS target
SET sort_order = ranked.position
FROM ranked
WHERE target.id = ranked.id;

ALTER TABLE product_safety_notices
  ADD CONSTRAINT product_safety_notices_sort_order_ck CHECK (sort_order >= 0);
