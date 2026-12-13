-- M1D: at most one successful RefundPayout fact per Refund.
-- Failed/retry attempts remain independent rows in refund_payout_attempts.
-- Historical duplicate successful payouts stop for manual reconciliation.

DO $m1d_preflight$
DECLARE
  duplicate_refunds BIGINT;
BEGIN
  SELECT count(*) INTO duplicate_refunds
  FROM (
    SELECT refund_id
    FROM refund_payouts
    GROUP BY refund_id
    HAVING count(*) > 1
  ) duplicates;

  IF duplicate_refunds <> 0 THEN
    RAISE EXCEPTION 'M1D preflight: % Refunds have multiple successful RefundPayout rows; reconcile without auto-delete/merge', duplicate_refunds;
  END IF;
END;
$m1d_preflight$;

CREATE UNIQUE INDEX refund_payouts_one_success_per_refund_uq
  ON refund_payouts (refund_id);
