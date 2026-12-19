-- Navigation V1 is a flat ordered list. Existing child records remain intact;
-- dropping the relationship turns every former child into a normal menu item.
ALTER TABLE navigation_items
  DROP CONSTRAINT IF EXISTS navigation_items_parent_id_fkey;

ALTER TABLE navigation_items
  DROP COLUMN IF EXISTS parent_id;
