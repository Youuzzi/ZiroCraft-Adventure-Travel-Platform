-- Media asset purpose read-only preflight.
-- Run against the exact target database before applying the purpose migration:
--   psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -f packages/database/prisma/preflight/media_asset_purpose_preflight.sql
-- This inventories database references only. It does NOT verify object-storage existence,
-- immutable object versions, byte size, or checksum; those require the storage adapter.
BEGIN TRANSACTION READ ONLY;

WITH media_refs AS (
  SELECT media_asset_id, 'CMS_CONTENT'::text AS purpose, 'gallery_items'::text AS source_table, id::text AS source_id
  FROM gallery_items
  UNION ALL
  SELECT media_asset_id, 'CMS_CONTENT', 'page_revision_media', id::text
  FROM page_revision_media
  UNION ALL
  SELECT media_asset_id, 'CMS_CONTENT', 'site_configuration_revision_media', id::text
  FROM site_configuration_revision_media
  UNION ALL
  SELECT media_asset_id, 'CATALOG_CONTENT', 'product_media', id::text
  FROM product_media
  UNION ALL
  SELECT media_asset_id, 'CATALOG_CONTENT', 'travel_product_revision_media', id::text
  FROM travel_product_revision_media
  UNION ALL
  SELECT proof_media_asset_id, 'PAYMENT_PROOF', 'payment_submissions', id::text
  FROM payment_submissions
  WHERE proof_media_asset_id IS NOT NULL
  UNION ALL
  SELECT proof_media_asset_id, 'REFUND_PROOF', 'refund_payouts', id::text
  FROM refund_payouts
  WHERE proof_media_asset_id IS NOT NULL
  UNION ALL
  SELECT attachment_media_asset_id, 'EXPENSE_ATTACHMENT', 'expenses', id::text
  FROM expenses
  WHERE attachment_media_asset_id IS NOT NULL
),
asset_inventory AS (
  SELECT
    ma.id,
    ma.storage_key,
    ma.mime_type,
    ma.size_bytes,
    ma.checksum,
    ma.visibility,
    ma.scan_status,
    COUNT(mr.media_asset_id) AS reference_count,
    COUNT(DISTINCT mr.purpose) AS purpose_count,
    COUNT(DISTINCT mr.source_table || ':' || mr.source_id) AS distinct_source_count,
    COUNT(DISTINCT mr.source_table || ':' || mr.source_id)
      FILTER (WHERE mr.purpose IN ('PAYMENT_PROOF', 'REFUND_PROOF', 'EXPENSE_ATTACHMENT')) AS financial_source_count,
    ARRAY_AGG(DISTINCT mr.purpose) FILTER (WHERE mr.purpose IS NOT NULL) AS purposes,
    ARRAY_AGG(DISTINCT mr.source_table || ':' || mr.source_id)
      FILTER (WHERE mr.source_table IS NOT NULL) AS sources
  FROM media_assets ma
  LEFT JOIN media_refs mr ON mr.media_asset_id = ma.id
  GROUP BY ma.id
)
SELECT
  COUNT(*) AS total_media_assets,
  COUNT(*) FILTER (WHERE reference_count = 0) AS orphan_assets,
  COUNT(*) FILTER (WHERE reference_count > 0 AND purpose_count = 1) AS single_purpose_assets,
  COUNT(*) FILTER (WHERE purpose_count > 1) AS cross_purpose_assets,
  COUNT(*) FILTER (
    WHERE purpose_count = 1
      AND purposes && ARRAY['PAYMENT_PROOF', 'REFUND_PROOF', 'EXPENSE_ATTACHMENT']::text[]
      AND financial_source_count > 1
  ) AS financial_same_purpose_reuse_assets,
  COUNT(*) FILTER (WHERE storage_key IS NULL OR btrim(storage_key) = '') AS missing_storage_keys,
  COUNT(*) FILTER (WHERE checksum IS NULL OR btrim(checksum) = '') AS missing_checksums,
  COUNT(*) FILTER (WHERE size_bytes <= 0) AS invalid_size_assets,
  COUNT(*) FILTER (
    WHERE (purposes && ARRAY['PAYMENT_PROOF', 'REFUND_PROOF', 'EXPENSE_ATTACHMENT']::text[] AND visibility <> 'RESTRICTED')
       OR (purposes && ARRAY['CMS_CONTENT', 'CATALOG_CONTENT']::text[] AND visibility = 'RESTRICTED')
  ) AS purpose_visibility_mismatch_assets
FROM asset_inventory;

WITH media_refs AS (
  SELECT media_asset_id, 'CMS_CONTENT'::text AS purpose, 'gallery_items'::text AS source_table, id::text AS source_id
  FROM gallery_items
  UNION ALL
  SELECT media_asset_id, 'CMS_CONTENT', 'page_revision_media', id::text FROM page_revision_media
  UNION ALL
  SELECT media_asset_id, 'CMS_CONTENT', 'site_configuration_revision_media', id::text FROM site_configuration_revision_media
  UNION ALL
  SELECT media_asset_id, 'CATALOG_CONTENT', 'product_media', id::text FROM product_media
  UNION ALL
  SELECT media_asset_id, 'CATALOG_CONTENT', 'travel_product_revision_media', id::text FROM travel_product_revision_media
  UNION ALL
  SELECT proof_media_asset_id, 'PAYMENT_PROOF', 'payment_submissions', id::text
  FROM payment_submissions WHERE proof_media_asset_id IS NOT NULL
  UNION ALL
  SELECT proof_media_asset_id, 'REFUND_PROOF', 'refund_payouts', id::text
  FROM refund_payouts WHERE proof_media_asset_id IS NOT NULL
  UNION ALL
  SELECT attachment_media_asset_id, 'EXPENSE_ATTACHMENT', 'expenses', id::text
  FROM expenses WHERE attachment_media_asset_id IS NOT NULL
),
asset_inventory AS (
  SELECT
    ma.id,
    ma.storage_key,
    ma.mime_type,
    ma.size_bytes,
    ma.checksum,
    ma.visibility,
    ma.scan_status,
    COUNT(mr.media_asset_id) AS reference_count,
    COUNT(DISTINCT mr.purpose) AS purpose_count,
    COUNT(DISTINCT mr.source_table || ':' || mr.source_id) AS distinct_source_count,
    COUNT(DISTINCT mr.source_table || ':' || mr.source_id)
      FILTER (WHERE mr.purpose IN ('PAYMENT_PROOF', 'REFUND_PROOF', 'EXPENSE_ATTACHMENT')) AS financial_source_count,
    ARRAY_AGG(DISTINCT mr.purpose) FILTER (WHERE mr.purpose IS NOT NULL) AS purposes,
    ARRAY_AGG(DISTINCT mr.source_table || ':' || mr.source_id)
      FILTER (WHERE mr.source_table IS NOT NULL) AS sources
  FROM media_assets ma
  LEFT JOIN media_refs mr ON mr.media_asset_id = ma.id
  GROUP BY ma.id
)
SELECT
  id,
  purposes,
  sources,
  reference_count,
  purpose_count,
  distinct_source_count,
  financial_source_count,
  visibility,
  scan_status,
  mime_type,
  size_bytes,
  checksum,
  storage_key,
  CASE
    WHEN purpose_count > 1 THEN 'BLOCK: CROSS_PURPOSE_SPLIT_REQUIRED'
    WHEN reference_count = 0 THEN 'BLOCK: ORPHAN_PROVENANCE_REVIEW_REQUIRED'
    WHEN purpose_count = 1
      AND purposes && ARRAY['PAYMENT_PROOF', 'REFUND_PROOF', 'EXPENSE_ATTACHMENT']::text[]
      AND financial_source_count > 1 THEN 'BLOCK: FINANCIAL_ASSET_MUST_BE_SPLIT_PER_SOURCE'
    WHEN storage_key IS NULL OR btrim(storage_key) = '' OR checksum IS NULL OR btrim(checksum) = '' OR size_bytes <= 0
      THEN 'BLOCK: INVALID_STORAGE_METADATA'
    WHEN (purposes && ARRAY['PAYMENT_PROOF', 'REFUND_PROOF', 'EXPENSE_ATTACHMENT']::text[] AND visibility <> 'RESTRICTED')
      OR (purposes && ARRAY['CMS_CONTENT', 'CATALOG_CONTENT']::text[] AND visibility = 'RESTRICTED')
      THEN 'BLOCK: PURPOSE_VISIBILITY_MISMATCH'
    ELSE 'REVIEW: VERIFY_STORAGE_OBJECT_AND_CLASSIFICATION'
  END AS preflight_result
FROM asset_inventory
ORDER BY purpose_count DESC, reference_count DESC, id;

SELECT
  rp.id AS refund_payout_id,
  rp.refund_id,
  rp.amount AS payout_amount,
  rp.currency AS payout_currency,
  rpa.id AS payout_attempt_id,
  rpa.status AS attempt_status,
  rpa.intended_amount,
  rpa.currency AS attempt_currency
FROM refund_payouts rp
LEFT JOIN refund_payout_attempts rpa
  ON rpa.payout_id = rp.id
 AND rpa.refund_id = rp.refund_id
 AND rpa.status = 'SUCCEEDED'
WHERE rpa.id IS NULL
   OR rpa.intended_amount <> rp.amount
   OR rpa.currency <> rp.currency
ORDER BY rp.id;

COMMIT;
