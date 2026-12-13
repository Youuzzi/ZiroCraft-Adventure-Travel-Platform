-- M3A read-only data preflight. No participant or payment attribution is inferred.
SELECT 'payment_transactions_without_participant_allocations' AS check_name,
       COUNT(*)::BIGINT AS affected_rows
FROM payment_transactions pt
LEFT JOIN payment_transaction_participant_allocations a
  ON a.payment_transaction_id = pt.id
WHERE a.id IS NULL;

SELECT 'legacy_refunds_without_participant_policy_snapshot' AS check_name,
       COUNT(*)::BIGINT AS affected_rows
FROM refunds
WHERE booking_participant_id IS NULL
   OR refund_policy_snapshot_id IS NULL;

SELECT 'active_participant_refunds_without_source_rows' AS check_name,
       COUNT(*)::BIGINT AS affected_rows
FROM refunds r
WHERE r.booking_participant_id IS NOT NULL
  AND r.status IN ('REQUESTED', 'APPROVED', 'PROCESSING', 'PAID')
  AND NOT EXISTS (
    SELECT 1 FROM refund_payment_transaction_sources s WHERE s.refund_id = r.id
  );

SELECT 'booking_participants_without_price_snapshot' AS check_name,
       COUNT(*)::BIGINT AS affected_rows
FROM booking_participants bp
JOIN bookings b ON b.id = bp.booking_id
LEFT JOIN booking_price_snapshots ps ON ps.booking_id = b.id
WHERE ps.id IS NULL;

SELECT 'legacy_price_snapshot_lines_without_allocation_scope' AS check_name,
       COUNT(*)::BIGINT AS affected_rows
FROM booking_price_snapshot_lines
WHERE allocation_scope IS NULL OR (allocation_scope = 'PARTICIPANT' AND participant_id IS NULL);
