-- Navigation V1 is a flat ordered list. Existing child records remain intact;
-- their relative sort order is retained and normalized to unique positions.
WITH ranked_navigation AS (
  SELECT id,
         (ROW_NUMBER() OVER (PARTITION BY menu_id ORDER BY sort_order, id) - 1)::integer AS flat_sort_order
  FROM navigation_items
)
UPDATE navigation_items AS item
SET sort_order = ranked.flat_sort_order
FROM ranked_navigation AS ranked
WHERE item.id = ranked.id;

ALTER TABLE navigation_items
  DROP CONSTRAINT IF EXISTS navigation_items_parent_id_fkey;

ALTER TABLE navigation_items
  DROP COLUMN IF EXISTS parent_id;
