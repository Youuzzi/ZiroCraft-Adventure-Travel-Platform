import { Injectable, InternalServerErrorException } from '@nestjs/common';
import type { PrismaService } from '@zirocraft/database';

type PaymentAllocationTransaction = Pick<PrismaService, '$queryRawUnsafe'>;
type ParticipantRow = { id: string; status: string };
type PriceLineRow = { participant_id: string | null; allocation_scope: string; line_total: string };
type SnapshotRow = {
  subtotal: string;
  discount_total: string;
  fee_total: string;
  tax_total: string;
  grand_total: string;
  amount_due: string;
};
type PaidShareRow = { participant_id: string; paid_amount: string };

export type PaymentStage = 'FULL' | 'DEPOSIT' | 'BALANCE';
export type ParticipantMinorShare = { participantId: string; amountMinor: bigint };

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const MAX_MINOR_UNITS = 999_999_999_999n;

export function moneyToMinorUnits(value: string): bigint {
  const match = /^([0-9]+)(?:\.00)?$/.exec(value);
  if (!match) throw new Error('PAYMENT_ALLOCATION_MONEY_INVALID');
  const amount = BigInt(match[1]!);
  if (amount > MAX_MINOR_UNITS) throw new Error('PAYMENT_ALLOCATION_MONEY_INVALID');
  return amount;
}

export function minorUnitsToMoney(value: bigint): string {
  if (value < 0n || value > MAX_MINOR_UNITS) throw new Error('PAYMENT_ALLOCATION_MONEY_INVALID');
  return value.toString();
}

/** Deterministic largest-remainder split; ties are resolved by stable participant ID. */
export function splitByLargestRemainder(
  totalMinor: bigint,
  weights: readonly ParticipantMinorShare[],
): ParticipantMinorShare[] {
  if (totalMinor < 0n || totalMinor > MAX_MINOR_UNITS || weights.length === 0) {
    throw new Error('PAYMENT_ALLOCATION_SPLIT_INVALID');
  }
  const ordered = [...weights].sort((a, b) => a.participantId.localeCompare(b.participantId));
  if (ordered.some((item) => !UUID.test(item.participantId) || item.amountMinor < 0n)) {
    throw new Error('PAYMENT_ALLOCATION_WEIGHT_INVALID');
  }
  let weightTotal = ordered.reduce((sum, item) => sum + item.amountMinor, 0n);
  const effective =
    weightTotal === 0n ? ordered.map((item) => ({ ...item, amountMinor: 1n })) : ordered;
  if (weightTotal === 0n) weightTotal = BigInt(effective.length);

  const portions = effective.map((item) => {
    const numerator = totalMinor * item.amountMinor;
    return {
      participantId: item.participantId,
      amountMinor: numerator / weightTotal,
      remainder: numerator % weightTotal,
    };
  });
  const allocated = portions.reduce((sum, item) => sum + item.amountMinor, 0n);
  let remaining = totalMinor - allocated;
  const remainderOrder = [...portions].sort((a, b) => {
    if (a.remainder === b.remainder) return a.participantId.localeCompare(b.participantId);
    return a.remainder > b.remainder ? -1 : 1;
  });
  for (const item of remainderOrder) {
    if (remaining === 0n) break;
    const target = portions.find((portion) => portion.participantId === item.participantId)!;
    target.amountMinor += 1n;
    remaining -= 1n;
  }
  if (remaining !== 0n) throw new Error('PAYMENT_ALLOCATION_SPLIT_INCOMPLETE');
  return portions
    .map(({ participantId, amountMinor }) => ({ participantId, amountMinor }))
    .sort((a, b) => a.participantId.localeCompare(b.participantId));
}

@Injectable()
export class PaymentAllocationService {
  async getGrossParticipantShares(
    tx: PaymentAllocationTransaction,
    bookingId: string,
  ): Promise<ParticipantMinorShare[]> {
    const participants = await this.participants(tx, bookingId);
    return this.grossParticipantShares(tx, bookingId, participants);
  }

  async getRemainingActiveParticipantShares(
    tx: PaymentAllocationTransaction,
    bookingId: string,
  ): Promise<ParticipantMinorShare[]> {
    return this.remainingActiveShares(tx, bookingId);
  }

  async calculateBalanceAmount(
    tx: PaymentAllocationTransaction,
    bookingId: string,
  ): Promise<string> {
    const shares = await this.remainingActiveShares(tx, bookingId);
    const total = shares.reduce((sum, share) => sum + share.amountMinor, 0n);
    return minorUnitsToMoney(total);
  }

  async allocate(
    tx: PaymentAllocationTransaction,
    input: {
      paymentTransactionId: string;
      bookingId: string;
      paymentStage: PaymentStage;
      participantId?: string;
      amount: string;
      currency: string;
    },
  ): Promise<void> {
    if (
      !UUID.test(input.paymentTransactionId) ||
      !UUID.test(input.bookingId) ||
      !/^[A-Z]{3}$/.test(input.currency) ||
      (input.participantId !== undefined &&
        (!UUID.test(input.participantId) || input.paymentStage !== 'BALANCE'))
    ) {
      throw new Error('PAYMENT_ALLOCATION_INPUT_INVALID');
    }
    const targetAmount = moneyToMinorUnits(input.amount);
    const participants = await this.participants(tx, input.bookingId);
    const gross = await this.grossParticipantShares(tx, input.bookingId, participants);
    let allocations: ParticipantMinorShare[];

    if (input.paymentStage === 'BALANCE' && input.participantId) {
      allocations = await this.remainingActiveShares(tx, input.bookingId, participants, gross);
      const participantShare = allocations.find(
        (item) => item.participantId === input.participantId,
      );
      if (!participantShare || participantShare.amountMinor !== targetAmount) {
        throw new Error('PAYMENT_BALANCE_PARTICIPANT_ALLOCATION_MISMATCH');
      }
      allocations = [participantShare];
    } else if (input.paymentStage === 'BALANCE') {
      allocations = await this.remainingActiveShares(tx, input.bookingId, participants, gross);
      const expected = allocations.reduce((sum, item) => sum + item.amountMinor, 0n);
      if (expected !== targetAmount) throw new Error('PAYMENT_BALANCE_ALLOCATION_MISMATCH');
    } else {
      allocations = splitByLargestRemainder(targetAmount, gross);
    }

    const positive = allocations.filter((item) => item.amountMinor > 0n);
    if (
      positive.reduce((sum, item) => sum + item.amountMinor, 0n) !== targetAmount ||
      positive.length === 0
    ) {
      throw new Error('PAYMENT_ALLOCATION_TOTAL_MISMATCH');
    }

    for (const item of positive) {
      const rows = await tx.$queryRawUnsafe<Array<{ id: string }>>(
        'INSERT INTO payment_transaction_participant_allocations (' +
          'payment_transaction_id, booking_id, booking_participant_id, payment_stage, ' +
          'allocated_amount, currency, allocation_algorithm, allocation_version' +
          ') VALUES ($1::uuid, $2::uuid, $3::uuid, $4, $5::numeric, $6, $7, $8) RETURNING id::text AS id',
        input.paymentTransactionId,
        input.bookingId,
        item.participantId,
        input.paymentStage,
        minorUnitsToMoney(item.amountMinor),
        input.currency,
        'LARGEST_REMAINDER',
        1,
      );
      if (!rows[0])
        throw new InternalServerErrorException({ code: 'PAYMENT_ALLOCATION_CREATE_FAILED' });
    }
  }

  private async participants(
    tx: PaymentAllocationTransaction,
    bookingId: string,
  ): Promise<ParticipantRow[]> {
    const rows = await tx.$queryRawUnsafe<ParticipantRow[]>(
      'SELECT id::text AS id, status FROM booking_participants WHERE booking_id = $1::uuid ORDER BY id',
      bookingId,
    );
    if (
      rows.length === 0 ||
      rows.some(
        (row) => !UUID.test(row.id) || !['ACTIVE', 'CANCELLED', 'FORFEITED'].includes(row.status),
      )
    ) {
      throw new Error('PAYMENT_ALLOCATION_PARTICIPANTS_INVALID');
    }
    return rows;
  }

  private async grossParticipantShares(
    tx: PaymentAllocationTransaction,
    bookingId: string,
    participants: ParticipantRow[],
  ): Promise<ParticipantMinorShare[]> {
    const [snapshots, lines] = await Promise.all([
      tx.$queryRawUnsafe<SnapshotRow[]>(
        'SELECT snapshot.subtotal::text AS subtotal, snapshot.discount_total::text AS discount_total, ' +
          'snapshot.fee_total::text AS fee_total, snapshot.tax_total::text AS tax_total, ' +
          'snapshot.grand_total::text AS grand_total, obligation.amount_due::text AS amount_due ' +
          'FROM booking_price_snapshots snapshot JOIN payment_obligations obligation ON obligation.booking_id = snapshot.booking_id ' +
          'WHERE snapshot.booking_id = $1::uuid',
        bookingId,
      ),
      tx.$queryRawUnsafe<PriceLineRow[]>(
        'SELECT participant_id::text AS participant_id, allocation_scope, line_total::text AS line_total ' +
          'FROM booking_price_snapshot_lines WHERE booking_id = $1::uuid ORDER BY id',
        bookingId,
      ),
    ]);
    if (!snapshots[0] || lines.length === 0) throw new Error('PAYMENT_ALLOCATION_SNAPSHOT_MISSING');
    const weights = new Map(participants.map((participant) => [participant.id, 0n]));
    let lineSubtotal = 0n;
    for (const line of lines) {
      const lineTotal = moneyToMinorUnits(line.line_total);
      lineSubtotal += lineTotal;
      if (line.allocation_scope === 'PARTICIPANT') {
        if (!line.participant_id || !weights.has(line.participant_id)) {
          throw new Error('PAYMENT_ALLOCATION_SNAPSHOT_PARTICIPANT_INVALID');
        }
        weights.set(
          line.participant_id,
          weights.get(line.participant_id)! + lineTotal,
        );
      } else if (line.allocation_scope !== 'BOOKING_SHARED' || line.participant_id !== null) {
        throw new Error('PAYMENT_ALLOCATION_SNAPSHOT_SCOPE_INVALID');
      }
    }
    const snapshot = snapshots[0];
    const subtotal = moneyToMinorUnits(snapshot.subtotal);
    const discount = moneyToMinorUnits(snapshot.discount_total);
    const fee = moneyToMinorUnits(snapshot.fee_total);
    const tax = moneyToMinorUnits(snapshot.tax_total);
    const grandTotal = moneyToMinorUnits(snapshot.grand_total);
    if (
      lineSubtotal !== subtotal ||
      discount > subtotal ||
      subtotal - discount + fee + tax !== grandTotal
    ) {
      throw new Error('PAYMENT_ALLOCATION_PRICE_SNAPSHOT_TOTAL_MISMATCH');
    }
    if (grandTotal !== moneyToMinorUnits(snapshot.amount_due)) {
      throw new Error('PAYMENT_ALLOCATION_OBLIGATION_SNAPSHOT_MISMATCH');
    }
    const gross = splitByLargestRemainder(
      grandTotal,
      [...weights].map(([participantId, amountMinor]) => ({ participantId, amountMinor })),
    );
    if (gross.reduce((sum, item) => sum + item.amountMinor, 0n) !== grandTotal) {
      throw new Error('PAYMENT_ALLOCATION_GROSS_TOTAL_MISMATCH');
    }
    return gross;
  }

  private async remainingActiveShares(
    tx: PaymentAllocationTransaction,
    bookingId: string,
    knownParticipants?: ParticipantRow[],
    knownGross?: ParticipantMinorShare[],
  ): Promise<ParticipantMinorShare[]> {
    const participants = knownParticipants ?? (await this.participants(tx, bookingId));
    const gross = knownGross ?? (await this.grossParticipantShares(tx, bookingId, participants));
    const paidRows = await tx.$queryRawUnsafe<PaidShareRow[]>(
      'SELECT allocation.booking_participant_id::text AS participant_id, ' +
        'SUM(allocation.allocated_amount + COALESCE(adjustment.amount_delta, 0))::numeric(14,2)::text AS paid_amount ' +
        'FROM payment_transaction_participant_allocations allocation ' +
        'LEFT JOIN (SELECT allocation_id, SUM(amount_delta) AS amount_delta ' +
        'FROM payment_allocation_adjustments GROUP BY allocation_id) adjustment ON adjustment.allocation_id = allocation.id ' +
        'WHERE allocation.booking_id = $1::uuid GROUP BY allocation.booking_participant_id',
      bookingId,
    );
    const paid = new Map(
      paidRows.map((row) => [row.participant_id, moneyToMinorUnits(row.paid_amount)]),
    );
    const status = new Map(participants.map((item) => [item.id, item.status]));
    return gross
      .filter((item) => status.get(item.participantId) === 'ACTIVE')
      .map((item) => {
        const remaining = item.amountMinor - (paid.get(item.participantId) ?? 0n);
        if (remaining < 0n) throw new Error('PAYMENT_ALLOCATION_NEGATIVE_REMAINING');
        return { participantId: item.participantId, amountMinor: remaining };
      });
  }
}
