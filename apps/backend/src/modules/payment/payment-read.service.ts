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

@Injectable()
export class PaymentReadService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly allocation: PaymentAllocationService,
    private readonly audit: AuditService,
  ) {}

  async listTransactions(input: {
    bookingId?: string;
    obligationId?: string;
    stage?: string;
    provider?: string;
    from?: string;
    to?: string;
    page?: string;
    pageSize?: string;
  }) {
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
    if (input.from && !Number.isFinite(Date.parse(input.from)))
      throw new BadRequestException({ code: 'PAYMENT_DATE_INVALID' });
    if (input.to && !Number.isFinite(Date.parse(input.to)))
      throw new BadRequestException({ code: 'PAYMENT_DATE_INVALID' });
    return this.prisma.$transaction(
      async (tx) => {
        await tx.$executeRawUnsafe('SET TRANSACTION READ ONLY');
        const rows = await tx.$queryRawUnsafe<Array<Record<string, unknown>>>(
          'SELECT transaction.id::text AS id, transaction.transaction_reference AS "transactionReference", ' +
            'transaction.booking_id::text AS "bookingId", booking.booking_reference AS "bookingReference", ' +
            'transaction.payment_obligation_id::text AS "obligationId", transaction.payment_stage AS stage, ' +
            'transaction.amount::text AS amount, transaction.currency, transaction.provider_reference AS "providerReference", ' +
            'transaction.received_at AS "receivedAt", attempt.provider, ' +
            'attempt.provider_order_reference AS "providerOrderReference", \'RECOGNIZED\'::text AS "recognitionStatus" ' +
            'FROM payment_transactions transaction JOIN bookings booking ON booking.id = transaction.booking_id ' +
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
          input.provider ?? null,
          input.from ? new Date(input.from) : null,
          input.to ? new Date(input.to) : null,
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
          input.from ? new Date(input.from) : null,
          input.to ? new Date(input.to) : null,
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
            'transaction.received_at AS "receivedAt", transaction.payment_attempt_id::text AS "paymentAttemptId", attempt.provider, attempt.provider_order_reference AS "providerOrderReference", \'RECOGNIZED\'::text AS "recognitionStatus" ' +
            'FROM payment_transactions transaction JOIN bookings booking ON booking.id = transaction.booking_id ' +
            'LEFT JOIN payment_attempts attempt ON attempt.id = transaction.payment_attempt_id WHERE transaction.id = $1::uuid',
          id,
        );
        if (!rows[0]) throw new NotFoundException({ code: 'PAYMENT_TRANSACTION_NOT_FOUND' });
        const allocations = await tx.$queryRawUnsafe<Array<Record<string, unknown>>>(
          'SELECT participant.participant_reference AS "participantReference", allocation.allocated_amount::text AS "allocatedAmount", ' +
            'COALESCE(SUM(adjustment.amount_delta),0)::numeric(14,2)::text AS "adjustmentDelta", ' +
            '(allocation.allocated_amount + COALESCE(SUM(adjustment.amount_delta),0))::numeric(14,2)::text AS "netAllocated", allocation.payment_stage AS stage ' +
            'FROM payment_transaction_participant_allocations allocation JOIN booking_participants participant ON participant.id = allocation.booking_participant_id ' +
            'LEFT JOIN payment_allocation_adjustments adjustment ON adjustment.allocation_id = allocation.id ' +
            'WHERE allocation.payment_transaction_id = $1::uuid GROUP BY allocation.id, participant.id ORDER BY participant.participant_reference',
          id,
        );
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
            'COALESCE(SUM(transaction.amount), 0)::numeric(14,2)::text AS "recognizedPaid", COUNT(transaction.id)::int AS "recognizedTransactionCount" ' +
            'FROM payment_obligations obligation JOIN bookings booking ON booking.id = obligation.booking_id ' +
            'LEFT JOIN payment_transactions transaction ON transaction.payment_obligation_id = obligation.id ' +
            'WHERE obligation.id = $1::uuid GROUP BY obligation.id, booking.id',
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
        return {
          data: {
            ...row,
            collectibleOutstanding: minorUnitsToMoney(outstanding),
            grossOutstanding: minorUnitsToMoney(due > paid ? due - paid : 0n),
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

  async bookingAllocations(bookingId: string, actorUserId: string, context: AuditRequestContext) {
    this.assertUuid(bookingId, 'BOOKING_ID_INVALID');
    const result = await this.prisma.$transaction(
      async (tx) => {
        await tx.$executeRawUnsafe('SET TRANSACTION READ ONLY');
        const booking = await tx.$queryRawUnsafe<Array<{ bookingReference: string }>>(
          'SELECT booking_reference AS "bookingReference" FROM bookings WHERE id = $1::uuid',
          bookingId,
        );
        if (!booking[0]) throw new NotFoundException({ code: 'BOOKING_NOT_FOUND' });
        const rows = await tx.$queryRawUnsafe<Array<Record<string, unknown>>>(
          'WITH lines AS (SELECT participant.id AS participant_id, participant.participant_reference, participant.status, ' +
            "SUM(CASE WHEN line.allocation_scope = 'PARTICIPANT' AND line.participant_id = participant.id THEN line.line_total ELSE 0 END) AS weight " +
            'FROM booking_participants participant LEFT JOIN booking_price_snapshot_lines line ON line.booking_id = participant.booking_id ' +
            'WHERE participant.booking_id = $1::uuid GROUP BY participant.id), ' +
            'snapshot AS (SELECT grand_total FROM booking_price_snapshots WHERE booking_id = $1::uuid), ' +
            'weights AS (SELECT lines.*, COALESCE(SUM(weight) OVER (),0) AS weight_total, COUNT(*) OVER () AS participant_count FROM lines), ' +
            'base AS (SELECT weights.*, CASE WHEN weight_total = 0 THEN floor((SELECT grand_total FROM snapshot) / participant_count) ' +
            'ELSE floor((SELECT grand_total FROM snapshot) * weight / weight_total) END AS base_due FROM weights), ' +
            'due AS (SELECT base.*, (SELECT grand_total FROM snapshot) - SUM(base_due) OVER () AS remainder FROM base), ' +
            'alloc AS (SELECT allocation.id, allocation.booking_participant_id, allocation.payment_transaction_id, transaction.transaction_reference, ' +
            'transaction.payment_stage, allocation.allocated_amount, allocation.currency, COALESCE(SUM(adjustment.amount_delta),0) AS adjustment_delta ' +
            'FROM payment_transaction_participant_allocations allocation JOIN payment_transactions transaction ON transaction.id = allocation.payment_transaction_id ' +
            'LEFT JOIN payment_allocation_adjustments adjustment ON adjustment.allocation_id = allocation.id WHERE allocation.booking_id = $1::uuid ' +
            'GROUP BY allocation.id, transaction.id), ' +
            'paid AS (SELECT booking_participant_id, SUM(allocated_amount + adjustment_delta) AS net_paid FROM alloc GROUP BY booking_participant_id), ' +
            'reserved AS (SELECT source.payment_transaction_id, refund.booking_participant_id, SUM(source.source_amount) AS amount FROM refund_payment_transaction_sources source ' +
            'JOIN refunds refund ON refund.id = source.refund_id WHERE refund.status IN ' +
            ACTIVE_REFUNDS +
            ' GROUP BY source.payment_transaction_id, refund.booking_participant_id), ' +
            'refund_free AS (SELECT alloc.booking_participant_id, SUM(GREATEST(alloc.allocated_amount + alloc.adjustment_delta - COALESCE(reserved.amount,0),0)) AS amount ' +
            'FROM alloc LEFT JOIN reserved ON reserved.payment_transaction_id = alloc.payment_transaction_id AND reserved.booking_participant_id = alloc.booking_participant_id GROUP BY alloc.booking_participant_id) ' +
            'SELECT due.participant_reference AS "participantReference", due.status, ' +
            '(due.base_due + CASE WHEN row_number() OVER (ORDER BY due.participant_id) <= due.remainder THEN 1 ELSE 0 END)::numeric(14,2)::text AS "amountDue", ' +
            'COALESCE(paid.net_paid,0)::numeric(14,2)::text AS "paidAmount", ' +
            'GREATEST((due.base_due + CASE WHEN row_number() OVER (ORDER BY due.participant_id) <= due.remainder THEN 1 ELSE 0 END) - COALESCE(paid.net_paid,0),0)::numeric(14,2)::text AS "remainingAmount", ' +
            'COALESCE(refund_free.amount,0)::numeric(14,2)::text AS "refundableCeiling", ' +
            'CASE WHEN due.status = \'FORFEITED\' THEN GREATEST((due.base_due + CASE WHEN row_number() OVER (ORDER BY due.participant_id) <= due.remainder THEN 1 ELSE 0 END) - COALESCE(paid.net_paid,0),0) ELSE 0 END::numeric(14,2)::text AS "forfeitedAmount" ' +
            'FROM due LEFT JOIN paid ON paid.booking_participant_id = due.participant_id LEFT JOIN refund_free ON refund_free.booking_participant_id = due.participant_id ORDER BY due.participant_reference',
          bookingId,
        );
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
          data: rows.map((row) => ({
            ...row,
            allocations: sources.filter(
              (source) => source['participantReference'] === row['participantReference'],
            ),
          })),
          meta: { bookingReference: booking[0].bookingReference },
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
    if (value < min || value > max) throw new BadRequestException({ code: 'PAGINATION_INVALID' });
    return value;
  }
  private assertUuid(value: string, code: string) {
    if (!UUID.test(value)) throw new BadRequestException({ code });
  }
}
