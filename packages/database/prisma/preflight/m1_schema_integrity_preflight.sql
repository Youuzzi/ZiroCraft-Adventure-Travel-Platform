-- Read-only M1A-M1D deployment preflight. No rows are modified.
SELECT 'M1A temporary_restricted_uploads rows' AS check_name, count(*)::bigint AS affected_rows
FROM temporary_restricted_uploads
UNION ALL
SELECT 'M1A KTP_FRONT RestrictedEvidence rows', count(*)::bigint
FROM restricted_evidence_records WHERE evidence_type = 'KTP_FRONT'
UNION ALL
SELECT 'M1B non-50-percent PaymentObligation rows', count(*)::bigint
FROM payment_obligations
WHERE NOT (
  (payment_plan = 'FULL' AND deposit_amount IS NULL)
  OR (payment_plan = 'DEPOSIT_AND_BALANCE'
    AND deposit_amount IS NOT NULL
    AND deposit_amount = round(amount_due * 0.50, 2))
)
UNION ALL
SELECT 'M1B Booker rows with blank contact', count(*)::bigint
FROM bookers
WHERE email IS NULL OR length(trim(email)) = 0
   OR phone IS NULL OR length(trim(phone)) = 0
UNION ALL
SELECT 'M1C ACTIVE allocations mismatching Booking Departure', count(*)::bigint
FROM capacity_allocations ca
JOIN bookings b ON b.id = ca.booking_id
WHERE ca.status = 'ACTIVE'
  AND ca.departure_id IS DISTINCT FROM b.departure_id
UNION ALL
SELECT 'M1D Refunds with duplicate successful payout rows', count(*)::bigint
FROM (
  SELECT refund_id FROM refund_payouts GROUP BY refund_id HAVING count(*) > 1
) duplicates;
