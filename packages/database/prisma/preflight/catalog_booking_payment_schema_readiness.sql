-- Read-only Catalog / Booking / Payment schema-readiness data preflight.
-- Run against a representative populated target database BEFORE preparing DDL:
--   psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -f packages/database/prisma/preflight/catalog_booking_payment_schema_readiness.sql
--
-- This script is intentionally observational. It does not UPDATE, DELETE, INSERT,
-- ALTER, lock application tables for writes, or infer historical business prices.
-- Every non-zero result requires classification; it is not an instruction to backfill.
BEGIN TRANSACTION READ ONLY;

-- 1. PricePackage and Departure: legacy null package references and invalid tiers.
SELECT
  'price_packages_invalid_participant_range_or_amount' AS check_name,
  COUNT(*)::bigint AS affected_rows
FROM price_packages
WHERE min_participants < 1
   OR (max_participants IS NOT NULL AND max_participants < min_participants)
   OR base_amount < 0;

SELECT
  'departures_without_fixed_price_package' AS check_name,
  COUNT(*)::bigint AS affected_rows
FROM departures
WHERE price_package_id IS NULL;
-- This is an informational count: a NULL Departure.price_package_id means the
-- Departure is not fixed to one package; Booking still selects a valid package.

SELECT
  d.id AS departure_id,
  d.departure_reference,
  d.travel_product_id,
  d.price_package_id,
  pp.travel_product_id AS package_travel_product_id,
  pp.code AS package_code
FROM departures d
LEFT JOIN price_packages pp ON pp.id = d.price_package_id
WHERE d.price_package_id IS NOT NULL
  AND (pp.id IS NULL OR pp.travel_product_id IS DISTINCT FROM d.travel_product_id)
ORDER BY d.departure_reference, d.id;

-- 2. Meeting Point pricing: NULL is unresolved, not an implicit zero.
SELECT
  'package_meeting_point_prices_null_amount' AS check_name,
  COUNT(*)::bigint AS affected_rows
FROM package_meeting_point_prices
WHERE amount IS NULL;

SELECT
  pmpp.id,
  pmpp.price_package_id,
  pp.code AS package_code,
  pmpp.meeting_point_id,
  mp.code AS meeting_point_code,
  pmpp.amount,
  pmpp.currency
FROM package_meeting_point_prices pmpp
JOIN price_packages pp ON pp.id = pmpp.price_package_id
JOIN meeting_points mp ON mp.id = pmpp.meeting_point_id
WHERE pmpp.amount IS NULL
ORDER BY pp.travel_product_id, pp.code, mp.code, pmpp.id;

-- 3. Departure / Meeting Point: package ownership and legacy adjustment usage.
SELECT
  dmp.id AS departure_meeting_point_id,
  dmp.departure_id,
  d.departure_reference,
  d.price_package_id AS departure_price_package_id,
  dmp.price_package_id AS mapping_price_package_id,
  d.travel_product_id AS departure_product_id,
  dmp.travel_product_id AS mapping_product_id,
  dmp.meeting_point_id,
  dmp.price_adjustment,
  dmp.currency
FROM departure_meeting_points dmp
JOIN departures d ON d.id = dmp.departure_id
WHERE (d.price_package_id IS NOT NULL AND d.price_package_id IS DISTINCT FROM dmp.price_package_id)
   OR d.travel_product_id IS DISTINCT FROM dmp.travel_product_id
   OR dmp.price_adjustment <> 0
ORDER BY d.departure_reference, dmp.meeting_point_id, dmp.id;

SELECT
  'departure_meeting_points_nonzero_legacy_price_adjustment' AS check_name,
  COUNT(*)::bigint AS affected_rows
FROM departure_meeting_points
WHERE price_adjustment <> 0;

-- 4. Add-on: invalid product-level mapping and quantity bounds.
SELECT
  pa.id AS product_add_on_id,
  pa.travel_product_id,
  pa.add_on_id,
  pa.price_override,
  pa.is_available,
  pa.min_quantity,
  pa.max_quantity,
  a.pricing_unit,
  a.base_amount,
  a.currency,
  a.is_active AS add_on_is_active
FROM product_add_ons pa
JOIN add_ons a ON a.id = pa.add_on_id
WHERE pa.min_quantity < 0
   OR (pa.max_quantity IS NOT NULL AND pa.max_quantity < pa.min_quantity)
   OR pa.price_override < 0
   OR a.base_amount < 0
ORDER BY pa.travel_product_id, pa.add_on_id;

-- 5. Booking source shape: classify legacy Offer-based and direct package-based rows.
SELECT
  b.id AS booking_id,
  b.booking_reference,
  b.participation_type_snapshot,
  b.departure_id,
  d.price_package_id AS departure_price_package_id,
  b.price_package_id AS booking_price_package_id,
  b.private_trip_offer_id,
  b.currency,
  b.grand_total
FROM bookings b
JOIN departures d ON d.id = b.departure_id
WHERE (b.private_trip_offer_id IS NOT NULL AND b.price_package_id IS NOT NULL)
   OR (b.private_trip_offer_id IS NULL AND b.price_package_id IS NULL)
   OR (d.price_package_id IS NOT NULL AND d.price_package_id IS DISTINCT FROM b.price_package_id)
ORDER BY b.created_at, b.booking_reference;

SELECT
  'private_trip_offer_backed_bookings' AS check_name,
  COUNT(*)::bigint AS affected_rows
FROM bookings
WHERE private_trip_offer_id IS NOT NULL;

-- 6. Public checkout context: report legacy target combinations and completion linkage.
SELECT
  pcc.id AS checkout_context_id,
  pcc.checkout_kind,
  pcc.departure_id,
  pcc.private_trip_offer_id,
  pcc.booking_id,
  pcc.status,
  pcc.completed_at,
  CASE
    WHEN pcc.checkout_kind = 'OPEN_TRIP_BOOKING'
      AND (pcc.departure_id IS NULL OR pcc.private_trip_offer_id IS NOT NULL)
      THEN 'BLOCK: INVALID_OPEN_TRIP_TARGET'
    WHEN pcc.checkout_kind = 'PRIVATE_TRIP_BOOKING'
      AND (pcc.departure_id IS NULL OR pcc.private_trip_offer_id IS NOT NULL)
      THEN 'BLOCK: INVALID_PRIVATE_TRIP_CATALOG_TARGET'
    WHEN pcc.checkout_kind = 'PRIVATE_TRIP_OFFER_ACCEPTANCE'
      AND (pcc.private_trip_offer_id IS NULL OR pcc.departure_id IS NOT NULL)
      THEN 'LEGACY: OFFER_BASED_PRIVATE_TRIP_TARGET'
    WHEN pcc.status = 'COMPLETED'
      AND (pcc.booking_id IS NULL OR pcc.completed_at IS NULL)
      THEN 'BLOCK: COMPLETED_WITHOUT_BOOKING_LINK'
    ELSE 'REVIEW'
  END AS preflight_result
FROM public_checkout_contexts pcc
WHERE (pcc.checkout_kind = 'OPEN_TRIP_BOOKING'
       AND (pcc.departure_id IS NULL OR pcc.private_trip_offer_id IS NOT NULL))
   OR (pcc.checkout_kind = 'PRIVATE_TRIP_BOOKING'
       AND (pcc.departure_id IS NULL OR pcc.private_trip_offer_id IS NOT NULL))
   OR (pcc.checkout_kind = 'PRIVATE_TRIP_OFFER_ACCEPTANCE'
       AND (pcc.private_trip_offer_id IS NULL OR pcc.departure_id IS NOT NULL))
   OR (pcc.status = 'COMPLETED'
       AND (pcc.booking_id IS NULL OR pcc.completed_at IS NULL))
ORDER BY pcc.created_at, pcc.id;

-- 7. Snapshot coverage and header consistency. Historical gaps are reported, not repaired.
SELECT
  'bookings_without_booking_price_snapshot' AS check_name,
  COUNT(*)::bigint AS affected_rows
FROM bookings b
LEFT JOIN booking_price_snapshots s ON s.booking_id = b.id
WHERE s.id IS NULL
UNION ALL
SELECT
  'booking_snapshot_currency_or_total_mismatch',
  COUNT(*)::bigint
FROM bookings b
JOIN booking_price_snapshots s ON s.booking_id = b.id
WHERE s.currency IS DISTINCT FROM b.currency
   OR s.grand_total IS DISTINCT FROM b.grand_total;

SELECT
  b.id AS booking_id,
  b.booking_reference,
  b.currency AS booking_currency,
  b.grand_total AS booking_total,
  s.currency AS snapshot_currency,
  s.subtotal,
  s.discount_total,
  s.fee_total,
  s.tax_total,
  s.grand_total AS snapshot_total,
  s.created_at AS snapshot_created_at
FROM bookings b
JOIN booking_price_snapshots s ON s.booking_id = b.id
WHERE s.currency IS DISTINCT FROM b.currency
   OR s.grand_total IS DISTINCT FROM b.grand_total
ORDER BY b.created_at, b.booking_reference;

-- 8. Payment obligation: preserve exact 50% DP / 100% FULL contract.
SELECT
  po.id AS payment_obligation_id,
  po.booking_id,
  po.obligation_code,
  po.payment_plan,
  po.amount_due,
  po.deposit_amount,
  po.currency,
  po.status
FROM payment_obligations po
WHERE NOT (
  (po.payment_plan = 'FULL' AND po.deposit_amount IS NULL)
  OR
  (po.payment_plan = 'DEPOSIT_AND_BALANCE'
   AND po.deposit_amount IS NOT NULL
   AND po.deposit_amount = ROUND(po.amount_due * 0.50, 2))
)
ORDER BY po.created_at, po.id;

-- 9. Payment transaction: report legacy manual-submission links and provider references.
SELECT
  pt.id AS payment_transaction_id,
  pt.transaction_reference,
  pt.payment_obligation_id,
  pt.payment_submission_id,
  pt.payment_stage,
  pt.amount,
  pt.currency,
  pt.provider_reference,
  pt.received_at
FROM payment_transactions pt
WHERE pt.payment_submission_id IS NOT NULL
   OR pt.provider_reference IS NULL
ORDER BY pt.received_at, pt.transaction_reference;

-- 10. Booking Add-on snapshot integrity (selected quantity and stored line arithmetic).
SELECT
  ba.id AS booking_add_on_id,
  ba.booking_id,
  ba.add_on_id,
  ba.quantity,
  ba.unit_amount,
  ba.line_total,
  ba.currency
FROM booking_add_ons ba
WHERE ba.quantity <= 0
   OR ba.unit_amount < 0
   OR ba.line_total < 0
   OR ba.line_total IS DISTINCT FROM (ba.unit_amount * ba.quantity)
ORDER BY ba.booking_id, ba.add_on_id, ba.id;

COMMIT;
