import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { createHash, randomUUID } from 'node:crypto';
import type { PrismaService } from '@zirocraft/database';
import type { AuditRequestContext } from '../../common/request-context.js';
import { AuditService } from '../identity-access/audit/audit.service.js';
import { OutboxService } from '../outbox/outbox.service.js';
import { CapacityAllocationService } from './capacity-allocation.service.js';
import type { CancelDepartureDto } from './departure-cancellation.dto.js';

type IdempotencyRow = {
  request_hash: string;
  response_snapshot: Record<string, unknown> | null;
  expires_at: Date | null;
};
type DepartureRow = {
  id: string;
  departure_reference: string;
  status: string;
  updated_at: Date;
};
type ParticipantAssignmentRow = {
  booking_id: string;
  booking_reference: string;
  participant_id: string;
  participant_reference: string;
  participant_status: string;
  assignment_id: string;
  assignment_status: string;
  membership_active: boolean;
};

const CANCEL_SCOPE = 'admin.scheduling.departure.cancel';
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

@Injectable()
export class DepartureCancellationService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly capacity: CapacityAllocationService,
    private readonly audit: AuditService,
    private readonly outbox: OutboxService,
  ) {}

  async getCancellation(departureId: string) {
    if (!UUID.test(departureId)) throw new BadRequestException({ code: 'DEPARTURE_ID_INVALID' });
    const events = await this.prisma.$queryRawUnsafe<
      Array<{
        id: string;
        event_reference: string;
        departure_id: string;
        departure_reference: string;
        reason_category: string;
        reason: string;
        status: string;
        cancelled_at: Date | null;
      }>
    >(
      'SELECT event.id::text AS id, event.event_reference, departure.id::text AS departure_id, ' +
        'departure.departure_reference, event.reason_category, event.reason, event.status, event.cancelled_at ' +
        'FROM departure_cancellation_events event JOIN departures departure ON departure.id = event.departure_id ' +
        'WHERE event.departure_id = $1::uuid',
      departureId,
    );
    const event = events[0];
    if (!event) throw new NotFoundException({ code: 'DEPARTURE_CANCELLATION_NOT_FOUND' });
    const remedies = await this.prisma.$queryRawUnsafe<
      Array<{
        id: string;
        participant_reference: string;
        booking_reference: string;
        participant_status: string;
        eligibility_status: string;
        status: string;
        remedy_choice: string | null;
        target_departure_id: string | null;
        target_departure_reference: string | null;
        target_starts_at: Date | null;
        participant_response: string | null;
        response_recorded_at: Date | null;
        updated_at: Date;
      }>
    >(
      'SELECT remedy.id::text AS id, participant.participant_reference, booking.booking_reference, participant.status AS participant_status, ' +
        'remedy.eligibility_status, remedy.status, remedy.remedy_choice, target.id::text AS target_departure_id, target.departure_reference AS target_departure_reference, ' +
        'target.starts_at AS target_starts_at, remedy.participant_response, remedy.response_recorded_at, remedy.updated_at ' +
        'FROM departure_cancellation_participant_remedies remedy ' +
        'JOIN booking_participants participant ON participant.id = remedy.booking_participant_id AND participant.booking_id = remedy.booking_id ' +
        'JOIN bookings booking ON booking.id = remedy.booking_id ' +
        'LEFT JOIN departures target ON target.id = remedy.target_departure_id ' +
        'WHERE remedy.departure_cancellation_event_id = $1::uuid ' +
        'ORDER BY booking.booking_reference, participant.participant_reference',
      event.id,
    );
    return {
      event: {
        eventId: event.id,
        eventReference: event.event_reference,
        departureId: event.departure_id,
        departureReference: event.departure_reference,
        reasonCategory: event.reason_category,
        reason: event.reason,
        status: event.status,
        cancelledAt: event.cancelled_at?.toISOString() ?? null,
      },
      remedies: remedies.map((remedy) => ({
        remedyId: remedy.id,
        participantReference: remedy.participant_reference,
        bookingReference: remedy.booking_reference,
        participantStatus: remedy.participant_status,
        eligibilityStatus: remedy.eligibility_status,
        status: remedy.status,
        remedyChoice: remedy.remedy_choice,
        targetDepartureId: remedy.target_departure_id,
        targetDepartureReference: remedy.target_departure_reference,
        targetStartsAt: remedy.target_starts_at?.toISOString() ?? null,
        participantResponse: remedy.participant_response,
        responseRecordedAt: remedy.response_recorded_at?.toISOString() ?? null,
        updatedAt: remedy.updated_at.toISOString(),
      })),
    };
  }

  async cancelDeparture(
    departureId: string,
    input: CancelDepartureDto,
    idempotencyKey: string | undefined,
    actorUserId: string,
    context: AuditRequestContext,
  ) {
    if (!UUID.test(departureId)) throw new BadRequestException({ code: 'DEPARTURE_ID_INVALID' });
    const key = idempotencyKey?.trim() ?? '';
    if (key.length < 16 || key.length > 128 || !/^[\x21-\x7E]+$/.test(key)) {
      throw new BadRequestException({ code: 'IDEMPOTENCY_KEY_REQUIRED' });
    }
    const reasonCategory = input.reasonCategory.trim().toUpperCase();
    const reason = input.reason.trim();
    const expectedUpdatedAt = new Date(input.expectedUpdatedAt);
    if (
      !/^[A-Z][A-Z0-9_]{1,39}$/.test(reasonCategory) ||
      reason.length < 8 ||
      reason.length > 500 ||
      !Number.isFinite(expectedUpdatedAt.getTime())
    ) {
      throw new BadRequestException({ code: 'DEPARTURE_CANCELLATION_INVALID' });
    }
    const requestHash = createHash('sha256')
      .update(
        JSON.stringify({
          departureId,
          reasonCategory,
          reason,
          expectedUpdatedAt: expectedUpdatedAt.toISOString(),
        }),
      )
      .digest('hex');

    return this.prisma.$transaction(async (tx) => {
      const scope = `${CANCEL_SCOPE}:${actorUserId}`;
      await tx.$queryRawUnsafe(
        'SELECT pg_advisory_xact_lock(hashtextextended($1, 0))',
        `${scope}:${key}`,
      );
      const previous = await tx.$queryRawUnsafe<IdempotencyRow[]>(
        'SELECT request_hash, response_snapshot, expires_at FROM idempotency_records ' +
          'WHERE scope = $1 AND idempotency_key = $2 FOR UPDATE',
        scope,
        key,
      );
      if (previous[0]) {
        if (previous[0].request_hash !== requestHash)
          throw new ConflictException({ code: 'IDEMPOTENCY_CONFLICT' });
        if (previous[0].expires_at && previous[0].expires_at <= new Date())
          throw new ConflictException({ code: 'IDEMPOTENCY_KEY_EXPIRED' });
        if (!previous[0].response_snapshot)
          throw new ConflictException({ code: 'IDEMPOTENCY_RESULT_UNAVAILABLE' });
        return previous[0].response_snapshot;
      }

      const departures = await tx.$queryRawUnsafe<DepartureRow[]>(
        'SELECT id::text AS id, departure_reference, status, updated_at FROM departures ' +
          'WHERE id = $1::uuid FOR UPDATE',
        departureId,
      );
      const departure = departures[0];
      if (!departure) throw new NotFoundException({ code: 'DEPARTURE_NOT_FOUND' });
      if (departure.status !== 'PUBLISHED')
        throw new ConflictException({ code: 'DEPARTURE_NOT_CANCELLABLE' });
      if (departure.updated_at.getTime() !== expectedUpdatedAt.getTime())
        throw new ConflictException({ code: 'DEPARTURE_VERSION_CONFLICT' });
      const existingEvent = await tx.$queryRawUnsafe<Array<{ id: string }>>(
        'SELECT id::text AS id FROM departure_cancellation_events WHERE departure_id = $1::uuid',
        departureId,
      );
      if (existingEvent[0]) throw new ConflictException({ code: 'DEPARTURE_ALREADY_CANCELLED' });

      const participants = await tx.$queryRawUnsafe<ParticipantAssignmentRow[]>(
        'SELECT booking.id::text AS booking_id, booking.booking_reference, participant.id::text AS participant_id, ' +
          'participant.participant_reference, participant.status AS participant_status, assignment.id::text AS assignment_id, ' +
          'assignment.status AS assignment_status, EXISTS (' +
          'SELECT 1 FROM capacity_allocation_participants membership ' +
          'JOIN capacity_allocations allocation ON allocation.id = membership.capacity_allocation_id ' +
          "WHERE membership.assignment_id = assignment.id AND membership.booking_participant_id = participant.id AND membership.status = 'ACTIVE' " +
          "AND allocation.status = 'ACTIVE' AND allocation.departure_id = assignment.departure_id) AS membership_active " +
          'FROM booking_participants participant JOIN bookings booking ON booking.id = participant.booking_id ' +
          'JOIN booking_participant_departure_assignments assignment ON assignment.id = (' +
          'SELECT candidate.id FROM booking_participant_departure_assignments candidate ' +
          'WHERE candidate.booking_participant_id = participant.id AND candidate.booking_id = participant.booking_id ' +
          'ORDER BY candidate.assignment_sequence DESC LIMIT 1) ' +
          'WHERE assignment.departure_id = $1::uuid AND (' +
          "(participant.status = 'ACTIVE' AND assignment.status = 'ACTIVE') OR participant.status IN ('CANCELLED', 'FORFEITED')) " +
          'ORDER BY booking.id, participant.id FOR UPDATE OF booking, participant, assignment',
        departureId,
      );
      if (
        participants.some(
          (row) =>
            row.participant_status === 'ACTIVE' &&
            (!row.membership_active || row.assignment_status !== 'ACTIVE'),
        )
      ) {
        throw new ConflictException({ code: 'DEPARTURE_PARTICIPANT_CAPACITY_INVARIANT_VIOLATION' });
      }

      const cancellationEventId = randomUUID();
      const eventReference = `DCE-${cancellationEventId.replaceAll('-', '').slice(0, 24).toUpperCase()}`;
      const eventRows = await tx.$queryRawUnsafe<Array<{ cancelled_at: Date }>>(
        'INSERT INTO departure_cancellation_events ' +
          '(id, departure_id, event_reference, reason_category, reason, status, cancelled_at, cancelled_by_user_id, created_at) ' +
          "VALUES ($1::uuid, $2::uuid, $3, $4, $5, 'OPEN', clock_timestamp(), $6::uuid, clock_timestamp()) RETURNING cancelled_at",
        cancellationEventId,
        departureId,
        eventReference,
        reasonCategory,
        reason,
        actorUserId,
      );
      const event = eventRows[0];
      if (!event) throw new Error('DEPARTURE_CANCELLATION_EVENT_CREATE_FAILED');
      const cancelled = await tx.$queryRawUnsafe<Array<{ updated_at: Date }>>(
        "UPDATE departures SET status = 'CANCELLED', updated_at = clock_timestamp() " +
          "WHERE id = $1::uuid AND status = 'PUBLISHED' RETURNING updated_at",
        departureId,
      );
      if (!cancelled[0]) throw new ConflictException({ code: 'DEPARTURE_VERSION_CONFLICT' });

      const remedies: Array<Record<string, unknown>> = [];
      for (const participant of participants) {
        const eligibilityStatus =
          participant.participant_status === 'ACTIVE'
            ? 'ELIGIBLE'
            : participant.participant_status === 'FORFEITED'
              ? 'INELIGIBLE'
              : 'REVIEW_REQUIRED';
        const status = eligibilityStatus === 'ELIGIBLE' ? 'PENDING' : eligibilityStatus;
        const remedyId = randomUUID();
        await tx.$executeRawUnsafe(
          'INSERT INTO departure_cancellation_participant_remedies ' +
            '(id, departure_cancellation_event_id, booking_id, booking_participant_id, source_assignment_id, eligibility_status, status) ' +
            'VALUES ($1::uuid, $2::uuid, $3::uuid, $4::uuid, $5::uuid, $6, $7)',
          remedyId,
          cancellationEventId,
          participant.booking_id,
          participant.participant_id,
          participant.assignment_id,
          eligibilityStatus,
          status,
        );
        remedies.push({
          remedyId,
          participantReference: participant.participant_reference,
          bookingReference: participant.booking_reference,
          eligibilityStatus,
          status,
        });
      }

      const activeAllocations = await tx.$queryRawUnsafe<
        Array<{ booking_id: string; allocation_sequence: number }>
      >(
        'SELECT booking_id::text AS booking_id, allocation_sequence FROM capacity_allocations ' +
          "WHERE departure_id = $1::uuid AND status = 'ACTIVE' ORDER BY booking_id FOR UPDATE",
        departureId,
      );
      for (const allocation of activeAllocations) {
        await this.capacity.release(tx as never, {
          departureId,
          bookingId: allocation.booking_id,
          allocationSequence: allocation.allocation_sequence,
        });
      }

      let eventStatus = 'OPEN';
      if (remedies.every((remedy) => remedy['status'] === 'INELIGIBLE')) {
        await tx.$executeRawUnsafe(
          "UPDATE departure_cancellation_events SET status = 'RESOLVED' WHERE id = $1::uuid AND status = 'OPEN'",
          cancellationEventId,
        );
        eventStatus = 'RESOLVED';
      }

      const response = {
        eventId: cancellationEventId,
        eventReference,
        departureId,
        departureReference: departure.departure_reference,
        status: eventStatus,
        cancelledAt: event.cancelled_at.toISOString(),
        participantCount: remedies.length,
        remedies,
      };
      await this.audit.record(tx, {
        actorType: 'HUMAN',
        actorUserId,
        action: 'DEPARTURE_OPERATOR_CANCELLED',
        entityType: 'DEPARTURE_CANCELLATION_EVENT',
        entityId: cancellationEventId,
        outcome: 'SUCCESS',
        requestId: context.requestId,
        ...(context.sourceIp !== undefined ? { sourceIp: context.sourceIp } : {}),
        ...(context.userAgent !== undefined ? { userAgent: context.userAgent } : {}),
        reason,
        metadata: {
          eventReference,
          departureReference: departure.departure_reference,
          reasonCategory,
          participantCount: remedies.length,
          eventStatus,
          eligibilityCounts: remedies.reduce<Record<string, number>>((counts, item) => {
            const status = String(item['eligibilityStatus']);
            counts[status] = (counts[status] ?? 0) + 1;
            return counts;
          }, {}),
        },
        beforeData: {
          departureStatus: departure.status,
          updatedAt: departure.updated_at.toISOString(),
        },
        afterData: { departureStatus: 'CANCELLED', eventReference },
      });
      await this.outbox.enqueue(tx, {
        deduplicationKey: `departure.operator-cancelled:${cancellationEventId}`,
        eventType: 'departure.operator-cancelled.v1',
        eventVersion: 1,
        aggregateType: 'DEPARTURE_CANCELLATION_EVENT',
        aggregateId: cancellationEventId,
        payload: { departureId, departureReference: departure.departure_reference, eventReference },
      });
      await tx.$executeRawUnsafe(
        'INSERT INTO idempotency_records (scope, idempotency_key, request_hash, response_reference, response_snapshot, expires_at) ' +
          "VALUES ($1, $2, $3, $4::uuid, $5::jsonb, clock_timestamp() + INTERVAL '24 hours')",
        scope,
        key,
        requestHash,
        cancellationEventId,
        JSON.stringify(response),
      );
      return response;
    });
  }
}
