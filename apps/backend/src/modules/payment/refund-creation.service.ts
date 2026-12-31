import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
  UnprocessableEntityException,
} from '@nestjs/common';
import { createHash, randomUUID } from 'node:crypto';
import type { PrismaService } from '@zirocraft/database';
import type { AuditRequestContext } from '../../common/request-context.js';
import { AuditService } from '../identity-access/audit/audit.service.js';
import { OutboxService } from '../outbox/outbox.service.js';
import {
  calculateDaysBeforeDeparture,
  calculateEligibleRefundAmount,
  moneyToMinorUnits,
  selectRefundPolicyRule,
  type RefundPolicyRuleInput,
} from '../refund/calculation.js';
import {
  allocateRefundSourcesFifo,
  type RefundSourceCandidate,
  type RefundSourceAllocation,
} from '../refund/source-allocation.js';
import type { CreateParticipantRefundDto } from './refund-creation.dto.js';

type Tx = Pick<PrismaService, '$queryRawUnsafe' | '$executeRawUnsafe' | '$executeRaw'>;
type IdempotencyRow = {
  request_hash: string;
  response_snapshot: Record<string, unknown> | null;
  expires_at: Date | null;
};
type BookingRow = {
  id: string;
  booking_reference: string;
  status: string;
  currency: string;
};
type ParticipantRow = { id: string; participant_reference: string; status: string };
type CancellationRow = {
  id: string;
  scope_type: string;
  participant_id: string | null;
  status: string;
  requested_by_type: string;
  requested_at: Date;
};
type PolicySnapshotRow = {
  refund_policy_id: string | null;
  policy_version_snapshot: number;
  rules_snapshot: unknown;
};
type AssignmentRow = { departure_id: string; starts_at: Date };
type SourceRow = RefundSourceCandidate & { transactionReference: string };

const IDEMPOTENCY_SCOPE = 'payment.refund.create';
const POLICY_TIME_ZONE = 'Asia/Jakarta';
const ACTIVE_REFUND_STATUSES = ['REQUESTED', 'APPROVED', 'PROCESSING', 'PAID'];
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

function normalizePolicyRules(value: unknown): RefundPolicyRuleInput[] {
  let parsed = value;
  if (typeof parsed === 'string') {
    try {
      parsed = JSON.parse(parsed) as unknown;
    } catch {
      throw new Error('REFUND_POLICY_SNAPSHOT_INVALID');
    }
  }
  if (!Array.isArray(parsed) || parsed.length === 0)
    throw new Error('REFUND_POLICY_SNAPSHOT_INVALID');
  return parsed.map((item: unknown) => {
    if (!item || typeof item !== 'object') throw new Error('REFUND_POLICY_SNAPSHOT_INVALID');
    const row = item as Record<string, unknown>;
    const min = row['min_days_before_departure'];
    const max = row['max_days_before_departure'];
    const percentage = row['refund_percentage'];
    if (
      typeof min !== 'number' ||
      (max !== null && typeof max !== 'number') ||
      (typeof percentage !== 'string' && typeof percentage !== 'number')
    ) {
      throw new Error('REFUND_POLICY_SNAPSHOT_INVALID');
    }
    return {
      minDaysBeforeDeparture: min,
      maxDaysBeforeDeparture: max as number | null,
      refundPercentage: String(percentage),
    };
  });
}

@Injectable()
export class RefundCreationService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
    private readonly outbox: OutboxService,
  ) {}

  async createParticipantRefund(
    bookingId: string,
    body: CreateParticipantRefundDto,
    idempotencyKey: string | undefined,
    actorUserId: string,
    context: AuditRequestContext,
  ) {
    this.assertUuid(bookingId, 'BOOKING_ID_INVALID');
    this.assertUuid(body.bookingCancellationRequestId, 'CANCELLATION_REQUEST_ID_INVALID');
    const key = this.validateIdempotencyKey(idempotencyKey);
    const participantReference = body.participantReference.trim();
    const reason = body.reason.trim();
    if (
      !participantReference ||
      participantReference.length > 40 ||
      reason.length < 8 ||
      reason.length > 240
    ) {
      throw new BadRequestException({ code: 'REFUND_REQUEST_INVALID' });
    }
    const requestHash = this.hash({
      bookingId,
      participantReference,
      bookingCancellationRequestId: body.bookingCancellationRequestId,
      reason,
    });

    return this.prisma.$transaction(async (tx) => {
      const replay = await this.lockIdempotency(tx, key, requestHash);
      if (replay) return replay;

      // Resolve the Departure assignment effective when NUN received the
      // cancellation request, not the Admin processing time or a later reschedule.
      const departurePreflight = await tx.$queryRawUnsafe<Array<{ departure_id: string }>>(
        'SELECT assignment.departure_id::text AS departure_id FROM booking_participants participant ' +
          'JOIN booking_cancellation_requests cancellation ON cancellation.booking_id = participant.booking_id ' +
          'JOIN booking_participant_departure_assignments assignment ' +
          'ON assignment.booking_participant_id = participant.id AND assignment.booking_id = participant.booking_id ' +
          'WHERE participant.booking_id = $1::uuid AND participant.participant_reference = $2 ' +
          'AND cancellation.id = $3::uuid AND assignment.assigned_at <= cancellation.requested_at ' +
          'AND (assignment.released_at IS NULL OR assignment.released_at > cancellation.requested_at)',
        bookingId,
        participantReference,
        body.bookingCancellationRequestId,
      );
      if (departurePreflight.length !== 1)
        throw new ConflictException({ code: 'REFUND_DEPARTURE_ASSIGNMENT_AMBIGUOUS_OR_MISSING' });
      const preflightDepartureId = departurePreflight[0]!.departure_id;
      const lockedDeparture = await tx.$queryRawUnsafe<Array<{ id: string }>>(
        'SELECT id::text AS id FROM departures WHERE id = $1::uuid FOR UPDATE',
        preflightDepartureId,
      );
      if (!lockedDeparture[0])
        throw new ConflictException({ code: 'REFUND_ACTIVE_DEPARTURE_NOT_FOUND' });

      const bookings = await tx.$queryRawUnsafe<BookingRow[]>(
        'SELECT id::text AS id, booking_reference, status, currency FROM bookings WHERE id = $1::uuid FOR UPDATE',
        bookingId,
      );
      const booking = bookings[0];
      if (!booking) throw new NotFoundException({ code: 'BOOKING_NOT_FOUND' });
      if (booking.status !== 'CONFIRMED') {
        throw new UnprocessableEntityException({ code: 'REFUND_BOOKING_NOT_CONFIRMED' });
      }

      const participants = await tx.$queryRawUnsafe<ParticipantRow[]>(
        'SELECT id::text AS id, participant_reference, status FROM booking_participants ' +
          'WHERE booking_id = $1::uuid AND participant_reference = $2 FOR UPDATE',
        bookingId,
        participantReference,
      );
      const participant = participants[0];
      if (!participant)
        throw new UnprocessableEntityException({ code: 'REFUND_PARTICIPANT_NOT_FOUND' });

      const cancellationRows = await tx.$queryRawUnsafe<CancellationRow[]>(
        'SELECT id::text AS id, scope_type, participant_id::text AS participant_id, status, requested_by_type, requested_at ' +
          'FROM booking_cancellation_requests WHERE id = $1::uuid AND booking_id = $2::uuid FOR UPDATE',
        body.bookingCancellationRequestId,
        bookingId,
      );
      const cancellation = cancellationRows[0];
      if (!cancellation) throw new NotFoundException({ code: 'CANCELLATION_REQUEST_NOT_FOUND' });
      if (
        cancellation.requested_by_type !== 'CUSTOMER' ||
        cancellation.status !== 'APPROVED' ||
        (cancellation.scope_type === 'PARTICIPANT' &&
          cancellation.participant_id !== participant.id) ||
        !['PARTICIPANT', 'BOOKING'].includes(cancellation.scope_type)
      ) {
        throw new ConflictException({ code: 'REFUND_CANCELLATION_REQUEST_NOT_APPROVED' });
      }
      if (participant.status !== 'CANCELLED') {
        throw new UnprocessableEntityException({ code: 'REFUND_PARTICIPANT_NOT_CANCELLED' });
      }

      const assignments = await tx.$queryRawUnsafe<AssignmentRow[]>(
        'SELECT assignment.departure_id::text AS departure_id, departure.starts_at ' +
          'FROM booking_participant_departure_assignments assignment ' +
          'JOIN departures departure ON departure.id = assignment.departure_id ' +
          'JOIN booking_cancellation_requests cancellation ON cancellation.id = $3::uuid AND cancellation.booking_id = assignment.booking_id ' +
          'WHERE assignment.booking_id = $1::uuid AND assignment.booking_participant_id = $2::uuid ' +
          'AND assignment.assigned_at <= cancellation.requested_at ' +
          'AND (assignment.released_at IS NULL OR assignment.released_at > cancellation.requested_at) FOR UPDATE OF assignment',
        bookingId,
        participant.id,
        cancellation.id,
      );
      if (assignments.length !== 1)
        throw new ConflictException({ code: 'REFUND_DEPARTURE_ASSIGNMENT_AMBIGUOUS_OR_MISSING' });
      const assignment = assignments[0]!;
      if (assignment.departure_id !== preflightDepartureId) {
        throw new ConflictException({ code: 'REFUND_DEPARTURE_ASSIGNMENT_CHANGED_RETRY' });
      }

      const policySnapshots = await tx.$queryRawUnsafe<PolicySnapshotRow[]>(
        'SELECT refund_policy_id::text AS refund_policy_id, policy_version_snapshot, rules_snapshot ' +
          'FROM booking_refund_policy_snapshots WHERE booking_id = $1::uuid FOR SHARE',
        bookingId,
      );
      const policySnapshot = policySnapshots[0];
      if (!policySnapshot?.refund_policy_id) {
        throw new UnprocessableEntityException({ code: 'REFUND_POLICY_SNAPSHOT_MISSING' });
      }
      let policyRules: RefundPolicyRuleInput[];
      try {
        policyRules = normalizePolicyRules(policySnapshot.rules_snapshot);
      } catch {
        throw new UnprocessableEntityException({ code: 'REFUND_POLICY_SNAPSHOT_INVALID' });
      }

      const obligations = await tx.$queryRawUnsafe<Array<{ id: string }>>(
        'SELECT id::text AS id FROM payment_obligations WHERE booking_id = $1::uuid FOR UPDATE',
        bookingId,
      );
      const obligation = obligations[0];
      if (!obligation) throw new ConflictException({ code: 'PAYMENT_OBLIGATION_NOT_FOUND' });

      // Financial lock order: PaymentObligation → PaymentTransaction UUID →
      // allocation UUID → Refund UUID → source-row UUID → adjustment UUID.
      // Booking/Departure are already locked before entering this sequence.
      await tx.$queryRawUnsafe(
        'SELECT pt.id FROM payment_transactions pt ' +
          'JOIN payment_transaction_participant_allocations allocation ' +
          'ON allocation.payment_transaction_id = pt.id ' +
          'WHERE pt.booking_id = $1::uuid AND allocation.booking_participant_id = $2::uuid ' +
          'ORDER BY pt.id FOR UPDATE OF pt',
        bookingId,
        participant.id,
      );
      await tx.$queryRawUnsafe(
        'SELECT allocation.id FROM payment_transaction_participant_allocations allocation ' +
          'WHERE allocation.booking_id = $1::uuid AND allocation.booking_participant_id = $2::uuid ' +
          'ORDER BY allocation.id FOR UPDATE',
        bookingId,
        participant.id,
      );
      const refundRows = await tx.$queryRawUnsafe<
        Array<{
          id: string;
          status: string;
          booking_cancellation_request_id: string | null;
        }>
      >(
        'SELECT id::text AS id, status, booking_cancellation_request_id::text AS booking_cancellation_request_id ' +
          'FROM refunds WHERE booking_participant_id = $1::uuid ORDER BY id FOR UPDATE',
        participant.id,
      );
      await tx.$queryRawUnsafe(
        'SELECT source.id FROM refund_payment_transaction_sources source ' +
          'JOIN refunds refund_row ON refund_row.id = source.refund_id ' +
          'WHERE refund_row.booking_participant_id = $1::uuid ORDER BY source.id FOR UPDATE OF source',
        participant.id,
      );
      await tx.$queryRawUnsafe(
        'SELECT adjustment.id FROM payment_allocation_adjustments adjustment ' +
          'JOIN payment_transaction_participant_allocations allocation ON allocation.id = adjustment.allocation_id ' +
          'WHERE allocation.booking_id = $1::uuid AND allocation.booking_participant_id = $2::uuid ' +
          'ORDER BY adjustment.id FOR UPDATE OF adjustment',
        bookingId,
        participant.id,
      );
      if (refundRows.some((row) => row.booking_cancellation_request_id === cancellation.id)) {
        throw new ConflictException({ code: 'REFUND_ALREADY_CREATED_FOR_CANCELLATION' });
      }
      if (refundRows.some((row) => ACTIVE_REFUND_STATUSES.includes(row.status))) {
        throw new ConflictException({ code: 'REFUND_ALREADY_RESERVED_FOR_PARTICIPANT' });
      }

      const paidRows = await tx.$queryRawUnsafe<Array<{ paid_share_amount: string }>>(
        'SELECT COALESCE(SUM(allocation.allocated_amount + COALESCE(adjustments.net_delta, 0)), 0)::numeric(14,2)::text AS paid_share_amount ' +
          'FROM payment_transaction_participant_allocations allocation ' +
          'LEFT JOIN LATERAL (SELECT SUM(amount_delta) AS net_delta FROM payment_allocation_adjustments ' +
          'WHERE allocation_id = allocation.id) adjustments ON TRUE ' +
          'WHERE allocation.booking_id = $1::uuid AND allocation.booking_participant_id = $2::uuid',
        bookingId,
        participant.id,
      );
      const paidShareAmount = paidRows[0]?.paid_share_amount ?? '0.00';
      if (moneyToMinorUnits(paidShareAmount) <= 0n) {
        throw new UnprocessableEntityException({
          code: 'REFUND_NO_RECOGNIZED_PARTICIPANT_PAYMENT',
        });
      }

      const sourceRows = await tx.$queryRawUnsafe<
        Array<{
          payment_transaction_id: string;
          transaction_reference: string;
          received_at: Date;
          net_allocated_amount: string;
          reserved_amount: string;
        }>
      >(
        'SELECT pt.id::text AS payment_transaction_id, pt.transaction_reference, pt.received_at, ' +
          '(allocation.allocated_amount + COALESCE(adjustments.net_delta, 0))::numeric(14,2)::text AS net_allocated_amount, ' +
          'COALESCE(reservations.reserved_amount, 0)::numeric(14,2)::text AS reserved_amount ' +
          'FROM payment_transactions pt ' +
          'JOIN payment_transaction_participant_allocations allocation ' +
          'ON allocation.payment_transaction_id = pt.id ' +
          'LEFT JOIN LATERAL (SELECT SUM(amount_delta) AS net_delta FROM payment_allocation_adjustments ' +
          'WHERE allocation_id = allocation.id) adjustments ON TRUE ' +
          'LEFT JOIN LATERAL (SELECT SUM(source.source_amount) AS reserved_amount ' +
          'FROM refund_payment_transaction_sources source JOIN refunds reserved_refund ON reserved_refund.id = source.refund_id ' +
          'WHERE source.payment_transaction_id = pt.id AND reserved_refund.booking_participant_id = $2::uuid ' +
          'AND reserved_refund.status = ANY($3::varchar[])) reservations ON TRUE ' +
          'WHERE pt.booking_id = $1::uuid AND allocation.booking_id = $1::uuid ' +
          'AND allocation.booking_participant_id = $2::uuid AND allocation.currency = $4::char(3) ' +
          'ORDER BY pt.received_at ASC, pt.id ASC',
        bookingId,
        participant.id,
        ACTIVE_REFUND_STATUSES,
        booking.currency,
      );
      const candidates: SourceRow[] = sourceRows.map((row) => ({
        paymentTransactionId: row.payment_transaction_id,
        transactionReference: row.transaction_reference,
        receivedAt: row.received_at,
        netAllocatedAmount: row.net_allocated_amount,
        reservedAmount: row.reserved_amount,
      }));

      const cancellationEffectiveAt = cancellation.requested_at;
      let daysBeforeDeparture: number;
      try {
        daysBeforeDeparture = calculateDaysBeforeDeparture(
          assignment.starts_at,
          cancellationEffectiveAt,
          POLICY_TIME_ZONE,
        );
      } catch {
        throw new UnprocessableEntityException({ code: 'REFUND_CANCELLATION_TIME_INVALID' });
      }
      let rule: RefundPolicyRuleInput;
      try {
        rule = selectRefundPolicyRule(daysBeforeDeparture, policyRules);
      } catch {
        throw new UnprocessableEntityException({ code: 'REFUND_POLICY_RULE_NOT_UNIQUE' });
      }
      const eligibleAmount = calculateEligibleRefundAmount(paidShareAmount, rule.refundPercentage);
      if (moneyToMinorUnits(eligibleAmount) <= 0n) {
        throw new UnprocessableEntityException({ code: 'REFUND_NOT_ELIGIBLE' });
      }

      let allocations: RefundSourceAllocation[];
      try {
        allocations = allocateRefundSourcesFifo(eligibleAmount, candidates);
      } catch (error) {
        if (error instanceof Error && error.message === 'REFUND_SOURCE_BALANCE_INSUFFICIENT') {
          throw new ConflictException({ code: 'REFUND_SOURCE_BALANCE_INSUFFICIENT' });
        }
        throw new UnprocessableEntityException({ code: 'REFUND_SOURCE_ALLOCATION_INVALID' });
      }

      const snapshotRows = await tx.$queryRawUnsafe<Array<{ id: string }>>(
        'INSERT INTO refund_policy_calculation_snapshots (' +
          'refund_policy_id, refund_policy_version, booking_id, booking_participant_id, departure_id, ' +
          'departure_at, cancellation_effective_at, policy_timezone, days_before_departure, ' +
          'refund_percentage, paid_share_amount, eligible_amount, currency' +
          ') VALUES ($1::uuid, $2::integer, $3::uuid, $4::uuid, $5::uuid, $6::timestamptz, $7::timestamptz, ' +
          '$8, $9::integer, $10::numeric, $11::numeric, $12::numeric, $13) RETURNING id::text AS id',
        policySnapshot.refund_policy_id,
        policySnapshot.policy_version_snapshot,
        bookingId,
        participant.id,
        assignment.departure_id,
        assignment.starts_at,
        cancellationEffectiveAt,
        POLICY_TIME_ZONE,
        daysBeforeDeparture,
        rule.refundPercentage,
        paidShareAmount,
        eligibleAmount,
        booking.currency,
      );
      const policyCalculationSnapshotId = snapshotRows[0]?.id;
      if (!policyCalculationSnapshotId)
        throw new Error('REFUND_POLICY_CALCULATION_SNAPSHOT_CREATE_FAILED');

      const refundId = randomUUID();
      await tx.$executeRawUnsafe(
        'INSERT INTO refunds (' +
          'id, booking_id, booking_participant_id, payment_obligation_id, refund_policy_snapshot_id, ' +
          'booking_cancellation_request_id, requested_by_type, requested_by_user_id, requested_amount, ' +
          'currency, reason, status, requested_at' +
          ') VALUES ($1::uuid, $2::uuid, $3::uuid, $4::uuid, $5::uuid, $6::uuid, ' +
          "'ADMIN', $7::uuid, $8::numeric, $9, $10, 'REQUESTED', clock_timestamp())",
        refundId,
        bookingId,
        participant.id,
        obligation.id,
        policyCalculationSnapshotId,
        cancellation.id,
        actorUserId,
        eligibleAmount,
        booking.currency,
        reason,
      );

      for (const allocation of allocations) {
        const source = candidates.find(
          (candidate) => candidate.paymentTransactionId === allocation.paymentTransactionId,
        );
        if (!source) throw new Error('REFUND_SOURCE_CANDIDATE_MISSING');
        await tx.$executeRawUnsafe(
          'INSERT INTO refund_payment_transaction_sources (' +
            'refund_id, payment_transaction_id, source_amount, currency' +
            ') VALUES ($1::uuid, $2::uuid, $3::numeric, $4)',
          refundId,
          allocation.paymentTransactionId,
          allocation.sourceAmount,
          booking.currency,
        );
      }

      const response = {
        refundId,
        bookingReference: booking.booking_reference,
        participantReference,
        status: 'REQUESTED',
        requestedAmount: eligibleAmount,
        currency: booking.currency.trim(),
        policyTimezone: POLICY_TIME_ZONE,
        daysBeforeDeparture,
        refundPercentage: rule.refundPercentage,
        sourceAllocations: allocations.map((item) => ({
          paymentTransactionReference: candidates.find(
            (candidate) => candidate.paymentTransactionId === item.paymentTransactionId,
          )!.transactionReference,
          sourceAmount: item.sourceAmount,
        })),
      };
      await tx.$executeRawUnsafe(
        'INSERT INTO idempotency_records (scope, idempotency_key, request_hash, response_reference, response_snapshot, expires_at) ' +
          "VALUES ($1, $2, $3, $4::uuid, $5::jsonb, clock_timestamp() + INTERVAL '24 hours')",
        IDEMPOTENCY_SCOPE,
        key,
        requestHash,
        refundId,
        JSON.stringify(response),
      );
      await this.audit.record(tx, {
        actorType: 'HUMAN',
        actorUserId,
        action: 'PARTICIPANT_REFUND_REQUESTED',
        entityType: 'REFUND',
        entityId: refundId,
        outcome: 'SUCCESS',
        requestId: context.requestId,
        ...(context.sourceIp !== undefined ? { sourceIp: context.sourceIp } : {}),
        ...(context.userAgent !== undefined ? { userAgent: context.userAgent } : {}),
        reason,
        metadata: {
          bookingReference: booking.booking_reference,
          participantReference,
          requestedAmount: eligibleAmount,
          currency: booking.currency.trim(),
          daysBeforeDeparture,
          refundPercentage: rule.refundPercentage,
          policyTimezone: POLICY_TIME_ZONE,
          sourceCount: allocations.length,
        },
      });
      await this.outbox.enqueue(tx, {
        deduplicationKey: 'payment.refund.requested:' + refundId,
        eventType: 'payment.refund.requested.v1',
        eventVersion: 1,
        aggregateType: 'REFUND',
        aggregateId: refundId,
        payload: {
          refundId,
          bookingId,
          bookingReference: booking.booking_reference,
          participantReference,
          requestedAmount: eligibleAmount,
          currency: booking.currency.trim(),
        },
      });
      return response;
    });
  }

  private async lockIdempotency(tx: Tx, key: string, requestHash: string) {
    await tx.$queryRawUnsafe<Array<{ locked: number }>>(
      'SELECT 1::integer AS locked FROM (SELECT pg_advisory_xact_lock(hashtextextended($1, 0))) AS advisory_lock',
      IDEMPOTENCY_SCOPE + ':' + key,
    );
    const rows = await tx.$queryRawUnsafe<IdempotencyRow[]>(
      'SELECT request_hash, response_snapshot, expires_at FROM idempotency_records ' +
        'WHERE scope = $1 AND idempotency_key = $2 FOR UPDATE',
      IDEMPOTENCY_SCOPE,
      key,
    );
    if (!rows[0]) return null;
    if (rows[0].request_hash !== requestHash)
      throw new ConflictException({ code: 'IDEMPOTENCY_CONFLICT' });
    if (rows[0].expires_at && rows[0].expires_at <= new Date()) {
      throw new ConflictException({ code: 'IDEMPOTENCY_KEY_EXPIRED' });
    }
    if (!rows[0].response_snapshot)
      throw new ConflictException({ code: 'IDEMPOTENCY_RESPONSE_UNAVAILABLE' });
    return rows[0].response_snapshot;
  }

  private validateIdempotencyKey(value: string | undefined): string {
    if (!value || value.length < 16 || value.length > 128 || !/^[\x21-\x7E]+$/.test(value)) {
      throw new BadRequestException({ code: 'IDEMPOTENCY_KEY_REQUIRED' });
    }
    return value;
  }

  private assertUuid(value: string, code: string): void {
    if (!UUID.test(value)) throw new BadRequestException({ code });
  }

  private hash(value: unknown): string {
    return createHash('sha256').update(JSON.stringify(value)).digest('hex');
  }
}
