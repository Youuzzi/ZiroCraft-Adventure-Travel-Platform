import { BadRequestException, ConflictException, NotFoundException } from '@nestjs/common';
import { Injectable } from '@nestjs/common';
import { createHash } from 'node:crypto';
import type { PrismaService } from '@zirocraft/database';
import type { AuditRequestContext } from '../../common/request-context.js';
import { AuditService } from '../identity-access/audit/audit.service.js';
import { OutboxService } from '../outbox/outbox.service.js';

type IdempotencyRow = {
  request_hash: string;
  response_snapshot: Record<string, unknown> | null;
  expires_at: Date | null;
};
type RefundRow = {
  id: string;
  booking_id: string;
  booking_reference: string;
  participant_reference: string;
  booking_participant_id: string;
  booking_cancellation_request_id: string | null;
  departure_cancellation_remedy_id: string | null;
  status: string;
  requested_amount: string;
  currency: string;
};

const SCOPE = 'payment.refund.decision';
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

@Injectable()
export class RefundDecisionService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
    private readonly outbox: OutboxService,
  ) {}

  async decide(
    refundId: string,
    input: { decision: 'APPROVED' | 'REJECTED'; decisionReason: string },
    idempotencyKey: string | undefined,
    actorUserId: string,
    context: AuditRequestContext,
  ) {
    if (!UUID.test(refundId)) throw new BadRequestException({ code: 'REFUND_ID_INVALID' });
    const key = idempotencyKey?.trim() ?? '';
    const reason = input.decisionReason.trim();
    if (key.length < 16 || key.length > 128 || !/^[\x21-\x7E]+$/.test(key)) {
      throw new BadRequestException({ code: 'IDEMPOTENCY_KEY_REQUIRED' });
    }
    if (
      !['APPROVED', 'REJECTED'].includes(input.decision) ||
      reason.length < 8 ||
      reason.length > 240
    ) {
      throw new BadRequestException({ code: 'REFUND_DECISION_INVALID' });
    }
    const requestHash = createHash('sha256')
      .update(JSON.stringify({ refundId, decision: input.decision, decisionReason: reason }))
      .digest('hex');

    return this.prisma.$transaction(async (tx) => {
      await tx.$queryRawUnsafe<Array<{ locked: number }>>(
        'SELECT 1::integer AS locked FROM (SELECT pg_advisory_xact_lock(hashtextextended($1, 0))) AS advisory_lock',
        SCOPE + ':' + key,
      );
      const idem = await tx.$queryRawUnsafe<IdempotencyRow[]>(
        'SELECT request_hash, response_snapshot, expires_at FROM idempotency_records ' +
          'WHERE scope = $1 AND idempotency_key = $2 FOR UPDATE',
        SCOPE,
        key,
      );
      if (idem[0]) {
        if (idem[0].request_hash !== requestHash)
          throw new ConflictException({ code: 'IDEMPOTENCY_CONFLICT' });
        if (idem[0].expires_at && idem[0].expires_at <= new Date()) {
          throw new ConflictException({ code: 'IDEMPOTENCY_KEY_EXPIRED' });
        }
        if (!idem[0].response_snapshot)
          throw new ConflictException({ code: 'IDEMPOTENCY_RESPONSE_UNAVAILABLE' });
        return idem[0].response_snapshot;
      }

      const refs = await tx.$queryRawUnsafe<Array<{ booking_id: string }>>(
        'SELECT booking_id::text AS booking_id FROM refunds WHERE id = $1::uuid',
        refundId,
      );
      if (!refs[0]) throw new NotFoundException({ code: 'REFUND_NOT_FOUND' });
      const bookings = await tx.$queryRawUnsafe<Array<{ id: string; booking_reference: string }>>(
        'SELECT id::text AS id, booking_reference FROM bookings WHERE id = $1::uuid FOR UPDATE',
        refs[0].booking_id,
      );
      const booking = bookings[0];
      if (!booking) throw new NotFoundException({ code: 'BOOKING_NOT_FOUND' });

      const refunds = await tx.$queryRawUnsafe<RefundRow[]>(
        'SELECT refund.id::text AS id, refund.booking_id::text AS booking_id, booking.booking_reference, ' +
          'participant.participant_reference, refund.booking_participant_id::text AS booking_participant_id, ' +
          'refund.booking_cancellation_request_id::text AS booking_cancellation_request_id, ' +
          'refund.departure_cancellation_remedy_id::text AS departure_cancellation_remedy_id, ' +
          'refund.status, refund.requested_amount::text AS requested_amount, refund.currency ' +
          'FROM refunds refund JOIN bookings booking ON booking.id = refund.booking_id ' +
          'JOIN booking_participants participant ON participant.id = refund.booking_participant_id ' +
          'AND participant.booking_id = refund.booking_id WHERE refund.id = $1::uuid AND refund.booking_id = $2::uuid FOR UPDATE OF refund',
        refundId,
        booking.id,
      );
      const refund = refunds[0];
      if (!refund) throw new NotFoundException({ code: 'REFUND_NOT_FOUND' });
      if (refund.status !== 'REQUESTED') {
        throw new ConflictException({ code: 'REFUND_NOT_DECISION_PENDING' });
      }
      if (refund.departure_cancellation_remedy_id && input.decision === 'REJECTED') {
        throw new ConflictException({ code: 'OPERATOR_CANCELLATION_REFUND_MUST_BE_FULFILLED' });
      }
      if (input.decision === 'APPROVED' && refund.booking_cancellation_request_id !== null) {
        const cancellationRows = await tx.$queryRawUnsafe<
          Array<{
            status: string;
            requested_by_type: string;
            scope_type: string;
            participant_id: string | null;
            participant_status: string;
          }>
        >(
          'SELECT cancellation.status, cancellation.requested_by_type, cancellation.scope_type, ' +
            'cancellation.participant_id::text AS participant_id, participant.status AS participant_status ' +
            'FROM booking_cancellation_requests cancellation ' +
            'JOIN booking_participants participant ON participant.id = $2::uuid AND participant.booking_id = cancellation.booking_id ' +
            'WHERE cancellation.id = $1::uuid AND cancellation.booking_id = $3::uuid ' +
            'FOR UPDATE OF cancellation, participant',
          refund.booking_cancellation_request_id,
          refund.booking_participant_id,
          booking.id,
        );
        const cancellation = cancellationRows[0];
        if (
          !cancellation ||
          cancellation.status !== 'APPROVED' ||
          cancellation.requested_by_type !== 'CUSTOMER' ||
          cancellation.participant_status !== 'CANCELLED' ||
          !['BOOKING', 'PARTICIPANT'].includes(cancellation.scope_type) ||
          (cancellation.scope_type === 'PARTICIPANT' &&
            cancellation.participant_id !== refund.booking_participant_id)
        ) {
          throw new ConflictException({ code: 'REFUND_CANCELLATION_REQUEST_NOT_APPROVED' });
        }
      }

      const updated = await tx.$queryRawUnsafe<Array<{ decided_at: Date }>>(
        "UPDATE refunds SET status = $2::varchar, approved_amount = CASE WHEN $2::varchar = 'APPROVED' THEN requested_amount ELSE NULL END, " +
          'decided_by_user_id = $3::uuid, decided_at = clock_timestamp(), decision_reason = $4 ' +
          "WHERE id = $1::uuid AND status = 'REQUESTED' RETURNING decided_at",
        refundId,
        input.decision,
        actorUserId,
        reason,
      );
      if (!updated[0]) throw new ConflictException({ code: 'REFUND_NOT_DECISION_PENDING' });

      const response = {
        refundId,
        bookingReference: refund.booking_reference,
        participantReference: refund.participant_reference,
        status: input.decision,
        decision: input.decision,
        requestedAmount: refund.requested_amount,
        approvedAmount: input.decision === 'APPROVED' ? refund.requested_amount : null,
        currency: refund.currency.trim(),
        decidedAt: updated[0].decided_at.toISOString(),
        decisionReason: reason,
      };
      await tx.$executeRawUnsafe(
        'INSERT INTO idempotency_records (scope, idempotency_key, request_hash, response_reference, response_snapshot, expires_at) ' +
          "VALUES ($1, $2, $3, $4::uuid, $5::jsonb, clock_timestamp() + INTERVAL '24 hours')",
        SCOPE,
        key,
        requestHash,
        refundId,
        JSON.stringify(response),
      );
      await this.audit.record(tx, {
        actorType: 'HUMAN',
        actorUserId,
        action:
          input.decision === 'APPROVED'
            ? 'PARTICIPANT_REFUND_APPROVED'
            : 'PARTICIPANT_REFUND_REJECTED',
        entityType: 'REFUND',
        entityId: refundId,
        outcome: 'SUCCESS',
        requestId: context.requestId,
        ...(context.sourceIp !== undefined ? { sourceIp: context.sourceIp } : {}),
        ...(context.userAgent !== undefined ? { userAgent: context.userAgent } : {}),
        reason,
        metadata: {
          bookingReference: refund.booking_reference,
          participantReference: refund.participant_reference,
          requestedAmount: refund.requested_amount,
          approvedAmount: input.decision === 'APPROVED' ? refund.requested_amount : null,
          currency: refund.currency.trim(),
          decision: input.decision,
        },
      });
      await this.outbox.enqueue(tx, {
        deduplicationKey: 'payment.refund.' + input.decision.toLowerCase() + ':' + refundId,
        eventType: 'payment.refund.' + input.decision.toLowerCase() + '.v1',
        eventVersion: 1,
        aggregateType: 'REFUND',
        aggregateId: refundId,
        payload: {
          refundId,
          bookingId: booking.id,
          bookingReference: refund.booking_reference,
          participantReference: refund.participant_reference,
          decision: input.decision,
          approvedAmount: input.decision === 'APPROVED' ? refund.requested_amount : null,
          currency: refund.currency.trim(),
        },
      });
      return response;
    });
  }
}
