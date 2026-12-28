import { moneyToMinorUnits, minorUnitsToMoney } from './calculation.js';

export type RefundSourceCandidate = {
  paymentTransactionId: string;
  receivedAt: Date;
  netAllocatedAmount: string;
  reservedAmount: string;
};

export type RefundSourceAllocation = {
  paymentTransactionId: string;
  sourceAmount: string;
};

/**
 * Allocate a pre-calculated Refund amount across participant payment sources.
 * FIFO is source attribution only; it never calculates or changes eligibility.
 */
export function allocateRefundSourcesFifo(
  requestedAmount: string,
  candidates: readonly RefundSourceCandidate[],
): RefundSourceAllocation[] {
  const requested = moneyToMinorUnits(requestedAmount);
  if (requested <= 0n) throw new Error('REFUND_SOURCE_AMOUNT_MUST_BE_POSITIVE');

  const seen = new Set<string>();
  const ordered = candidates
    .map((candidate) => {
      const id = candidate.paymentTransactionId.toLowerCase();
      if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/.test(id)) {
        throw new Error('REFUND_SOURCE_TRANSACTION_ID_INVALID');
      }
      if (seen.has(id)) throw new Error('REFUND_SOURCE_TRANSACTION_DUPLICATE');
      seen.add(id);
      const receivedAt = candidate.receivedAt.getTime();
      if (!Number.isFinite(receivedAt)) throw new Error('REFUND_SOURCE_RECEIVED_AT_INVALID');
      const netAllocated = moneyToMinorUnits(candidate.netAllocatedAmount);
      const reserved = moneyToMinorUnits(candidate.reservedAmount);
      if (reserved > netAllocated) throw new Error('REFUND_SOURCE_RESERVATION_EXCEEDS_ALLOCATION');
      return {
        paymentTransactionId: id,
        receivedAt,
        available: netAllocated - reserved,
      };
    })
    .filter((candidate) => candidate.available > 0n)
    .sort(
      (left, right) =>
        left.receivedAt - right.receivedAt ||
        (left.paymentTransactionId < right.paymentTransactionId
          ? -1
          : left.paymentTransactionId > right.paymentTransactionId
            ? 1
            : 0),
    );

  let remaining = requested;
  const allocations: RefundSourceAllocation[] = [];
  for (const source of ordered) {
    if (remaining === 0n) break;
    const amount = source.available < remaining ? source.available : remaining;
    if (amount > 0n) {
      allocations.push({
        paymentTransactionId: source.paymentTransactionId,
        sourceAmount: minorUnitsToMoney(amount),
      });
      remaining -= amount;
    }
  }
  if (remaining > 0n) throw new Error('REFUND_SOURCE_BALANCE_INSUFFICIENT');
  return allocations;
}
