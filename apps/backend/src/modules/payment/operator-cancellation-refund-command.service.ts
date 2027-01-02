import { ConflictException, Injectable } from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import type { PrismaService } from '@zirocraft/database';
import { allocateRefundSourcesFifo } from '../refund/source-allocation.js';
import { moneyToMinorUnits } from '../refund/calculation.js';
import { PaymentAllocationService } from './allocation.service.js';
import { OutboxService } from '../outbox/outbox.service.js';

export type OperatorCancellationRefundTransaction = Pick<
  PrismaService,
  '$queryRawUnsafe' | '$executeRawUnsafe' | '$executeRaw'
>;

type SourceRow = {
  transaction_id: string;
  received_at: Date;
  net_allocated: string;
  reserved: string;
};

type OperatorCancellationRefundInput = {
  bookingId: string;
  participantId: string;
  participantReference: string;
  remedyId: string;
  actorUserId: string;
  reason: string;
};

type PreparedOperatorCancellationRefund = {
  obligationId: string;
  currency: string;
  paidShare: string;
  hasCash: boolean;
  sourceAllocations: Array<{ paymentTransactionId: string; sourceAmount: string }>;
};

const REFUND_RESERVING_STATUSES = ['REQUESTED', 'APPROVED', 'PROCESSING', 'PAID'];

@Injectable()
export class OperatorCancellationRefundCommandService {
  constructor(
    private readonly allocations: PaymentAllocationService,
    private readonly outbox: OutboxService,
  ) {}

  async getReschedulePaymentState(
    tx: OperatorCancellationRefundTransaction,
    bookingId: string,
    participantId: string,
  ) {
    const obligations = await tx.$queryRawUnsafe<Array<{ id: string }>>(
      'SELECT id::text AS id FROM payment_obligations WHERE booking_id = $1::uuid FOR UPDATE',
      bookingId,
    );
    if (!obligations[0]) throw new ConflictException({ code: 'PAYMENT_OBLIGATION_NOT_FOUND' });
    const shares = await this.allocations.getRemainingActiveParticipantShares(tx, bookingId);
    const remainingMinor =
      shares.find((item) => item.participantId === participantId)?.amountMinor ?? 0n;
    const unresolved = await tx.$queryRawUnsafe<Array<{ id: string }>>(
      'SELECT attempt.id::text AS id FROM payment_attempts attempt LEFT JOIN payment_exceptions exception ' +
        'ON exception.payment_attempt_id = attempt.id WHERE attempt.payment_obligation_id = $1::uuid ' +
        "AND attempt.payment_stage = 'BALANCE' " +
        'AND (attempt.booking_participant_id IS NULL OR attempt.booking_participant_id = $2::uuid) ' +
        "AND (attempt.status IN ('CREATING', 'PENDING', 'UNKNOWN') OR (attempt.status IN ('EXCEPTION', 'LATE_SUCCESS') " +
        "AND (exception.status IS NULL OR exception.status NOT IN ('RESOLVED', 'REJECTED')))) LIMIT 1",
      obligations[0].id,
      participantId,
    );
    return {
      remainingMinor,
      unresolvedAttempt: unresolved.length > 0,
    };
  }

  async prepareFullPaidShareRefund(
    tx: OperatorCancellationRefundTransaction,
    input: Pick<OperatorCancellationRefundInput, 'bookingId' | 'participantId'>,
  ) {
    const obligations = await tx.$queryRawUnsafe<Array<{ id: string; currency: string }>>(
      'SELECT id::text AS id, currency FROM payment_obligations WHERE booking_id = $1::uuid FOR UPDATE',
      input.bookingId,
    );
    const obligation = obligations[0];
    if (!obligation) throw new ConflictException({ code: 'PAYMENT_OBLIGATION_NOT_FOUND' });
    const unresolvedPayment = await tx.$queryRawUnsafe<Array<{ id: string }>>(
      'SELECT attempt.id::text AS id FROM payment_attempts attempt LEFT JOIN payment_exceptions exception ' +
        'ON exception.payment_attempt_id = attempt.id WHERE attempt.payment_obligation_id = $1::uuid ' +
        'AND (attempt.booking_participant_id IS NULL OR attempt.booking_participant_id = $2::uuid) ' +
        "AND (attempt.status IN ('CREATING', 'PENDING', 'UNKNOWN') OR (attempt.status IN ('EXCEPTION', 'LATE_SUCCESS') " +
        "AND (exception.status IS NULL OR exception.status NOT IN ('RESOLVED', 'REJECTED')))) LIMIT 1",
      obligation.id,
      input.participantId,
    );
    if (unresolvedPayment[0]) throw new ConflictException({ code: 'PAYMENT_ATTEMPT_UNRESOLVED' });
    await tx.$queryRawUnsafe(
      'SELECT pt.id FROM payment_transactions pt JOIN payment_transaction_participant_allocations allocation ' +
        'ON allocation.payment_transaction_id = pt.id WHERE pt.booking_id = $1::uuid ' +
        'AND allocation.booking_participant_id = $2::uuid ORDER BY pt.id FOR UPDATE OF pt',
      input.bookingId,
      input.participantId,
    );
    await tx.$queryRawUnsafe(
      'SELECT allocation.id FROM payment_transaction_participant_allocations allocation ' +
        'WHERE allocation.booking_id = $1::uuid AND allocation.booking_participant_id = $2::uuid ORDER BY allocation.id FOR UPDATE',
      input.bookingId,
      input.participantId,
    );
    const previousRefunds = await tx.$queryRawUnsafe<Array<{ id: string; status: string }>>(
      'SELECT id::text AS id, status FROM refunds WHERE booking_participant_id = $1::uuid ORDER BY id FOR UPDATE',
      input.participantId,
    );
    if (previousRefunds.some((item) => REFUND_RESERVING_STATUSES.includes(item.status)))
      throw new ConflictException({ code: 'REFUND_ALREADY_RESERVED_FOR_PARTICIPANT' });
    await tx.$queryRawUnsafe(
      'SELECT adjustment.id FROM payment_allocation_adjustments adjustment ' +
        'JOIN payment_transaction_participant_allocations allocation ON allocation.id = adjustment.allocation_id ' +
        'WHERE allocation.booking_id = $1::uuid AND allocation.booking_participant_id = $2::uuid ORDER BY adjustment.id FOR UPDATE OF adjustment',
      input.bookingId,
      input.participantId,
    );
    const paidRows = await tx.$queryRawUnsafe<Array<{ paid_share: string }>>(
      'SELECT COALESCE(SUM(allocation.allocated_amount + COALESCE(adjustments.net_delta, 0)), 0)::numeric(14,2)::text AS paid_share ' +
        'FROM payment_transaction_participant_allocations allocation LEFT JOIN LATERAL (' +
        'SELECT SUM(amount_delta) AS net_delta FROM payment_allocation_adjustments WHERE allocation_id = allocation.id) adjustments ON TRUE ' +
        'WHERE allocation.booking_id = $1::uuid AND allocation.booking_participant_id = $2::uuid',
      input.bookingId,
      input.participantId,
    );
    const paidShare = paidRows[0]?.paid_share ?? '0.00';
    const paidMinor = moneyToMinorUnits(paidShare);
    if (paidMinor < 0n) throw new ConflictException({ code: 'PARTICIPANT_PAID_SHARE_INVALID' });

    let sourceAllocations: Array<{ paymentTransactionId: string; sourceAmount: string }> = [];
    if (paidMinor > 0n) {
      const sourceRows = await tx.$queryRawUnsafe<SourceRow[]>(
        'SELECT pt.id::text AS transaction_id, pt.received_at, ' +
          '(allocation.allocated_amount + COALESCE(adjustments.net_delta, 0))::numeric(14,2)::text AS net_allocated, ' +
          'COALESCE(reservations.reserved, 0)::numeric(14,2)::text AS reserved ' +
          'FROM payment_transactions pt JOIN payment_transaction_participant_allocations allocation ON allocation.payment_transaction_id = pt.id ' +
          'LEFT JOIN LATERAL (SELECT SUM(amount_delta) AS net_delta FROM payment_allocation_adjustments WHERE allocation_id = allocation.id) adjustments ON TRUE ' +
          'LEFT JOIN LATERAL (SELECT SUM(source.source_amount) AS reserved FROM refund_payment_transaction_sources source ' +
          'JOIN refunds refund ON refund.id = source.refund_id WHERE source.payment_transaction_id = pt.id ' +
          'AND refund.booking_participant_id = $2::uuid AND refund.status = ANY($3::varchar[])) reservations ON TRUE ' +
          'WHERE pt.booking_id = $1::uuid AND allocation.booking_participant_id = $2::uuid ' +
          'AND allocation.currency = $4::char(3) ORDER BY pt.received_at, pt.id',
        input.bookingId,
        input.participantId,
        REFUND_RESERVING_STATUSES,
        obligation.currency,
      );
      try {
        sourceAllocations = allocateRefundSourcesFifo(
          paidShare,
          sourceRows.map((row) => ({
            paymentTransactionId: row.transaction_id,
            receivedAt: row.received_at,
            netAllocatedAmount: row.net_allocated,
            reservedAmount: row.reserved,
          })),
        );
      } catch {
        throw new ConflictException({ code: 'REFUND_SOURCE_BALANCE_INSUFFICIENT' });
      }
    }
    return {
      obligationId: obligation.id,
      currency: obligation.currency.trim(),
      paidShare,
      hasCash: paidMinor > 0n,
      sourceAllocations,
    } satisfies PreparedOperatorCancellationRefund;
  }

  async createFullPaidShareRefund(
    tx: OperatorCancellationRefundTransaction,
    input: OperatorCancellationRefundInput,
    prepared: PreparedOperatorCancellationRefund,
  ) {
    if (!prepared.hasCash) return { refundId: null, sourceCount: 0 };
    const refundId = randomUUID();
    await tx.$executeRawUnsafe(
      'INSERT INTO refunds (id, booking_id, booking_participant_id, payment_obligation_id, departure_cancellation_remedy_id, ' +
        'requested_by_type, requested_by_user_id, requested_amount, currency, reason, status, requested_at) ' +
        "VALUES ($1::uuid, $2::uuid, $3::uuid, $4::uuid, $5::uuid, 'ADMIN', $6::uuid, $7::numeric, $8, $9, 'REQUESTED', clock_timestamp())",
      refundId,
      input.bookingId,
      input.participantId,
      prepared.obligationId,
      input.remedyId,
      input.actorUserId,
      prepared.paidShare,
      prepared.currency,
      input.reason,
    );
    for (const allocation of prepared.sourceAllocations) {
      await tx.$executeRawUnsafe(
        'INSERT INTO refund_payment_transaction_sources (refund_id, payment_transaction_id, source_amount, currency) ' +
          'VALUES ($1::uuid, $2::uuid, $3::numeric, $4)',
        refundId,
        allocation.paymentTransactionId,
        allocation.sourceAmount,
        prepared.currency,
      );
    }
    await this.outbox.enqueue(tx, {
      deduplicationKey: `payment.refund.requested:${refundId}`,
      eventType: 'payment.refund.requested.v1',
      eventVersion: 1,
      aggregateType: 'REFUND',
      aggregateId: refundId,
      payload: {
        refundId,
        bookingId: input.bookingId,
        participantId: input.participantId,
        participantReference: input.participantReference,
        departureCancellationRemedyId: input.remedyId,
      },
    });
    return { refundId, sourceCount: prepared.sourceAllocations.length };
  }
}
