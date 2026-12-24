-- Read-only data preflight for participant Departure assignment/cohort migration.
-- Run against a production-like database before writing or applying the additive migration.
-- This file intentionally performs SELECTs only: no inferred participant attribution and no data mutation.

-- 1. Review active allocations on a Departure different from the Booking's immutable
-- checkout Departure. This is inventory, NOT automatically an inconsistency: a valid
-- reschedule may place participants on another Departure. Participant-level assignment
-- data is not yet present to determine whether each row is expected.
SELECT 'active_capacity_allocation_on_departure_other_than_original_review' AS check_name,
       COUNT(*)::BIGINT AS affected_rows
FROM capacity_allocations ca
JOIN bookings b ON b.id = ca.booking_id
WHERE ca.status = 'ACTIVE'
  AND ca.departure_id IS DISTINCT FROM b.departure_id;

-- 2. Departure capacity counters versus active allocation units.
SELECT d.id, d.departure_reference, d.capacity_unit,
       d.capacity_allocated AS stored_capacity_allocated,
       COALESCE(SUM(ca.capacity_units) FILTER (WHERE ca.status = 'ACTIVE'), 0)::INTEGER AS active_allocation_units,
       d.capacity_allocated - COALESCE(SUM(ca.capacity_units) FILTER (WHERE ca.status = 'ACTIVE'), 0)::INTEGER AS difference
FROM departures d
LEFT JOIN capacity_allocations ca ON ca.departure_id = d.id
GROUP BY d.id, d.departure_reference, d.capacity_unit, d.capacity_allocated
HAVING d.capacity_allocated <> COALESCE(SUM(ca.capacity_units) FILTER (WHERE ca.status = 'ACTIVE'), 0)
ORDER BY d.departure_reference;

-- 3. Allocation inventory only. The current schema has no participant-to-allocation
-- membership relation, so participant lifecycle must not be attributed to an allocation.
SELECT ca.id AS capacity_allocation_id, ca.booking_id, b.booking_reference,
       ca.departure_id, d.departure_reference,
       ca.allocation_sequence, ca.capacity_units, ca.participant_count,
       ca.status AS allocation_status, ca.allocated_at, ca.released_at
FROM capacity_allocations ca
JOIN bookings b ON b.id = ca.booking_id
JOIN departures d ON d.id = ca.departure_id
ORDER BY ca.booking_id, ca.allocation_sequence;

-- 3b. Participant lifecycle distribution by Booking, independent of allocations.
SELECT b.id AS booking_id, b.booking_reference,
       COUNT(bp.id)::BIGINT AS participant_rows,
       COUNT(bp.id) FILTER (WHERE bp.status = 'ACTIVE')::BIGINT AS active_participants,
       COUNT(bp.id) FILTER (WHERE bp.status = 'CANCELLED')::BIGINT AS cancelled_participants,
       COUNT(bp.id) FILTER (WHERE bp.status = 'FORFEITED')::BIGINT AS forfeited_participants
FROM bookings b
LEFT JOIN booking_participants bp ON bp.booking_id = b.id
GROUP BY b.id, b.booking_reference
ORDER BY b.booking_reference;

-- 4. Review confirmed Bookings without an active allocation on their immutable original
-- checkout Departure. This may be valid after reschedule; do not classify as an error
-- until participant assignment and allocation membership have been reconciled.
SELECT 'confirmed_booking_without_active_allocation_on_original_review' AS check_name,
       COUNT(*)::BIGINT AS affected_rows
FROM bookings b
WHERE b.confirmed_at IS NOT NULL
  AND b.status = 'CONFIRMED'
  AND NOT EXISTS (
    SELECT 1 FROM capacity_allocations ca
    WHERE ca.booking_id = b.id
      AND ca.departure_id = b.departure_id
      AND ca.status = 'ACTIVE'
  );

-- 5. Booking participant_count versus actual participant rows.
SELECT b.id, b.booking_reference, b.status,
       b.participant_count AS snapshot_participant_count,
       COUNT(bp.id)::INTEGER AS actual_participant_count
FROM bookings b
LEFT JOIN booking_participants bp ON bp.booking_id = b.id
GROUP BY b.id, b.booking_reference, b.status, b.participant_count
HAVING b.participant_count <> COUNT(bp.id)
ORDER BY b.created_at, b.booking_reference;

-- 6. Confirmed DEPOSIT bookings with no current aggregate balance deadline.
SELECT 'confirmed_deposit_booking_missing_balance_due_at' AS check_name,
       COUNT(*)::BIGINT AS affected_rows
FROM bookings b
JOIN payment_obligations po ON po.booking_id = b.id
WHERE b.status = 'CONFIRMED'
  AND po.payment_plan = 'DEPOSIT_AND_BALANCE'
  AND po.balance_due_at IS NULL;

-- 7. Payment transactions without participant allocation rows (also covered by M3A preflight).
SELECT 'payment_transactions_without_participant_allocations' AS check_name,
       COUNT(*)::BIGINT AS affected_rows
FROM payment_transactions pt
WHERE NOT EXISTS (
  SELECT 1 FROM payment_transaction_participant_allocations pta
  WHERE pta.payment_transaction_id = pt.id
);

-- 8. PaymentAttempt status inventory by obligation and stage.
-- Open/unknown rows must be reconciled or explicitly preserved before changing scope uniqueness.
SELECT payment_obligation_id, payment_stage, status, COUNT(*)::BIGINT AS attempt_count,
       MIN(created_at) AS oldest_created_at, MAX(created_at) AS newest_created_at
FROM payment_attempts
GROUP BY payment_obligation_id, payment_stage, status
ORDER BY payment_obligation_id, payment_stage, status;

-- 9. Recognized PaymentTransaction inventory by obligation and stage.
-- Existing aggregate transactions remain aggregate; never fabricate participant scope.
SELECT payment_obligation_id, payment_stage, COUNT(*)::BIGINT AS transaction_count,
       SUM(amount)::NUMERIC(14,2) AS transaction_amount,
       MIN(received_at) AS first_received_at, MAX(received_at) AS last_received_at
FROM payment_transactions
GROUP BY payment_obligation_id, payment_stage
ORDER BY payment_obligation_id, payment_stage;

-- 10. Legacy refunds without participant attribution/snapshot.
-- These rows must remain unchanged; this is a visibility check, not a backfill instruction.
SELECT 'legacy_refunds_without_participant_policy_snapshot' AS check_name,
       COUNT(*)::BIGINT AS affected_rows
FROM refunds
WHERE booking_participant_id IS NULL
   OR refund_policy_snapshot_id IS NULL;

-- 11. Departure cancellation resolutions by state and target; no participant mapping is inferred.
SELECT status, customer_choice, COUNT(*)::BIGINT AS resolution_count,
       COUNT(target_departure_id)::BIGINT AS rows_with_target_departure
FROM departure_cancellation_resolutions
GROUP BY status, customer_choice
ORDER BY status, customer_choice;

-- 12. PaymentObligation and Booking state inventory to guide safe assignment backfill.
SELECT b.status AS booking_status, po.payment_plan, po.status AS obligation_status,
       COUNT(*)::BIGINT AS booking_count,
       COUNT(*) FILTER (WHERE po.balance_due_at IS NULL)::BIGINT AS missing_legacy_balance_deadline
FROM bookings b
LEFT JOIN payment_obligations po ON po.booking_id = b.id
GROUP BY b.status, po.payment_plan, po.status
ORDER BY b.status, po.payment_plan, po.status;

-- 13. PaymentException receipt scope inventory.
-- A linked PaymentAttempt is the only current way to derive a receipt's payment scope.
SELECT status, payment_obligation_id,
       COUNT(*)::BIGINT AS exception_count,
       COUNT(*) FILTER (WHERE payment_attempt_id IS NULL)::BIGINT AS unmatched_attempt_count,
       COUNT(*) FILTER (WHERE payment_attempt_id IS NOT NULL)::BIGINT AS attempt_bound_count
FROM payment_exceptions
GROUP BY status, payment_obligation_id
ORDER BY status, payment_obligation_id;

-- 14. Exception applications whose receipt and recognized transaction reference different attempts.
-- Report only; review business intent before deciding whether a scoped BALANCE migration needs a guard.
SELECT COUNT(*)::BIGINT AS applications_with_different_attempts
FROM payment_exception_applications pea
JOIN payment_exceptions pe ON pe.id = pea.payment_exception_id
JOIN payment_transactions pt ON pt.id = pea.payment_transaction_id
WHERE pe.payment_attempt_id IS NOT NULL
  AND pt.payment_attempt_id IS DISTINCT FROM pe.payment_attempt_id;

-- 15. Unresolved obligation-level exceptions without a PaymentAttempt binding.
-- These cannot be safely attributed to one participant and must remain fail-closed at obligation scope.
SELECT payment_obligation_id, COUNT(*)::BIGINT AS unresolved_unmatched_exception_count
FROM payment_exceptions
WHERE status IN ('OPEN', 'UNDER_REVIEW')
  AND payment_obligation_id IS NOT NULL
  AND payment_attempt_id IS NULL
GROUP BY payment_obligation_id
ORDER BY payment_obligation_id;
