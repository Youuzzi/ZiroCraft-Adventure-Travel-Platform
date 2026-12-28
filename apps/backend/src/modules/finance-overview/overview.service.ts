import { BadRequestException, Injectable, InternalServerErrorException } from '@nestjs/common';
import { PrismaService } from '@zirocraft/database';
import {
  moneyToMinorUnits,
  splitByLargestRemainder,
  type ParticipantMinorShare,
} from '../payment/payment-allocation.service.js';

type DateRange = { from: Date | null; to: Date | null };
type MoneyRow = {
  currency: string;
  amount: string;
  record_count?: bigint | number;
  status?: string;
  source_type?: string;
};
type OutstandingObligationRow = {
  booking_id: string;
  currency: string;
  snapshot_currency: string;
  amount_due: string;
  grand_total: string;
  status: string;
};
type ParticipantRow = {
  booking_id: string;
  participant_id: string;
  status: string;
  in_date_range: boolean;
};
type PriceLineRow = {
  booking_id: string;
  participant_id: string | null;
  allocation_scope: string | null;
  line_total: string;
};
type PaidShareRow = { booking_id: string; participant_id: string; paid_amount: string };

const MAX_RANGE_MS = 366 * 24 * 60 * 60 * 1000;
const ACTIVE_PARTICIPANT_STATUSES = new Set(['ACTIVE']);

function parseDate(value: string | undefined, field: string): Date | null {
  if (value === undefined) return null;
  if (typeof value !== 'string')
    throw new BadRequestException({ code: 'INVALID_FINANCE_DATE_FILTER' });
  if (value.trim() === '') return null;
  const parsed = new Date(value);
  if (!Number.isFinite(parsed.getTime())) {
    throw new BadRequestException({
      code: field === 'from' ? 'INVALID_FINANCE_FROM_DATE' : 'INVALID_FINANCE_TO_DATE',
    });
  }
  return parsed;
}

function parseDateRange(filters: { from?: string; to?: string }): DateRange {
  const requestedTo = parseDate(filters.to, 'to');
  const to = requestedTo ?? new Date();
  const requestedFrom = parseDate(filters.from, 'from');
  const from = requestedFrom ?? new Date(to.getTime() - 30 * 24 * 60 * 60 * 1000);
  if (from && to && from.getTime() > to.getTime()) {
    throw new BadRequestException({ code: 'INVALID_FINANCE_DATE_RANGE' });
  }
  if (from && to && to.getTime() - from.getTime() > MAX_RANGE_MS) {
    throw new BadRequestException({ code: 'FINANCE_DATE_RANGE_TOO_LARGE' });
  }
  return { from, to };
}

function addMoney(target: Map<string, bigint>, currency: string, amount: bigint): void {
  target.set(currency, (target.get(currency) ?? 0n) + amount);
}

function formatAggregateMoney(value: bigint): string {
  const sign = value < 0n ? '-' : '';
  const absolute = value < 0n ? -value : value;
  return `${sign}${absolute}`;
}

function moneyRows(target: Map<string, bigint>): Array<{ currency: string; amount: string }> {
  return [...target.entries()]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([currency, amount]) => ({ currency, amount: formatAggregateMoney(amount) }));
}

function assertCurrency(value: string): void {
  if (value !== 'IDR')
    throw new InternalServerErrorException({ code: 'FINANCE_SOURCE_CURRENCY_INVALID' });
}

export function calculateOutstanding(
  obligations: OutstandingObligationRow[],
  participants: ParticipantRow[],
  lines: PriceLineRow[],
  paidRows: PaidShareRow[],
): Array<{ currency: string; amount: string; bookingCount: number }> {
  const participantsByBooking = new Map<string, ParticipantRow[]>();
  for (const participant of participants) {
    const rows = participantsByBooking.get(participant.booking_id) ?? [];
    rows.push(participant);
    participantsByBooking.set(participant.booking_id, rows);
  }
  const linesByBooking = new Map<string, PriceLineRow[]>();
  for (const line of lines) {
    const rows = linesByBooking.get(line.booking_id) ?? [];
    rows.push(line);
    linesByBooking.set(line.booking_id, rows);
  }
  const paidByBooking = new Map<string, Map<string, bigint>>();
  for (const row of paidRows) {
    const shares = paidByBooking.get(row.booking_id) ?? new Map<string, bigint>();
    shares.set(row.participant_id, moneyToMinorUnits(row.paid_amount));
    paidByBooking.set(row.booking_id, shares);
  }

  const totals = new Map<string, bigint>();
  const bookingsByCurrency = new Map<string, number>();
  for (const obligation of obligations) {
    assertCurrency(obligation.currency);
    if (obligation.snapshot_currency !== obligation.currency) {
      throw new InternalServerErrorException({
        code: 'FINANCE_OUTSTANDING_SNAPSHOT_CURRENCY_MISMATCH',
      });
    }
    const bookingParticipants = participantsByBooking.get(obligation.booking_id) ?? [];
    const bookingLines = linesByBooking.get(obligation.booking_id) ?? [];
    if (bookingParticipants.length === 0 || bookingLines.length === 0) {
      throw new InternalServerErrorException({ code: 'FINANCE_OUTSTANDING_SNAPSHOT_INCOMPLETE' });
    }
    if (
      bookingParticipants.some((row) => !['ACTIVE', 'CANCELLED', 'FORFEITED'].includes(row.status))
    ) {
      throw new InternalServerErrorException({
        code: 'FINANCE_OUTSTANDING_PARTICIPANT_STATUS_INVALID',
      });
    }
    const participantIds = new Set(bookingParticipants.map((row) => row.participant_id));
    const weights = new Map<string, bigint>(
      bookingParticipants.map((row) => [row.participant_id, 0n]),
    );
    for (const line of bookingLines) {
      const amount = moneyToMinorUnits(line.line_total);
      if (line.allocation_scope === 'PARTICIPANT') {
        if (!line.participant_id || !participantIds.has(line.participant_id)) {
          throw new InternalServerErrorException({
            code: 'FINANCE_OUTSTANDING_SNAPSHOT_PARTICIPANT_INVALID',
          });
        }
        weights.set(line.participant_id, (weights.get(line.participant_id) ?? 0n) + amount);
      } else if (line.allocation_scope !== 'BOOKING_SHARED' || line.participant_id !== null) {
        throw new InternalServerErrorException({
          code: 'FINANCE_OUTSTANDING_SNAPSHOT_SCOPE_INVALID',
        });
      }
    }
    const grandTotal = moneyToMinorUnits(obligation.grand_total);
    if (grandTotal !== moneyToMinorUnits(obligation.amount_due)) {
      throw new InternalServerErrorException({
        code: 'FINANCE_OUTSTANDING_SNAPSHOT_TOTAL_MISMATCH',
      });
    }
    const grossShares: ParticipantMinorShare[] = splitByLargestRemainder(
      grandTotal,
      [...weights.entries()].map(([participantId, amountMinor]) => ({
        participantId,
        amountMinor,
      })),
    );
    const eligibleParticipantIds = new Set(
      bookingParticipants
        .filter((row) => ACTIVE_PARTICIPANT_STATUSES.has(row.status) && row.in_date_range)
        .map((row) => row.participant_id),
    );
    const paid = paidByBooking.get(obligation.booking_id) ?? new Map<string, bigint>();
    let outstanding = 0n;
    for (const share of grossShares) {
      if (!eligibleParticipantIds.has(share.participantId)) continue;
      const remaining = share.amountMinor - (paid.get(share.participantId) ?? 0n);
      if (remaining < 0n) {
        throw new InternalServerErrorException({ code: 'FINANCE_OUTSTANDING_NEGATIVE_REMAINING' });
      }
      outstanding += remaining;
    }
    if (outstanding > 0n) {
      addMoney(totals, obligation.currency, outstanding);
      bookingsByCurrency.set(
        obligation.currency,
        (bookingsByCurrency.get(obligation.currency) ?? 0) + 1,
      );
    }
  }
  return moneyRows(totals).map((row) => ({
    ...row,
    bookingCount: bookingsByCurrency.get(row.currency) ?? 0,
  }));
}

@Injectable()
export class FinanceOverviewService {
  constructor(private readonly prisma: PrismaService) {}

  async getOverview(filters: { from?: string; to?: string }) {
    return this.getOverviewFromDatabase(this.prisma, filters);
  }

  async getOverviewFromDatabase(
    database: Pick<PrismaService, '$transaction'>,
    filters: { from?: string; to?: string },
  ) {
    const range = parseDateRange(filters);
    return database.$transaction(
      async (tx) => {
        await tx.$executeRawUnsafe('SET TRANSACTION ISOLATION LEVEL REPEATABLE READ READ ONLY');
        const asOfRows = await tx.$queryRawUnsafe<Array<{ data_as_of: Date }>>(
          'SELECT transaction_timestamp() AS data_as_of',
        );
        const dataAsOf = asOfRows[0]?.data_as_of;
        if (!dataAsOf)
          throw new InternalServerErrorException({ code: 'FINANCE_SNAPSHOT_TIME_UNAVAILABLE' });

        const [
          bookingValue,
          recognizedInflow,
          refundOutflow,
          exceptionalRefundOutflow,
          exceptionReturnOutflow,
          expenseOutflow,
          adjustments,
          exceptionQueue,
          reconciliation,
          outstanding,
        ] = await Promise.all([
          tx.$queryRawUnsafe<Array<MoneyRow & { booking_status: string; record_count: bigint }>>(
            'SELECT snapshot.currency, booking.status AS booking_status, ' +
              'SUM(snapshot.grand_total)::text AS amount, COUNT(*)::bigint AS record_count ' +
              'FROM bookings booking INNER JOIN booking_price_snapshots snapshot ON snapshot.booking_id = booking.id ' +
              'WHERE ($1::timestamptz IS NULL OR booking.created_at >= $1::timestamptz) ' +
              'AND ($2::timestamptz IS NULL OR booking.created_at <= $2::timestamptz) ' +
              'GROUP BY snapshot.currency, booking.status ORDER BY snapshot.currency, booking.status',
            range.from,
            range.to,
          ),
          tx.$queryRawUnsafe<Array<MoneyRow & { record_count: bigint }>>(
            'SELECT currency, SUM(amount)::text AS amount, COUNT(*)::bigint AS record_count ' +
              'FROM payment_transactions WHERE ($1::timestamptz IS NULL OR received_at >= $1::timestamptz) ' +
              'AND ($2::timestamptz IS NULL OR received_at <= $2::timestamptz) ' +
              'GROUP BY currency ORDER BY currency',
            range.from,
            range.to,
          ),
          tx.$queryRawUnsafe<Array<MoneyRow & { record_count: bigint }>>(
            'SELECT payout.currency, SUM(payout.amount)::text AS amount, COUNT(*)::bigint AS record_count ' +
              'FROM refund_payouts payout INNER JOIN refunds refund ON refund.id = payout.refund_id ' +
              'WHERE ($1::timestamptz IS NULL OR payout.paid_at >= $1::timestamptz) ' +
              'AND ($2::timestamptz IS NULL OR payout.paid_at <= $2::timestamptz) ' +
              'GROUP BY payout.currency ORDER BY payout.currency',
            range.from,
            range.to,
          ),
          tx.$queryRawUnsafe<Array<MoneyRow & { record_count: bigint }>>(
            'SELECT currency, SUM(amount)::text AS amount, COUNT(*)::bigint AS record_count ' +
              "FROM refund_payout_exceptions WHERE status = 'VERIFIED' " +
              'AND ($1::timestamptz IS NULL OR transferred_at >= $1::timestamptz) ' +
              'AND ($2::timestamptz IS NULL OR transferred_at <= $2::timestamptz) ' +
              'GROUP BY currency ORDER BY currency',
            range.from,
            range.to,
          ),
          tx.$queryRawUnsafe<Array<MoneyRow & { record_count: bigint }>>(
            'SELECT exception.currency, SUM(resolution.resolved_amount)::text AS amount, COUNT(*)::bigint AS record_count ' +
              'FROM payment_exception_resolutions resolution ' +
              'INNER JOIN payment_exceptions exception ON exception.id = resolution.payment_exception_id ' +
              "INNER JOIN payment_exception_return_payout_attempts attempt ON attempt.id = resolution.payout_attempt_id AND attempt.status = 'SUCCEEDED' " +
              "WHERE resolution.resolution_code = 'RETURN_FUNDS' AND resolution.proof_media_asset_id IS NOT NULL " +
              "AND NULLIF(BTRIM(resolution.payout_reference), '') IS NOT NULL " +
              'AND ($1::timestamptz IS NULL OR resolution.resolved_at >= $1::timestamptz) ' +
              'AND ($2::timestamptz IS NULL OR resolution.resolved_at <= $2::timestamptz) ' +
              'GROUP BY exception.currency ORDER BY exception.currency',
            range.from,
            range.to,
          ),
          tx.$queryRawUnsafe<Array<MoneyRow & { record_count: bigint }>>(
            'SELECT currency, SUM(amount)::text AS amount, COUNT(*)::bigint AS record_count ' +
              "FROM expenses WHERE status = 'RECORDED' " +
              'AND ($1::timestamptz IS NULL OR occurred_at >= $1::timestamptz) ' +
              'AND ($2::timestamptz IS NULL OR occurred_at <= $2::timestamptz) ' +
              'GROUP BY currency ORDER BY currency',
            range.from,
            range.to,
          ),
          tx.$queryRawUnsafe<Array<MoneyRow & { record_count: bigint }>>(
            'SELECT currency, SUM(amount)::text AS amount, COUNT(*)::bigint AS record_count ' +
              'FROM finance_adjustments WHERE ($1::timestamptz IS NULL OR created_at >= $1::timestamptz) ' +
              'AND ($2::timestamptz IS NULL OR created_at <= $2::timestamptz) ' +
              'GROUP BY currency ORDER BY currency',
            range.from,
            range.to,
          ),
          tx.$queryRawUnsafe<Array<MoneyRow & { exception_status: string; record_count: bigint }>>(
            'SELECT currency, status AS exception_status, SUM(received_amount)::text AS amount, ' +
              'COUNT(*)::bigint AS record_count FROM payment_exceptions ' +
              'WHERE ($1::timestamptz IS NULL OR received_at >= $1::timestamptz) ' +
              'AND ($2::timestamptz IS NULL OR received_at <= $2::timestamptz) ' +
              'GROUP BY currency, status ORDER BY currency, status',
            range.from,
            range.to,
          ),
          tx.$queryRawUnsafe<
            Array<
              MoneyRow & {
                reconciliation_status: string;
                source_type: string;
                record_count: bigint;
                source_amount: string;
                matched_amount: string;
              }
            >
          >(
            'WITH source_matches AS (' +
              ' SELECT rr.source_type, rr.currency, ' +
              ' COALESCE(pt.amount, payout.amount, payout_exception.amount, resolution.resolved_amount) AS source_amount, ' +
              ' SUM(CASE WHEN reversal.id IS NULL THEN rr.reconciled_amount ELSE 0 END) AS matched_amount ' +
              ' FROM reconciliation_records rr ' +
              ' LEFT JOIN reconciliation_reversals reversal ON reversal.reconciliation_record_id = rr.id ' +
              " LEFT JOIN payment_transactions pt ON rr.source_type = 'PAYMENT_TRANSACTION' AND pt.id = rr.payment_transaction_id " +
              " LEFT JOIN refund_payouts payout ON rr.source_type = 'REFUND_PAYOUT' AND payout.id = rr.refund_payout_id " +
              " LEFT JOIN refund_payout_exceptions payout_exception ON rr.source_type = 'REFUND_PAYOUT_EXCEPTION' " +
              "   AND payout_exception.id = rr.refund_payout_exception_id AND payout_exception.status = 'VERIFIED' " +
              " LEFT JOIN payment_exception_resolutions resolution ON rr.source_type = 'PAYMENT_EXCEPTION_RETURN' " +
              "   AND resolution.id = rr.payment_exception_resolution_id AND resolution.resolution_code = 'RETURN_FUNDS' " +
              "   AND resolution.proof_media_asset_id IS NOT NULL AND NULLIF(BTRIM(resolution.payout_reference), '') IS NOT NULL " +
              '   AND EXISTS (SELECT 1 FROM payment_exception_return_payout_attempts return_attempt ' +
              "     WHERE return_attempt.id = resolution.payout_attempt_id AND return_attempt.status = 'SUCCEEDED') " +
              ' WHERE ($1::timestamptz IS NULL OR rr.reconciled_at >= $1::timestamptz) ' +
              ' AND ($2::timestamptz IS NULL OR rr.reconciled_at <= $2::timestamptz) ' +
              ' GROUP BY rr.source_type, rr.currency, rr.payment_transaction_id, rr.refund_payout_id, ' +
              ' rr.refund_payout_exception_id, rr.payment_exception_resolution_id, pt.amount, payout.amount, ' +
              ' payout_exception.amount, resolution.resolved_amount' +
              '), classified AS (' +
              ' SELECT source_type, currency, source_amount, matched_amount, ' +
              " CASE WHEN source_amount IS NULL OR matched_amount < 0 OR matched_amount > source_amount THEN 'DISCREPANCY' " +
              " WHEN matched_amount = 0 THEN 'UNMATCHED' WHEN matched_amount = source_amount THEN 'MATCHED' ELSE 'PARTIAL' END AS reconciliation_status " +
              ' FROM source_matches' +
              ') SELECT currency, source_type, reconciliation_status, COUNT(*)::bigint AS record_count, ' +
              'SUM(COALESCE(source_amount, 0))::text AS source_amount, ' +
              'SUM(matched_amount)::text AS matched_amount, ' +
              'SUM(matched_amount)::text AS amount ' +
              'FROM classified GROUP BY currency, source_type, reconciliation_status ' +
              'ORDER BY currency, source_type, reconciliation_status',
            range.from,
            range.to,
          ),
          this.loadOutstanding(tx, range),
        ]);

        for (const row of [
          ...bookingValue,
          ...recognizedInflow,
          ...refundOutflow,
          ...exceptionalRefundOutflow,
          ...exceptionReturnOutflow,
          ...expenseOutflow,
          ...adjustments,
          ...exceptionQueue,
          ...reconciliation,
          ...outstanding,
        ])
          assertCurrency(row.currency);

        return {
          dataAsOf,
          dateFilters: {
            from: range.from?.toISOString() ?? null,
            to: range.to?.toISOString() ?? null,
          },
          metrics: {
            bookingValue: bookingValue.map((row) => ({
              currency: row.currency,
              bookingStatus: row.booking_status,
              amount: row.amount,
              bookingCount: Number(row.record_count),
            })),
            recognizedInflow: this.mapMoneyRows(recognizedInflow),
            outstandingObligation: outstanding,
            refundOutflow: this.mapMoneyRows(refundOutflow),
            exceptionalRefundCashOut: this.mapMoneyRows(exceptionalRefundOutflow),
            paymentExceptionReturnCashOut: this.mapMoneyRows(exceptionReturnOutflow),
            recordedExpenses: this.mapMoneyRows(expenseOutflow),
            financeAdjustments: this.mapMoneyRows(adjustments),
            paymentExceptionQueue: exceptionQueue.map((row) => ({
              currency: row.currency,
              status: row.exception_status,
              amount: row.amount,
              exceptionCount: Number(row.record_count),
            })),
            reconciliationStatus: reconciliation.map((row) => ({
              currency: row.currency,
              sourceType: row.source_type,
              status: row.reconciliation_status,
              sourceAmount: row.source_amount,
              matchedAmount: row.matched_amount,
              sourceCount: Number(row.record_count),
            })),
          },
          metricDateBases: {
            bookingValue: 'Booking.created_at',
            recognizedInflow: 'PaymentTransaction.received_at',
            outstandingObligation:
              'BookingParticipantDepartureAssignment.balance_due_at (fallback PaymentObligation.balance_due_at, deposit_due_at, then created_at)',
            refundOutflow: 'RefundPayout.paid_at',
            exceptionalRefundCashOut: 'RefundPayoutException.transferred_at (VERIFIED only)',
            paymentExceptionReturnCashOut:
              'PaymentExceptionResolution.resolved_at (final RETURN_FUNDS only)',
            recordedExpenses: 'Expense.occurred_at (RECORDED only)',
            financeAdjustments: 'FinanceAdjustment.created_at',
            paymentExceptionQueue: 'PaymentException.received_at',
            reconciliationStatus: 'ReconciliationRecord.reconciled_at',
          },
          currencyPolicy:
            'Seluruh transaksi dan laporan keuangan NUN ADVENTURE menggunakan IDR (Rupiah Indonesia).',
        };
      },
      { maxWait: 5000, timeout: 15000 },
    );
  }

  private mapMoneyRows(rows: MoneyRow[]) {
    return rows.map((row) => ({
      currency: row.currency,
      amount: row.amount,
      recordCount: Number(row.record_count ?? 0),
    }));
  }

  private async loadOutstanding(
    tx: { $queryRawUnsafe<T = unknown>(query: string, ...values: unknown[]): Promise<T> },
    range: DateRange,
  ) {
    const obligations = await tx.$queryRawUnsafe<OutstandingObligationRow[]>(
      'SELECT obligation.booking_id::text AS booking_id, obligation.currency, snapshot.currency AS snapshot_currency, ' +
        'obligation.amount_due::text AS amount_due, snapshot.grand_total::text AS grand_total, obligation.status ' +
        'FROM payment_obligations obligation ' +
        'INNER JOIN bookings booking ON booking.id = obligation.booking_id ' +
        'INNER JOIN booking_price_snapshots snapshot ON snapshot.booking_id = booking.id ' +
        "WHERE obligation.status IN ('UNPAID', 'PARTIALLY_PAID') " +
        "AND booking.status IN ('PENDING_PAYMENT', 'CONFIRMED') " +
        'AND EXISTS (SELECT 1 FROM booking_participants eligible_participant ' +
        'LEFT JOIN booking_participant_departure_assignments eligible_assignment ' +
        'ON eligible_assignment.booking_participant_id = eligible_participant.id ' +
        "AND eligible_assignment.booking_id = eligible_participant.booking_id AND eligible_assignment.status = 'ACTIVE' " +
        "WHERE eligible_participant.booking_id = booking.id AND eligible_participant.status = 'ACTIVE' " +
        'AND ($1::timestamptz IS NULL OR COALESCE(eligible_assignment.balance_due_at, obligation.balance_due_at, obligation.deposit_due_at, obligation.created_at) >= $1::timestamptz) ' +
        'AND ($2::timestamptz IS NULL OR COALESCE(eligible_assignment.balance_due_at, obligation.balance_due_at, obligation.deposit_due_at, obligation.created_at) <= $2::timestamptz)) ' +
        'ORDER BY obligation.booking_id',
      range.from,
      range.to,
    );
    if (obligations.length === 0) return [];
    const bookingIds = obligations.map((row) => row.booking_id);
    const [participants, lines, paidRows] = await Promise.all([
      tx.$queryRawUnsafe<ParticipantRow[]>(
        'SELECT participant.booking_id::text AS booking_id, participant.id::text AS participant_id, participant.status, ' +
          "CASE WHEN participant.status = 'ACTIVE' " +
          'AND ($2::timestamptz IS NULL OR COALESCE(assignment.balance_due_at, obligation.balance_due_at, obligation.deposit_due_at, obligation.created_at) >= $2::timestamptz) ' +
          'AND ($3::timestamptz IS NULL OR COALESCE(assignment.balance_due_at, obligation.balance_due_at, obligation.deposit_due_at, obligation.created_at) <= $3::timestamptz) ' +
          'THEN true ELSE false END AS in_date_range ' +
          'FROM booking_participants participant ' +
          'INNER JOIN payment_obligations obligation ON obligation.booking_id = participant.booking_id ' +
          'LEFT JOIN booking_participant_departure_assignments assignment ON assignment.booking_participant_id = participant.id ' +
          "AND assignment.booking_id = participant.booking_id AND assignment.status = 'ACTIVE' " +
          'WHERE participant.booking_id = ANY($1::uuid[]) ORDER BY participant.booking_id, participant.id',
        bookingIds,
        range.from,
        range.to,
      ),
      tx.$queryRawUnsafe<PriceLineRow[]>(
        'SELECT booking_id::text AS booking_id, participant_id::text AS participant_id, allocation_scope, line_total::text AS line_total ' +
          'FROM booking_price_snapshot_lines WHERE booking_id = ANY($1::uuid[]) ORDER BY booking_id, id',
        bookingIds,
      ),
      tx.$queryRawUnsafe<PaidShareRow[]>(
        'SELECT allocation.booking_id::text AS booking_id, allocation.booking_participant_id::text AS participant_id, ' +
          'SUM(allocation.allocated_amount + COALESCE(adjustment.amount_delta, 0))::numeric(14,2)::text AS paid_amount ' +
          'FROM payment_transaction_participant_allocations allocation ' +
          'LEFT JOIN (SELECT allocation_id, SUM(amount_delta) AS amount_delta FROM payment_allocation_adjustments ' +
          'WHERE booking_id = ANY($1::uuid[]) GROUP BY allocation_id) adjustment ON adjustment.allocation_id = allocation.id ' +
          'WHERE allocation.booking_id = ANY($1::uuid[]) ' +
          'GROUP BY allocation.booking_id, allocation.booking_participant_id',
        bookingIds,
      ),
    ]);
    return calculateOutstanding(obligations, participants, lines, paidRows);
  }
}
