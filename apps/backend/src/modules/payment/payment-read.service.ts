import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import type { PrismaService } from '@zirocraft/database';
import type { AuditRequestContext } from '../../common/request-context.js';
import { AuditService } from '../identity-access/audit/audit.service.js';
import {
  minorUnitsToMoney,
  moneyToMinorUnits,
  PaymentAllocationService,
} from './allocation.service.js';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const ACTIVE_REFUNDS = "('REQUESTED','APPROVED','PROCESSING','PAID')";
const PROVIDERS = ['MIDTRANS'] as const;

function dateBound(value: string | undefined, end: boolean): Date | null {
  if (!value) return null;
  if (/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    const midnight = new Date(value + 'T00:00:00.000Z');
    if (!Number.isFinite(midnight.getTime()) || midnight.toISOString().slice(0, 10) !== value) {
      throw new BadRequestException({ code: 'PAYMENT_DATE_INVALID' });
    }
    // Date-only filters are Jakarta calendar dates; SQL upper bounds are exclusive.
    if (end) midnight.setUTCDate(midnight.getUTCDate() + 1);
    midnight.setUTCHours(midnight.getUTCHours() - 7);
    return midnight;
  }
  if (
    !/^\\d{4}-\\d{2}-\\d{2}T\\d{2}:\\d{2}:\\d{2}(?:\\.\\d{1,3})?(?:Z|[+-]\\d{2}:\\d{2})$/i.test(
      value,
    )
  ) {
    throw new BadRequestException({ code: 'PAYMENT_DATE_TIMEZONE_REQUIRED' });
  }
  const parsed = new Date(value);
  if (!Number.isFinite(parsed.getTime())) {
    throw new BadRequestException({ code: 'PAYMENT_DATE_INVALID' });
  }
  return parsed;
}

@Injectable()
export class PaymentReadService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly allocation: PaymentAllocationService,
    private readonly audit: AuditService,
  ) {}

  async listTransactions(
    input: {
      bookingId?: string;
      obligationId?: string;
      stage?: string;
      provider?: string;
      from?: string;
      to?: string;
      page?: string;
      pageSize?: string;
    },
    actorUserId: string,
    context: AuditRequestContext,
  ) {
    const page = this.integer(input.page, 1, 1, 1_000_000);
    const pageSize = this.integer(input.pageSize, 20, 1, 100);
    for (const [value, code] of [
      [input.bookingId, 'BOOKING_ID_INVALID'],
      [input.obligationId, 'PAYMENT_OBLIGATION_ID_INVALID'],
    ] as const) {
      if (value && !UUID.test(value)) throw new BadRequestException({ code });
    }
    if (input.stage && !['FULL', 'DEPOSIT', 'BALANCE'].includes(input.stage))
      throw new BadRequestException({ code: 'PAYMENT_STAGE_INVALID' });
    const provider = input.provider?.trim().toUpperCase() || null;
    if (provider && !PROVIDERS.includes(provider as (typeof PROVIDERS)[number])) {
      throw new BadRequestException({ code: 'PAYMENT_PROVIDER_INVALID' });
    }
    const from = dateBound(input.from, false);
    const to = dateBound(input.to, true);
    if (from && to && from >= to) {
      throw new BadRequestException({ code: 'PAYMENT_DATE_RANGE_INVALID' });
    }
    const result = await this.prisma.$transaction(
      async (tx) => {
        await tx.$executeRawUnsafe('SET TRANSACTION READ ONLY');
        const rows = await tx.$queryRawUnsafe<Array<Record<string, unknown>>>(
          'SELECT transaction.id::text AS id, transaction.transaction_reference AS "transactionReference", ' +
            'transaction.booking_id::text AS "bookingId", booking.booking_reference AS "bookingReference", ' +
            'transaction.payment_obligation_id::text AS "obligationId", transaction.payment_stage AS stage, ' +
            'transaction.amount::text AS amount, transaction.currency, transaction.provider_reference AS "providerReference", ' +
            'transaction.received_at AS "receivedAt", snapshot.id::text AS "priceSnapshotId", attempt.provider, ' +
            'attempt.provider_order_reference AS "providerOrderReference", ' +
            'attempt.provider_status AS "providerStatus", ' +
            'attempt.provider_transaction_reference AS "providerTransactionReference", ' +
            'attempt.provider_transaction_at AS "providerTransactionAt", ' +
            'attempt.provider_expires_at AS "providerExpiresAt", ' +
            'attempt.provider_display_data->>\'paymentType\' AS "paymentType", ' +
            'attempt.provider_display_data->>\'transactionStatus\' AS "providerTransactionStatus", ' +
            'COALESCE(snapshot.snapshot_data->\'sourceSnapshot\'->\'travelProduct\'->\'content\'->>\'title\', product.slug) AS "tripTitle", ' +
            'snapshot.snapshot_data->\'sourceSnapshot\'->\'package\'->>\'name\' AS "packageName", departure.departure_reference AS "departureReference", ' +
            'snapshot.snapshot_data->\'sourceSnapshot\'->\'departure\'->>\'startsAt\' AS "departureStartsAt", snapshot.grand_total::text AS "bookingTotal", ' +
            '\'RECOGNIZED\'::text AS "recognitionStatus" ' +
            'FROM payment_transactions transaction JOIN bookings booking ON booking.id = transaction.booking_id ' +
            'JOIN travel_products product ON product.id = booking.travel_product_id ' +
            'LEFT JOIN booking_price_snapshots snapshot ON snapshot.booking_id = booking.id ' +
            'JOIN departures departure ON departure.id = booking.departure_id ' +
            'LEFT JOIN payment_attempts attempt ON attempt.id = transaction.payment_attempt_id ' +
            'WHERE ($1::uuid IS NULL OR transaction.booking_id = $1::uuid) ' +
            'AND ($2::uuid IS NULL OR transaction.payment_obligation_id = $2::uuid) ' +
            'AND ($3::text IS NULL OR transaction.payment_stage = $3) ' +
            'AND ($4::text IS NULL OR attempt.provider = $4) ' +
            'AND ($5::timestamptz IS NULL OR transaction.received_at >= $5::timestamptz) ' +
            'AND ($6::timestamptz IS NULL OR transaction.received_at < $6::timestamptz) ' +
            'ORDER BY transaction.received_at DESC, transaction.id DESC LIMIT $7 OFFSET $8',
          input.bookingId ?? null,
          input.obligationId ?? null,
          input.stage ?? null,
          provider,
          from,
          to,
          pageSize,
          (page - 1) * pageSize,
        );
        const count = await tx.$queryRawUnsafe<Array<{ total: bigint }>>(
          'SELECT COUNT(*)::bigint AS total FROM payment_transactions transaction LEFT JOIN payment_attempts attempt ON attempt.id = transaction.payment_attempt_id ' +
            'WHERE ($1::uuid IS NULL OR transaction.booking_id = $1::uuid) AND ($2::uuid IS NULL OR transaction.payment_obligation_id = $2::uuid) ' +
            'AND ($3::text IS NULL OR transaction.payment_stage = $3) AND ($4::text IS NULL OR attempt.provider = $4) ' +
            'AND ($5::timestamptz IS NULL OR transaction.received_at >= $5::timestamptz) AND ($6::timestamptz IS NULL OR transaction.received_at < $6::timestamptz)',
          input.bookingId ?? null,
          input.obligationId ?? null,
          input.stage ?? null,
          input.provider ?? null,
          from,
          to,
        );
        return {
          data: rows,
          meta: {
            page,
            pageSize,
            total: Number(count[0]?.total ?? 0n),
            hasNextPage: page * pageSize < Number(count[0]?.total ?? 0n),
          },
        };
      },
      { isolationLevel: 'RepeatableRead' },
    );
    if (result.data.some((row) => !row['priceSnapshotId'])) {
      throw new Error('PAYMENT_PRICE_SNAPSHOT_MISSING');
    }
    await this.recordRead(
      'PAYMENT_TRANSACTION_LIST_READ',
      'PAYMENT_TRANSACTION_LIST',
      '00000000-0000-4000-8000-000000000000',
      actorUserId,
      context,
    );
    return result;
  }

  async obligationDetailByBookingReference(
    bookingReference: string,
    actorUserId: string,
    context: AuditRequestContext,
  ) {
    const reference = this.bookingReference(bookingReference);
    const rows = await this.prisma.$transaction(
      async (tx) => {
        await tx.$executeRawUnsafe('SET TRANSACTION READ ONLY');
        return tx.$queryRawUnsafe<Array<{ id: string }>>(
          'SELECT obligation.id::text AS id FROM payment_obligations obligation ' +
            'JOIN bookings booking ON booking.id = obligation.booking_id ' +
            'WHERE booking.booking_reference = $1',
          reference,
        );
      },
      { isolationLevel: 'RepeatableRead' },
    );
    if (!rows[0]) throw new NotFoundException({ code: 'PAYMENT_OBLIGATION_NOT_FOUND' });
    return this.obligationDetail(rows[0].id, actorUserId, context);
  }

  async transactionDetail(id: string, actorUserId: string, context: AuditRequestContext) {
    this.assertUuid(id, 'PAYMENT_TRANSACTION_ID_INVALID');
    const result = await this.prisma.$transaction(
      async (tx) => {
        await tx.$executeRawUnsafe('SET TRANSACTION READ ONLY');
        const rows = await tx.$queryRawUnsafe<Array<Record<string, unknown>>>(
          'SELECT transaction.id::text AS id, transaction.transaction_reference AS "transactionReference", ' +
            'transaction.booking_id::text AS "bookingId", booking.booking_reference AS "bookingReference", ' +
            'transaction.payment_obligation_id::text AS "obligationId", transaction.payment_stage AS stage, ' +
            'transaction.amount::text AS amount, transaction.currency, transaction.provider_reference AS "providerReference", ' +
            'transaction.received_at AS "receivedAt", transaction.payment_attempt_id::text AS "paymentAttemptId", ' +
            'snapshot.id::text AS "priceSnapshotId", ' +
            'attempt.provider, attempt.provider_order_reference AS "providerOrderReference", ' +
            'attempt.provider_status AS "providerStatus", ' +
            'attempt.provider_transaction_reference AS "providerTransactionReference", ' +
            'attempt.provider_transaction_at AS "providerTransactionAt", ' +
            'attempt.provider_expires_at AS "providerExpiresAt", ' +
            'attempt.provider_display_data->>\'paymentType\' AS "paymentType", ' +
            'attempt.provider_display_data->>\'transactionStatus\' AS "providerTransactionStatus", ' +
            'COALESCE(snapshot.snapshot_data->\'sourceSnapshot\'->\'travelProduct\'->\'content\'->>\'title\', product.slug) AS "tripTitle", ' +
            'snapshot.snapshot_data->\'sourceSnapshot\'->\'package\'->>\'name\' AS "packageName", departure.departure_reference AS "departureReference", ' +
            'snapshot.snapshot_data->\'sourceSnapshot\'->\'departure\'->>\'startsAt\' AS "departureStartsAt", snapshot.grand_total::text AS "bookingTotal", ' +
            '\'RECOGNIZED\'::text AS "recognitionStatus" ' +
            'FROM payment_transactions transaction JOIN bookings booking ON booking.id = transaction.booking_id ' +
            'JOIN travel_products product ON product.id = booking.travel_product_id ' +
            'LEFT JOIN booking_price_snapshots snapshot ON snapshot.booking_id = booking.id ' +
            'JOIN departures departure ON departure.id = booking.departure_id ' +
            'LEFT JOIN payment_attempts attempt ON attempt.id = transaction.payment_attempt_id WHERE transaction.id = $1::uuid',
          id,
        );
        if (!rows[0]) throw new NotFoundException({ code: 'PAYMENT_TRANSACTION_NOT_FOUND' });
        if (!rows[0]['priceSnapshotId']) throw new Error('PAYMENT_PRICE_SNAPSHOT_MISSING');
        const allocations = await tx.$queryRawUnsafe<Array<Record<string, unknown>>>(
          'SELECT participant.participant_reference AS "participantReference", allocation.allocated_amount::text AS "allocatedAmount", ' +
            'COALESCE(SUM(adjustment.amount_delta),0)::numeric(14,2)::text AS "adjustmentDelta", ' +
            '(allocation.allocated_amount + COALESCE(SUM(adjustment.amount_delta),0))::numeric(14,2)::text AS "netAllocated", allocation.payment_stage AS stage ' +
            'FROM payment_transaction_participant_allocations allocation JOIN booking_participants participant ON participant.id = allocation.booking_participant_id ' +
            'LEFT JOIN payment_allocation_adjustments adjustment ON adjustment.allocation_id = allocation.id ' +
            'WHERE allocation.payment_transaction_id = $1::uuid GROUP BY allocation.id, participant.id ORDER BY participant.participant_reference',
          id,
        );
        const transactionAmount = moneyToMinorUnits(String(rows[0]['amount']));
        const allocatedTotal = allocations.reduce(
          (total, allocation) => total + moneyToMinorUnits(String(allocation['netAllocated'])),
          0n,
        );
        if (allocatedTotal !== transactionAmount) {
          throw new Error('PAYMENT_TRANSACTION_ALLOCATION_TOTAL_MISMATCH');
        }
        return { data: { ...rows[0], allocations } };
      },
      { isolationLevel: 'RepeatableRead' },
    );
    await this.recordRead(
      'PAYMENT_TRANSACTION_READ',
      'PAYMENT_TRANSACTION',
      id,
      actorUserId,
      context,
    );
    return result;
  }

  async obligationDetail(id: string, actorUserId: string, context: AuditRequestContext) {
    this.assertUuid(id, 'PAYMENT_OBLIGATION_ID_INVALID');
    const result = await this.prisma.$transaction(
      async (tx) => {
        await tx.$executeRawUnsafe('SET TRANSACTION READ ONLY');
        const rows = await tx.$queryRawUnsafe<Array<Record<string, unknown>>>(
          'SELECT obligation.id::text AS id, obligation.booking_id::text AS "bookingId", booking.booking_reference AS "bookingReference", ' +
            'obligation.obligation_code AS "obligationCode", obligation.currency, obligation.amount_due::text AS "amountDue", ' +
            'obligation.payment_plan AS "paymentPlan", obligation.deposit_amount::text AS "depositAmount", obligation.deposit_due_at AS "depositDueAt", ' +
            'obligation.balance_due_at AS "balanceDueAt", obligation.status, obligation.created_at AS "createdAt", ' +
            'snapshot.id::text AS "priceSnapshotId", ' +
            'COALESCE(SUM(transaction.amount), 0)::numeric(14,2)::text AS "recognizedPaid", COUNT(transaction.id)::int AS "recognizedTransactionCount", ' +
            'COALESCE(snapshot.snapshot_data->\'sourceSnapshot\'->\'travelProduct\'->\'content\'->>\'title\', product.slug) AS "tripTitle", ' +
            'snapshot.snapshot_data->\'sourceSnapshot\'->\'package\'->>\'name\' AS "packageName", departure.departure_reference AS "departureReference", ' +
            'snapshot.snapshot_data->\'sourceSnapshot\'->\'departure\'->>\'startsAt\' AS "departureStartsAt", snapshot.grand_total::text AS "bookingTotal" ' +
            'FROM payment_obligations obligation JOIN bookings booking ON booking.id = obligation.booking_id ' +
            'JOIN travel_products product ON product.id = booking.travel_product_id ' +
            'LEFT JOIN booking_price_snapshots snapshot ON snapshot.booking_id = booking.id ' +
            'JOIN departures departure ON departure.id = booking.departure_id ' +
            'LEFT JOIN payment_transactions transaction ON transaction.payment_obligation_id = obligation.id ' +
            'WHERE obligation.id = $1::uuid GROUP BY obligation.id, booking.id, product.id, snapshot.id, departure.id',
          id,
        );
        const row = rows[0];
        if (!row) throw new NotFoundException({ code: 'PAYMENT_OBLIGATION_NOT_FOUND' });
        const collectible = await this.allocation.getRemainingActiveParticipantShares(
          tx,
          String(row['bookingId']),
        );
        const outstanding = collectible.reduce((sum, item) => sum + item.amountMinor, 0n);
        const due = moneyToMinorUnits(String(row['amountDue']));
        const paid = moneyToMinorUnits(String(row['recognizedPaid']));
        if (paid > due) throw new Error('PAYMENT_OBLIGATION_RECOGNIZED_OVERPAYMENT');
        return {
          data: {
            ...row,
            collectibleOutstanding: minorUnitsToMoney(outstanding),
            grossOutstanding: minorUnitsToMoney(due - paid),
          },
        };
      },
      { isolationLevel: 'RepeatableRead' },
    );
    await this.recordRead(
      'PAYMENT_OBLIGATION_READ',
      'PAYMENT_OBLIGATION',
      id,
      actorUserId,
      context,
    );
    return result;
  }

  async bookingAllocationsByReference(
    bookingReference: string,
    actorUserId: string,
    context: AuditRequestContext,
  ) {
    const reference = this.bookingReference(bookingReference);
    const rows = await this.prisma.$transaction(
      async (tx) => {
        await tx.$executeRawUnsafe('SET TRANSACTION READ ONLY');
        return tx.$queryRawUnsafe<Array<{ id: string }>>(
          'SELECT id::text AS id FROM bookings WHERE booking_reference = $1',
          reference,
        );
      },
      { isolationLevel: 'RepeatableRead' },
    );
    if (!rows[0]) throw new NotFoundException({ code: 'BOOKING_NOT_FOUND' });
    return this.bookingAllocations(rows[0].id, actorUserId, context);
  }

  async bookingAllocations(bookingId: string, actorUserId: string, context: AuditRequestContext) {
    this.assertUuid(bookingId, 'BOOKING_ID_INVALID');
    const result = await this.prisma.$transaction(
      async (tx) => {
        await tx.$executeRawUnsafe('SET TRANSACTION READ ONLY');
        const booking = await tx.$queryRawUnsafe<
          Array<{
            bookingReference: string;
            bookingTotal: string;
            currency: string;
            tripTitle: string;
            packageName: string | null;
            departureReference: string;
            departureStartsAt: string | null;
            priceSnapshotId: string | null;
          }>
        >(
          'SELECT booking.booking_reference AS "bookingReference", snapshot.id::text AS "priceSnapshotId", snapshot.grand_total::text AS "bookingTotal", ' +
            'booking.currency, COALESCE(snapshot.snapshot_data->\'sourceSnapshot\'->\'travelProduct\'->\'content\'->>\'title\', product.slug) AS "tripTitle", ' +
            'snapshot.snapshot_data->\'sourceSnapshot\'->\'package\'->>\'name\' AS "packageName", departure.departure_reference AS "departureReference", ' +
            'snapshot.snapshot_data->\'sourceSnapshot\'->\'departure\'->>\'startsAt\' AS "departureStartsAt" ' +
            'FROM bookings booking JOIN travel_products product ON product.id = booking.travel_product_id ' +
            'LEFT JOIN booking_price_snapshots snapshot ON snapshot.booking_id = booking.id ' +
            'JOIN departures departure ON departure.id = booking.departure_id ' +
            'WHERE booking.id = $1::uuid',
          bookingId,
        );
        if (!booking[0]) throw new NotFoundException({ code: 'BOOKING_NOT_FOUND' });
        if (!booking[0].priceSnapshotId) throw new Error('PAYMENT_PRICE_SNAPSHOT_MISSING');
        const grossShares = await this.allocation.getGrossParticipantShares(tx, bookingId);
        const rows = await tx.$queryRawUnsafe<Array<Record<string, unknown>>>(
          'WITH alloc AS (SELECT allocation.id, allocation.booking_participant_id, allocation.payment_transaction_id, ' +
            'allocation.allocated_amount, COALESCE(SUM(adjustment.amount_delta),0) AS adjustment_delta ' +
            'FROM payment_transaction_participant_allocations allocation ' +
            'LEFT JOIN payment_allocation_adjustments adjustment ON adjustment.allocation_id = allocation.id ' +
            'WHERE allocation.booking_id = $1::uuid GROUP BY allocation.id), ' +
            'paid AS (SELECT booking_participant_id, SUM(allocated_amount + adjustment_delta) AS net_paid ' +
            'FROM alloc GROUP BY booking_participant_id), ' +
            'reserved AS (SELECT source.payment_transaction_id, refund.booking_participant_id, SUM(source.source_amount) AS amount ' +
            'FROM refund_payment_transaction_sources source JOIN refunds refund ON refund.id = source.refund_id ' +
            'WHERE refund.status IN ' + ACTIVE_REFUNDS + ' GROUP BY source.payment_transaction_id, refund.booking_participant_id), ' +
            'refund_free AS (SELECT alloc.booking_participant_id, SUM(GREATEST(alloc.allocated_amount + alloc.adjustment_delta - COALESCE(reserved.amount,0),0)) AS amount, ' +
            'BOOL_OR(COALESCE(reserved.amount,0) > alloc.allocated_amount + alloc.adjustment_delta) AS invalid_reservation ' +
            'FROM alloc LEFT JOIN reserved ON reserved.payment_transaction_id = alloc.payment_transaction_id ' +
            'AND reserved.booking_participant_id = alloc.booking_participant_id GROUP BY alloc.booking_participant_id) ' +
            'SELECT participant.id::text AS id, participant.participant_reference AS "participantReference", participant.status, ' +
            'COALESCE(paid.net_paid,0)::numeric(14,2)::text AS "paidAmount", ' +
            'COALESCE(refund_free.amount,0)::numeric(14,2)::text AS "refundableCeiling", ' +
            'COALESCE(refund_free.invalid_reservation, false) AS "invalidRefundReservation" ' +
            'FROM booking_participants participant LEFT JOIN paid ON paid.booking_participant_id = participant.id ' +
            'LEFT JOIN refund_free ON refund_free.booking_participant_id = participant.id ' +
            'WHERE participant.booking_id = $1::uuid ORDER BY participant.participant_reference',
          bookingId,
        );
        if (rows.length !== grossShares.length) {
          throw new Error('PAYMENT_ALLOCATION_PARTICIPANT_SNAPSHOT_MISMATCH');
        }
        const grossByParticipant = new Map(
          grossShares.map((share) => [share.participantId, share.amountMinor]),
        );
        const data = rows.map((row) => {
          if (row['invalidRefundReservation'] === true) {
            throw new Error('PAYMENT_REFUND_RESERVATION_EXCEEDS_ALLOCATION');
          }
          const participantId = String(row['id']);
          const amountDue = grossByParticipant.get(participantId);
          if (amountDue === undefined) {
            throw new Error('PAYMENT_ALLOCATION_PARTICIPANT_SNAPSHOT_MISMATCH');
          }
          const paidAmount = moneyToMinorUnits(String(row['paidAmount']));
          if (paidAmount > amountDue) {
            throw new Error('PAYMENT_ALLOCATION_NEGATIVE_REMAINING');
          }
          const remaining = amountDue - paidAmount;
          return {
            participantReference: row['participantReference'],
            status: row['status'],
            amountDue: minorUnitsToMoney(amountDue),
            paidAmount: minorUnitsToMoney(paidAmount),
            remainingAmount: minorUnitsToMoney(remaining),
            refundableCeiling: String(row['refundableCeiling']),
            forfeitedAmount: row['status'] === 'FORFEITED' ? minorUnitsToMoney(remaining) : '0',
          };
        });
        const sources = await tx.$queryRawUnsafe<Array<Record<string, unknown>>>(
          'SELECT participant.participant_reference AS "participantReference", transaction.transaction_reference AS "transactionReference", ' +
            'transaction.payment_stage AS stage, allocation.allocated_amount::text AS "allocatedAmount", ' +
            'COALESCE(SUM(adjustment.amount_delta),0)::numeric(14,2)::text AS "adjustmentDelta", ' +
            '(allocation.allocated_amount + COALESCE(SUM(adjustment.amount_delta),0))::numeric(14,2)::text AS "netAllocated" ' +
            'FROM payment_transaction_participant_allocations allocation JOIN payment_transactions transaction ON transaction.id = allocation.payment_transaction_id ' +
            'JOIN booking_participants participant ON participant.id = allocation.booking_participant_id LEFT JOIN payment_allocation_adjustments adjustment ON adjustment.allocation_id = allocation.id ' +
            'WHERE allocation.booking_id = $1::uuid GROUP BY participant.id, transaction.id, allocation.id ORDER BY participant.participant_reference, transaction.received_at, transaction.id',
          bookingId,
        );
        return {
          data: data.map((row) => ({
            ...row,
            allocations: sources.filter(
              (source) => source['participantReference'] === row['participantReference'],
            ),
          })),
          meta: booking[0],
        };
      },
      { isolationLevel: 'RepeatableRead' },
    );
    await this.recordRead('PAYMENT_ALLOCATION_READ', 'BOOKING', bookingId, actorUserId, context);
    return result;
  }

  private async recordRead(
    action: string,
    entityType: string,
    entityId: string,
    actorUserId: string,
    context: AuditRequestContext,
  ) {
    await this.audit.record(this.prisma, {
      actorType: 'HUMAN',
      actorUserId,
      action,
      entityType,
      entityId,
      outcome: 'SUCCESS',
      requestId: context.requestId,
      sourceIp: context.sourceIp,
      userAgent: context.userAgent,
      reason: 'Admin membaca fakta pembayaran melalui endpoint read-only',
      metadata: { readOnly: true },
    });
  }

  private integer(raw: string | undefined, fallback: number, min: number, max: number) {
    if (raw === undefined) return fallback;
    if (!/^\d+$/.test(raw)) throw new BadRequestException({ code: 'PAGINATION_INVALID' });
    const value = Number(raw);
    if (value < min || value > max) {
      throw new BadRequestException({ code: 'PAGINATION_INVALID' });
    }
    return value;
  }
  private bookingReference(value: string) {
    const reference = value.trim().toUpperCase();
    if (!/^[A-Z0-9-]{3,40}$/.test(reference)) {
      throw new BadRequestException({ code: 'BOOKING_REFERENCE_INVALID' });
    }
    return reference;
  }

  private assertUuid(value: string, code: string) {
    if (!UUID.test(value)) throw new BadRequestException({ code });
  }
}
