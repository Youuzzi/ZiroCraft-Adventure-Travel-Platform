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
import type {
  BookingCancellationRequestFilters,
  CreateBookingCancellationRequestDto,
  ReviewBookingCancellationRequestDto,
} from './cancellation.dto.js';

type Tx = Pick<PrismaService, '$queryRawUnsafe' | '$executeRawUnsafe' | '$executeRaw'>;
type IdempotencyRow = {
  request_hash: string;
  response_snapshot: Record<string, unknown> | null;
  expires_at: Date | null;
};
type ParticipantRow = {
  id: string;
  participant_reference: string;
  status: string;
};
type AssignmentRow = {
  participant_id: string;
  departure_id: string;
  departure_reference: string;
  starts_at: Date;
};

const CREATE_SCOPE = 'admin.booking.cancellation.create';
const REVIEW_SCOPE = 'admin.booking.cancellation.review';
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

@Injectable()
export class BookingCancellationService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
    private readonly outbox: OutboxService,
  ) {}

  async createRequest(
    bookingId: string,
    body: CreateBookingCancellationRequestDto,
    idempotencyKey: string | undefined,
    actorUserId: string,
    context: AuditRequestContext,
  ) {
    this.assertUuid(bookingId, 'BOOKING_ID_INVALID');
    const key = this.validateIdempotencyKey(idempotencyKey);
    if (body.scopeType === 'PARTICIPANT' && !body.participantReference?.trim()) {
      throw new BadRequestException({ code: 'CANCELLATION_PARTICIPANT_REFERENCE_REQUIRED' });
    }
    if (body.scopeType === 'BOOKING' && body.participantReference !== undefined) {
      throw new BadRequestException({ code: 'CANCELLATION_PARTICIPANT_REFERENCE_NOT_ALLOWED' });
    }
    const requestReceivedAt = new Date(body.requestReceivedAt);
    if (!Number.isFinite(requestReceivedAt.getTime()) || requestReceivedAt.getTime() > Date.now()) {
      throw new BadRequestException({ code: 'CANCELLATION_REQUEST_RECEIVED_AT_INVALID' });
    }
    const requestHash = this.hash({
      bookingId,
      body: {
        scopeType: body.scopeType,
        participantReference: body.participantReference?.trim() ?? null,
        requestedByType: body.requestedByType,
        requestReceivedAt: requestReceivedAt.toISOString(),
        reasonCategory: body.reasonCategory?.trim() || null,
        reason: body.reason?.trim() || null,
      },
    });

    return this.prisma.$transaction(async (tx) => {
      const replay = await this.lockIdempotency(tx, key, requestHash);
      if (replay) return replay;

      const bookings = await tx.$queryRawUnsafe<
        Array<{ id: string; booking_reference: string; status: string; created_at: Date }>
      >(
        'SELECT id::text AS id, booking_reference, status, created_at FROM bookings WHERE id = $1::uuid FOR UPDATE',
        bookingId,
      );
      const booking = bookings[0];
      if (!booking) throw new NotFoundException({ code: 'BOOKING_NOT_FOUND' });
      if (booking.status !== 'CONFIRMED') {
        throw new UnprocessableEntityException({ code: 'CANCELLATION_BOOKING_NOT_CONFIRMED' });
      }
      if (requestReceivedAt < booking.created_at) {
        throw new BadRequestException({ code: 'CANCELLATION_REQUEST_RECEIVED_AT_INVALID' });
      }

      const participants = await tx.$queryRawUnsafe<ParticipantRow[]>(
        'SELECT id::text AS id, participant_reference, status FROM booking_participants ' +
          'WHERE booking_id = $1::uuid ORDER BY id FOR UPDATE',
        bookingId,
      );
      const activeParticipants = participants.filter((item) => item.status === 'ACTIVE');
      if (activeParticipants.length === 0) {
        throw new UnprocessableEntityException({ code: 'CANCELLATION_NO_ACTIVE_PARTICIPANTS' });
      }

      let selected: ParticipantRow[];
      if (body.scopeType === 'PARTICIPANT') {
        selected = activeParticipants.filter(
          (item) => item.participant_reference === body.participantReference!.trim(),
        );
        if (selected.length !== 1) {
          throw new UnprocessableEntityException({
            code: 'CANCELLATION_PARTICIPANT_NOT_ACTIVE_ON_BOOKING',
          });
        }
      } else {
        selected = activeParticipants;
      }

      const selectedIds = selected.map((item) => item.id);
      const assignments = await tx.$queryRawUnsafe<AssignmentRow[]>(
        'SELECT assignment.booking_participant_id::text AS participant_id, assignment.departure_id::text AS departure_id, ' +
          'departure.departure_reference, departure.starts_at ' +
          'FROM booking_participant_departure_assignments assignment ' +
          'JOIN departures departure ON departure.id = assignment.departure_id ' +
          'WHERE assignment.booking_id = $1::uuid AND assignment.booking_participant_id = ANY($2::uuid[]) ' +
          "AND assignment.status = 'ACTIVE' ORDER BY assignment.departure_id, assignment.booking_participant_id " +
          'FOR UPDATE OF assignment',
        bookingId,
        selectedIds,
      );
      if (assignments.length !== selected.length) {
        throw new ConflictException({ code: 'CANCELLATION_ACTIVE_ASSIGNMENT_MISSING' });
      }

      const conflicts = await tx.$queryRawUnsafe<Array<{ id: string }>>(
        'SELECT id::text AS id FROM booking_cancellation_requests ' +
          "WHERE booking_id = $1::uuid AND status IN ('SUBMITTED', 'UNDER_REVIEW') " +
          "AND (scope_type = 'BOOKING' OR $2 = 'BOOKING' OR participant_id = ANY($3::uuid[])) LIMIT 1",
        bookingId,
        body.scopeType,
        selectedIds,
      );
      if (conflicts.length > 0)
        throw new ConflictException({ code: 'CANCELLATION_REQUEST_ALREADY_ACTIVE' });

      const requestId = randomUUID();
      const snapshot = {
        version: 1,
        state: 'PENDING_REVIEW',
        scopeType: body.scopeType,
        bookingReference: booking.booking_reference,
        participantReferences: selected.map((item) => item.participant_reference),
        departures: assignments.map((item) => ({
          participantReference: selected.find(
            (participant) => participant.id === item.participant_id,
          )!.participant_reference,
          departureId: item.departure_id,
          departureReference: item.departure_reference,
          startsAt: item.starts_at.toISOString(),
        })),
        requestReceivedAt: requestReceivedAt.toISOString(),
        policy: 'NOT_EVALUATED_UNTIL_ADMIN_REVIEW',
      };
      const rows = await tx.$queryRawUnsafe<Array<{ requested_at: Date }>>(
        'INSERT INTO booking_cancellation_requests (' +
          'id, booking_id, scope_type, participant_id, requested_by_type, requested_by_user_id, ' +
          'reason_category, reason, status, requested_at, policy_evaluation_snapshot' +
          ") VALUES ($1::uuid, $2::uuid, $3, $4::uuid, $5, $6::uuid, $7, $8, 'SUBMITTED', $9::timestamptz, $10::jsonb) " +
          'RETURNING requested_at',
        requestId,
        bookingId,
        body.scopeType,
        body.scopeType === 'PARTICIPANT' ? selected[0]!.id : null,
        body.requestedByType,
        null,
        body.reasonCategory?.trim() || null,
        body.reason?.trim() || null,
        requestReceivedAt,
        JSON.stringify(snapshot),
      );
      if (!rows[0]) throw new Error('CANCELLATION_REQUEST_CREATE_FAILED');

      const response = {
        cancellationRequestId: requestId,
        bookingReference: booking.booking_reference,
        scopeType: body.scopeType,
        participantReference:
          body.scopeType === 'PARTICIPANT' ? selected[0]!.participant_reference : null,
        status: 'SUBMITTED',
        requestedAt: rows[0].requested_at.toISOString(),
      };
      await tx.$executeRawUnsafe(
        'INSERT INTO idempotency_records (scope, idempotency_key, request_hash, response_reference, response_snapshot, expires_at) ' +
          "VALUES ($1, $2, $3, $4::uuid, $5::jsonb, clock_timestamp() + INTERVAL '24 hours')",
        CREATE_SCOPE,
        key,
        requestHash,
        requestId,
        JSON.stringify(response),
      );
      await this.audit.record(tx, {
        actorType: 'HUMAN',
        actorUserId,
        action: 'BOOKING_CANCELLATION_REQUEST_SUBMITTED',
        entityType: 'BOOKING_CANCELLATION_REQUEST',
        entityId: requestId,
        outcome: 'SUCCESS',
        requestId: context.requestId,
        ...(context.sourceIp !== undefined ? { sourceIp: context.sourceIp } : {}),
        ...(context.userAgent !== undefined ? { userAgent: context.userAgent } : {}),
        ...(body.reason?.trim() ? { reason: body.reason.trim() } : {}),
        metadata: {
          bookingReference: booking.booking_reference,
          scopeType: body.scopeType,
          participantCount: selected.length,
          reasonCategory: body.reasonCategory?.trim() || null,
        },
      });
      await this.outbox.enqueue(tx, {
        deduplicationKey: 'booking.cancellation.request.submitted:' + requestId,
        eventType: 'booking.cancellation.request.submitted.v1',
        eventVersion: 1,
        aggregateType: 'BOOKING_CANCELLATION_REQUEST',
        aggregateId: requestId,
        payload: {
          bookingId,
          bookingReference: booking.booking_reference,
          cancellationRequestId: requestId,
          scopeType: body.scopeType,
          participantCount: selected.length,
        },
      });
      return response;
    });
  }

  async reviewRequest(
    bookingId: string,
    requestId: string,
    body: ReviewBookingCancellationRequestDto,
    idempotencyKey: string | undefined,
    actorUserId: string,
    context: AuditRequestContext,
  ) {
    this.assertUuid(bookingId, 'BOOKING_ID_INVALID');
    this.assertUuid(requestId, 'CANCELLATION_REQUEST_ID_INVALID');
    const key = this.validateIdempotencyKey(idempotencyKey);
    const decisionReason = body.decisionReason.trim();
    if (body.decision === 'APPROVED') {
      throw new UnprocessableEntityException({
        code: 'CANCELLATION_APPROVAL_BLOCKED_REFUND_WORKFLOW_NOT_READY',
      });
    }
    const requestHash = this.hash({
      bookingId,
      requestId,
      decision: body.decision,
      decisionReason,
    });

    return this.prisma.$transaction(async (tx) => {
      const replay = await this.lockIdempotency(tx, key, requestHash, REVIEW_SCOPE);
      if (replay) return replay;

      const bookings = await tx.$queryRawUnsafe<Array<{ id: string; booking_reference: string }>>(
        'SELECT id::text AS id, booking_reference FROM bookings WHERE id = $1::uuid FOR UPDATE',
        bookingId,
      );
      const booking = bookings[0];
      if (!booking) throw new NotFoundException({ code: 'BOOKING_NOT_FOUND' });

      const requests = await tx.$queryRawUnsafe<
        Array<{
          id: string;
          status: string;
          scope_type: string;
          participant_id: string | null;
          policy_evaluation_snapshot: Record<string, unknown>;
        }>
      >(
        'SELECT id::text AS id, status, scope_type, participant_id::text AS participant_id, policy_evaluation_snapshot ' +
          'FROM booking_cancellation_requests WHERE id = $1::uuid AND booking_id = $2::uuid FOR UPDATE',
        requestId,
        bookingId,
      );
      const cancellationRequest = requests[0];
      if (!cancellationRequest)
        throw new NotFoundException({ code: 'CANCELLATION_REQUEST_NOT_FOUND' });
      if (!['SUBMITTED', 'UNDER_REVIEW'].includes(cancellationRequest.status)) {
        throw new ConflictException({ code: 'CANCELLATION_REQUEST_NOT_REVIEWABLE' });
      }

      const decisionSnapshot = {
        version: 1,
        state: 'REJECTED',
        decision: 'REJECTED',
        policy: 'NOT_EVALUATED_FOR_REJECTION',
      };
      const policyEvaluationSnapshot = {
        ...cancellationRequest.policy_evaluation_snapshot,
        ...decisionSnapshot,
      };
      const updated = await tx.$queryRawUnsafe<Array<{ reviewed_at: Date }>>(
        "UPDATE booking_cancellation_requests SET status = 'REJECTED', reviewed_by_user_id = $3::uuid, " +
          'reviewed_at = clock_timestamp(), decision_reason = $4, ' +
          'policy_evaluation_snapshot = policy_evaluation_snapshot || $5::jsonb, updated_at = clock_timestamp() ' +
          "WHERE id = $1::uuid AND booking_id = $2::uuid AND status IN ('SUBMITTED', 'UNDER_REVIEW') " +
          'RETURNING reviewed_at',
        requestId,
        bookingId,
        actorUserId,
        decisionReason,
        JSON.stringify(decisionSnapshot),
      );
      if (!updated[0]) throw new ConflictException({ code: 'CANCELLATION_REQUEST_NOT_REVIEWABLE' });

      const response = {
        cancellationRequestId: requestId,
        bookingReference: booking.booking_reference,
        scopeType: cancellationRequest.scope_type,
        status: 'REJECTED',
        decision: 'REJECTED',
        reviewedAt: updated[0].reviewed_at.toISOString(),
        decisionReason,
        policyEvaluationSnapshot,
      };
      await tx.$executeRawUnsafe(
        'INSERT INTO idempotency_records (scope, idempotency_key, request_hash, response_reference, response_snapshot, expires_at) ' +
          "VALUES ($1, $2, $3, $4::uuid, $5::jsonb, clock_timestamp() + INTERVAL '24 hours')",
        REVIEW_SCOPE,
        key,
        requestHash,
        requestId,
        JSON.stringify(response),
      );
      await this.audit.record(tx, {
        actorType: 'HUMAN',
        actorUserId,
        action: 'BOOKING_CANCELLATION_REQUEST_REJECTED',
        entityType: 'BOOKING_CANCELLATION_REQUEST',
        entityId: requestId,
        outcome: 'SUCCESS',
        requestId: context.requestId,
        ...(context.sourceIp !== undefined ? { sourceIp: context.sourceIp } : {}),
        ...(context.userAgent !== undefined ? { userAgent: context.userAgent } : {}),
        reason: decisionReason,
        metadata: {
          bookingReference: booking.booking_reference,
          scopeType: cancellationRequest.scope_type,
          participantId: cancellationRequest.participant_id,
        },
      });
      await this.outbox.enqueue(tx, {
        deduplicationKey: 'booking.cancellation.request.rejected:' + requestId,
        eventType: 'booking.cancellation.request.rejected.v1',
        eventVersion: 1,
        aggregateType: 'BOOKING_CANCELLATION_REQUEST',
        aggregateId: requestId,
        payload: {
          bookingId,
          bookingReference: booking.booking_reference,
          cancellationRequestId: requestId,
          scopeType: cancellationRequest.scope_type,
          decision: 'REJECTED',
        },
      });
      return response;
    });
  }

  async listRequests(bookingId: string, filters: BookingCancellationRequestFilters) {
    this.assertUuid(bookingId, 'BOOKING_ID_INVALID');
    if (
      filters.scopeType !== undefined &&
      !['BOOKING', 'PARTICIPANT'].includes(filters.scopeType)
    ) {
      throw new BadRequestException({ code: 'CANCELLATION_SCOPE_INVALID' });
    }
    const participantReference = filters.participantReference?.trim() || null;
    if (participantReference !== null && participantReference.length > 40) {
      throw new BadRequestException({ code: 'CANCELLATION_PARTICIPANT_REFERENCE_INVALID' });
    }
    const bookings = await this.prisma.$queryRawUnsafe<Array<{ id: string }>>(
      'SELECT id::text AS id FROM bookings WHERE id = $1::uuid',
      bookingId,
    );
    if (!bookings[0]) throw new NotFoundException({ code: 'BOOKING_NOT_FOUND' });
    const rows = await this.prisma.$queryRawUnsafe<
      Array<{
        id: string;
        scope_type: string;
        participant_reference: string | null;
        requested_by_type: string;
        reason_category: string | null;
        reason: string | null;
        status: string;
        requested_at: Date;
        reviewed_at: Date | null;
        decision_reason: string | null;
        policy_evaluation_snapshot: unknown;
      }>
    >(
      'SELECT request.id::text AS id, request.scope_type, participant.participant_reference, ' +
        'request.requested_by_type, request.reason_category, request.reason, request.status, ' +
        'request.requested_at, request.reviewed_at, request.decision_reason, request.policy_evaluation_snapshot ' +
        'FROM booking_cancellation_requests request ' +
        'LEFT JOIN booking_participants participant ON participant.id = request.participant_id ' +
        'AND participant.booking_id = request.booking_id ' +
        'WHERE request.booking_id = $1::uuid ' +
        'AND ($2::varchar IS NULL OR request.scope_type = $2) ' +
        'AND ($3::varchar IS NULL OR participant.participant_reference = $3) ' +
        'ORDER BY request.requested_at DESC, request.id DESC',
      bookingId,
      filters.scopeType ?? null,
      participantReference,
    );
    return {
      data: rows.map((row) => ({
        cancellationRequestId: row.id,
        scopeType: row.scope_type,
        participantReference: row.participant_reference,
        requestedByType: row.requested_by_type,
        reasonCategory: row.reason_category,
        reason: row.reason,
        status: row.status,
        requestedAt: row.requested_at.toISOString(),
        reviewedAt: row.reviewed_at?.toISOString() ?? null,
        decisionReason: row.decision_reason,
        policyEvaluationSnapshot: row.policy_evaluation_snapshot,
      })),
      meta: { total: rows.length },
    };
  }

  private async lockIdempotency(tx: Tx, key: string, requestHash: string, scope = CREATE_SCOPE) {
    await tx.$queryRawUnsafe<Array<{ locked: number }>>(
      'SELECT 1::integer AS locked FROM (SELECT pg_advisory_xact_lock(hashtextextended($1, 0))) AS advisory_lock',
      scope + ':' + key,
    );
    const rows = await tx.$queryRawUnsafe<IdempotencyRow[]>(
      'SELECT request_hash, response_snapshot, expires_at FROM idempotency_records ' +
        'WHERE scope = $1 AND idempotency_key = $2 FOR UPDATE',
      scope,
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
