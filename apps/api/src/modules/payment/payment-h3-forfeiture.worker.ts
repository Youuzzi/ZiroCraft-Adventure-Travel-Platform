import { Injectable, Logger } from '@nestjs/common';
import type { OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import { isRuntimeMaintenanceActive, PrismaService } from '@zirocraft/database';
import { AuditService } from '../identity-access/audit/audit.service.js';
import { PaymentAllocationService, minorUnitsToMoney } from './payment-allocation.service.js';
import { PaymentAttemptService } from './payment-attempt.service.js';
import { OutboxService } from '../outbox/outbox.service.js';

type DueAttempt = { id: string };
type DueAssignment = {
  assignment_id: string;
  booking_id: string;
  participant_id: string;
  departure_id: string;
  payment_obligation_id: string;
  balance_due_at: Date;
};

const RECONCILABLE_ATTEMPT_STATUSES = ['CREATING', 'PENDING', 'UNKNOWN'] as const;
const UNRESOLVED_ATTEMPT_STATUSES = ['CREATING', 'PENDING', 'UNKNOWN'] as const;
const KNOWN_LATE_EXCEPTION_CODES = [
  'BALANCE_PAYMENT_AFTER_BUSINESS_DEADLINE',
  'PAYMENT_RECEIVED_AFTER_PROVIDER_EXPIRY',
] as const;

@Injectable()
export class PaymentH3ForfeitureWorker implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(PaymentH3ForfeitureWorker.name);
  private timer: NodeJS.Timeout | undefined;
  private running = false;
  private paused = false;

  constructor(
    private readonly prisma: PrismaService,
    private readonly attempts: PaymentAttemptService,
    private readonly allocation: PaymentAllocationService,
    private readonly audit: AuditService,
    private readonly outbox: OutboxService,
  ) {}

  async onModuleInit(): Promise<void> {
    if (this.paused || await isRuntimeMaintenanceActive()) {
      this.paused = true;
      return;
    }
    this.timer = setInterval(() => {
      void this.processBatch().catch(() => this.logger.error('H-3 payment forfeiture batch failed'));
    }, 60_000);
    this.timer.unref();
    void this.processBatch().catch(() => this.logger.error('H-3 payment forfeiture initial batch failed'));
  }

  async pauseForMaintenance(): Promise<void> {
    this.paused = true;
    if (this.timer) clearInterval(this.timer);
    this.timer = undefined;
    const deadline = Date.now() + 120_000;
    while (this.running && Date.now() < deadline) {
      await new Promise(resolve => setTimeout(resolve, 25));
    }
    if (this.running) throw new Error('PAYMENT_WORKER_DRAIN_TIMEOUT');
  }

  async resumeAfterMaintenance(): Promise<void> {
    this.paused = false;
    await this.onModuleInit();
  }

  async onModuleDestroy(): Promise<void> {
    await this.pauseForMaintenance();
  }

  async processBatch(): Promise<void> {
    if (this.paused || this.running) return;
    this.running = true;
    try {
      await this.reconcileDueBalanceAttempts();
      await this.forfeitDueAssignments();
    } finally {
      this.running = false;
    }
  }

  private async reconcileDueBalanceAttempts(): Promise<void> {
    const due = await this.prisma.$queryRawUnsafe<DueAttempt[]>(
      'SELECT DISTINCT attempt.id::text AS id FROM payment_attempts attempt ' +
        'JOIN payment_obligations obligation ON obligation.id = attempt.payment_obligation_id ' +
        'JOIN bookings booking ON booking.id = obligation.booking_id ' +
        'JOIN booking_participant_departure_assignments assignment ON assignment.booking_id = booking.id ' +
        'JOIN booking_participants participant ON participant.id = assignment.booking_participant_id ' +
          'AND participant.booking_id = assignment.booking_id ' +
        'WHERE attempt.payment_stage = \'BALANCE\' AND attempt.status = ANY($1::varchar[]) ' +
        'AND assignment.status = \'ACTIVE\' AND participant.status = \'ACTIVE\' ' +
        'AND assignment.balance_due_at IS NOT NULL AND assignment.balance_due_at <= clock_timestamp() ' +
        'AND booking.status = \'CONFIRMED\' ORDER BY attempt.id ASC LIMIT $2::integer',
      [...RECONCILABLE_ATTEMPT_STATUSES], 10,
    );

    for (const attempt of due) {
      try {
        const result = await this.attempts.reconcileAttemptFromWorker(attempt.id, randomUUID());
        if (result.outcome === 'STATUS_NOT_AVAILABLE') {
          await this.attempts.closeUninitiatedBalanceAttemptAtDeadline(attempt.id, randomUUID());
        }
      } catch {
        // Provider outages and unresolved outcomes are fail-closed: no participant is forfeited.
      }
    }
  }

  private async forfeitDueAssignments(): Promise<void> {
    const due = await this.prisma.$queryRawUnsafe<DueAssignment[]>(
      'SELECT assignment.id::text AS assignment_id, booking.id::text AS booking_id, ' +
        'participant.id::text AS participant_id, assignment.departure_id::text AS departure_id, ' +
        'obligation.id::text AS payment_obligation_id, assignment.balance_due_at ' +
        'FROM booking_participant_departure_assignments assignment ' +
        'JOIN booking_participants participant ON participant.id = assignment.booking_participant_id ' +
          'AND participant.booking_id = assignment.booking_id ' +
        'JOIN bookings booking ON booking.id = assignment.booking_id ' +
        'JOIN payment_obligations obligation ON obligation.booking_id = booking.id ' +
        'JOIN departures departure ON departure.id = assignment.departure_id ' +
        'WHERE assignment.status = \'ACTIVE\' AND participant.status = \'ACTIVE\' ' +
        'AND booking.status = \'CONFIRMED\' AND departure.status = \'PUBLISHED\' ' +
        'AND obligation.payment_plan = \'DEPOSIT_AND_BALANCE\' ' +
        'AND assignment.balance_due_at IS NOT NULL AND assignment.balance_due_at <= clock_timestamp() ' +
        'AND NOT EXISTS (SELECT 1 FROM audit_events evaluated ' +
          'WHERE evaluated.entity_type = \'BOOKING_PARTICIPANT_DEPARTURE_ASSIGNMENT\' ' +
          'AND evaluated.entity_id = assignment.id ' +
          'AND evaluated.action IN (\'PAYMENT_H3_ASSIGNMENT_FORFEITURE_COMPLETED\', \'PAYMENT_H3_ASSIGNMENT_NO_UNPAID_BALANCE\') ' +
          'AND COALESCE((evaluated.metadata->>\'balanceDueAtEpochMs\')::bigint, -1) = ' +
            'floor(extract(epoch from assignment.balance_due_at) * 1000)::bigint) ' +
        'ORDER BY assignment.balance_due_at ASC, assignment.id ASC LIMIT $1::integer',
      25,
    );

    for (const candidate of due) {
      try {
        await this.forfeitAssignment(candidate);
      } catch {
        this.logger.error('H-3 participant assignment forfeiture candidate failed');
      }
    }
  }

  private async forfeitAssignment(candidate: DueAssignment): Promise<void> {
    const requestId = randomUUID();
    await this.prisma.$transaction(async tx => {
      const claimed = await tx.$queryRawUnsafe<Array<{ acquired: boolean }>>(
        'SELECT pg_try_advisory_xact_lock(hashtextextended($1, 0)) AS acquired',
        'payment-h3-assignment-forfeiture:' + candidate.assignment_id,
      );
      if (!claimed[0]?.acquired) return;

      const departures = await tx.$queryRawUnsafe<Array<{ id: string; status: string; capacity_unit: string }>>(
        'SELECT id::text AS id, status, capacity_unit FROM departures WHERE id = $1::uuid FOR UPDATE',
        candidate.departure_id,
      );
      const departure = departures[0];
      if (!departure || departure.status !== 'PUBLISHED') return;

      const bookings = await tx.$queryRawUnsafe<Array<{ id: string; status: string }>>(
        'SELECT id::text AS id, status FROM bookings WHERE id = $1::uuid FOR UPDATE',
        candidate.booking_id,
      );
      if (!bookings[0] || bookings[0].status !== 'CONFIRMED') return;

      const participants = await tx.$queryRawUnsafe<Array<{
        id: string; status: string; assignment_id: string; assignment_status: string;
        departure_id: string; balance_due_at: Date | null;
      }>>(
        'SELECT participant.id::text AS id, participant.status, assignment.id::text AS assignment_id, ' +
          'assignment.status AS assignment_status, assignment.departure_id::text AS departure_id, assignment.balance_due_at ' +
        'FROM booking_participants participant ' +
        'JOIN booking_participant_departure_assignments assignment ' +
          'ON assignment.booking_participant_id = participant.id AND assignment.booking_id = participant.booking_id ' +
        'WHERE participant.id = $1::uuid AND participant.booking_id = $2::uuid AND assignment.id = $3::uuid ' +
        'FOR UPDATE OF participant, assignment',
        candidate.participant_id, candidate.booking_id, candidate.assignment_id,
      );
      const participant = participants[0];
      if (!participant || participant.status !== 'ACTIVE' || participant.assignment_status !== 'ACTIVE'
        || participant.departure_id !== candidate.departure_id || !participant.balance_due_at
        || participant.balance_due_at.getTime() > Date.now()) return;

      const obligations = await tx.$queryRawUnsafe<Array<{
        id: string; payment_plan: string; currency: string;
      }>>(
        'SELECT id::text AS id, payment_plan, currency FROM payment_obligations WHERE id = $1::uuid FOR UPDATE',
        candidate.payment_obligation_id,
      );
      const obligation = obligations[0];
      if (!obligation || obligation.payment_plan !== 'DEPOSIT_AND_BALANCE') return;

      const processed = await tx.$queryRawUnsafe<Array<{ id: string }>>(
        'SELECT id::text AS id FROM audit_events WHERE entity_type = \'BOOKING_PARTICIPANT_DEPARTURE_ASSIGNMENT\' ' +
          'AND entity_id = $1::uuid AND action IN ($2, $3) ' +
          'AND COALESCE((metadata->>\'balanceDueAtEpochMs\')::bigint, -1) = $4::bigint LIMIT 1',
        candidate.assignment_id,
        'PAYMENT_H3_ASSIGNMENT_FORFEITURE_COMPLETED',
        'PAYMENT_H3_ASSIGNMENT_NO_UNPAID_BALANCE',
        participant.balance_due_at.getTime(),
      );
      if (processed.length > 0) return;

      const attempts = await tx.$queryRawUnsafe<Array<{ id: string; status: string }>>(
        'SELECT id::text AS id, status FROM payment_attempts WHERE payment_obligation_id = $1::uuid ' +
          'AND payment_stage = \'BALANCE\' ORDER BY attempt_number FOR UPDATE',
        obligation.id,
      );
      if (attempts.some(attempt => (UNRESOLVED_ATTEMPT_STATUSES as readonly string[]).includes(attempt.status))) return;

      const exceptions = await tx.$queryRawUnsafe<Array<{
        payment_attempt_id: string | null; payment_stage: string; exception_code: string; status: string;
      }>>(
        'SELECT payment_attempt_id::text AS payment_attempt_id, payment_stage, exception_code, status ' +
          'FROM payment_exceptions WHERE payment_obligation_id = $1::uuid FOR UPDATE',
        obligation.id,
      );
      const exceptionalAttempts = attempts.filter(attempt => attempt.status === 'EXCEPTION' || attempt.status === 'LATE_SUCCESS');
      if (exceptionalAttempts.some(attempt => !exceptions.some(exception => exception.payment_attempt_id === attempt.id))) return;
      const unresolvedExceptions = exceptions.filter(exception => exception.status === 'OPEN' || exception.status === 'UNDER_REVIEW');
      if (unresolvedExceptions.some(exception => {
        const attempt = attempts.find(item => item.id === exception.payment_attempt_id);
        return !(exception.payment_stage === 'BALANCE'
          && attempt?.status === 'LATE_SUCCESS'
          && (KNOWN_LATE_EXCEPTION_CODES as readonly string[]).includes(exception.exception_code));
      })) return;

      const remaining = await this.allocation.getRemainingActiveParticipantShares(tx, candidate.booking_id);
      const share = remaining.find(item => item.participantId === candidate.participant_id);
      if (!share || share.amountMinor <= 0n) {
        await this.audit.record(tx, {
          actorType: 'SYSTEM_WORKER',
          actorReference: 'payment-h3-forfeiture',
          action: 'PAYMENT_H3_ASSIGNMENT_NO_UNPAID_BALANCE',
          entityType: 'BOOKING_PARTICIPANT_DEPARTURE_ASSIGNMENT',
          entityId: candidate.assignment_id,
          outcome: 'SUCCESS',
          requestId,
          reason: 'H-3 assignment deadline evaluated; participant has no unpaid remaining amount',
          metadata: {
            bookingId: candidate.booking_id, participantId: candidate.participant_id,
            departureId: candidate.departure_id, balanceDueAt: participant.balance_due_at.toISOString(),
            balanceDueAtEpochMs: participant.balance_due_at.getTime(),
          },
        });
        return;
      }

      const memberships = await tx.$queryRawUnsafe<Array<{ id: string; capacity_allocation_id: string }>>(
        'SELECT id::text AS id, capacity_allocation_id::text AS capacity_allocation_id ' +
          'FROM capacity_allocation_participants WHERE assignment_id = $1::uuid AND booking_participant_id = $2::uuid ' +
          'AND status = \'ACTIVE\' LIMIT 1',
        candidate.assignment_id, candidate.participant_id,
      );
      const membership = memberships[0];
      if (!membership) throw new Error('H3_CAPACITY_MEMBERSHIP_MISSING');

      const allocations = await tx.$queryRawUnsafe<Array<{ id: string; capacity_units: number; status: string }>>(
        'SELECT id::text AS id, capacity_units, status FROM capacity_allocations WHERE id = $1::uuid FOR UPDATE',
        membership.capacity_allocation_id,
      );
      const allocation = allocations[0];
      if (!allocation || allocation.status !== 'ACTIVE' || allocation.capacity_units < 1) {
        throw new Error('H3_CAPACITY_ALLOCATION_INVALID');
      }
      const lockedMemberships = await tx.$queryRawUnsafe<Array<{ id: string }>>(
        'SELECT id::text AS id FROM capacity_allocation_participants WHERE id = $1::uuid AND status = \'ACTIVE\' FOR UPDATE',
        membership.id,
      );
      if (!lockedMemberships[0]) return;

      const activeOthers = await tx.$queryRawUnsafe<Array<{ count: bigint }>>(
        'SELECT count(*)::bigint AS count FROM capacity_allocation_participants ' +
          'WHERE capacity_allocation_id = $1::uuid AND status = \'ACTIVE\' AND id <> $2::uuid',
        allocation.id, membership.id,
      );
      const releaseUnits = departure.capacity_unit === 'PARTICIPANT'
        ? 1
        : (activeOthers[0]?.count ?? 0n) === 0n ? 1 : 0;

      const changed = await tx.$queryRawUnsafe<Array<{ id: string }>>(
        'UPDATE booking_participants SET status = \'FORFEITED\', updated_at = clock_timestamp() ' +
          'WHERE id = $1::uuid AND booking_id = $2::uuid AND status = \'ACTIVE\' RETURNING id::text AS id',
        candidate.participant_id, candidate.booking_id,
      );
      if (!changed[0]) return;

      await tx.$executeRawUnsafe(
        'UPDATE booking_participant_departure_assignments SET status = \'RELEASED\', released_at = clock_timestamp() ' +
          'WHERE id = $1::uuid AND status = \'ACTIVE\'',
        candidate.assignment_id,
      );
      await tx.$executeRawUnsafe(
        'UPDATE capacity_allocation_participants SET status = \'RELEASED\', released_at = clock_timestamp() ' +
          'WHERE id = $1::uuid AND status = \'ACTIVE\'',
        membership.id,
      );

      if (releaseUnits > 0) {
        const updatedAllocations = await tx.$queryRawUnsafe<Array<{ id: string }>>(
          'UPDATE capacity_allocations SET capacity_units = capacity_units - $2::integer, ' +
            'status = CASE WHEN capacity_units - $2::integer = 0 THEN \'RELEASED\' ELSE status END, ' +
            'released_at = CASE WHEN capacity_units - $2::integer = 0 THEN clock_timestamp() ELSE released_at END ' +
            'WHERE id = $1::uuid AND status = \'ACTIVE\' AND capacity_units >= $2::integer RETURNING id::text AS id',
          allocation.id, releaseUnits,
        );
        if (!updatedAllocations[0]) throw new Error('H3_CAPACITY_ALLOCATION_COUNTER_MISMATCH');
        const updatedDepartures = await tx.$queryRawUnsafe<Array<{ id: string }>>(
          'UPDATE departures SET capacity_allocated = capacity_allocated - $2::integer ' +
            'WHERE id = $1::uuid AND capacity_allocated >= $2::integer RETURNING id::text AS id',
          candidate.departure_id, releaseUnits,
        );
        if (!updatedDepartures[0]) throw new Error('H3_DEPARTURE_CAPACITY_COUNTER_MISMATCH');
      }

      await this.outbox.enqueue(tx, {
        deduplicationKey: 'booking.participant.forfeited.h3:' + candidate.participant_id,
        eventType: 'booking.participant.forfeited.v1',
        eventVersion: 1,
        aggregateType: 'BOOKING_PARTICIPANT',
        aggregateId: candidate.participant_id,
        payload: {
          bookingId: candidate.booking_id,
          participantId: candidate.participant_id,
          departureId: candidate.departure_id,
          unpaidRemainingAmount: minorUnitsToMoney(share.amountMinor),
          currency: obligation.currency,
          reason: 'H3_BALANCE_DEADLINE_UNPAID',
        },
      });
      await this.audit.record(tx, {
        actorType: 'SYSTEM_WORKER',
        actorReference: 'payment-h3-forfeiture',
        action: 'BOOKING_PARTICIPANT_FORFEITED_H3',
        entityType: 'BOOKING_PARTICIPANT',
        entityId: candidate.participant_id,
        outcome: 'SUCCESS',
        requestId,
        metadata: {
          bookingId: candidate.booking_id, assignmentId: candidate.assignment_id,
          paymentObligationId: obligation.id, departureId: candidate.departure_id,
          balanceDueAt: participant.balance_due_at.toISOString(),
          unpaidRemainingAmount: minorUnitsToMoney(share.amountMinor),
          releasedCapacityUnits: releaseUnits, currency: obligation.currency,
          reason: 'H3_BALANCE_DEADLINE_UNPAID',
        },
      });
      await this.audit.record(tx, {
        actorType: 'SYSTEM_WORKER',
        actorReference: 'payment-h3-forfeiture',
        action: 'PAYMENT_H3_ASSIGNMENT_FORFEITURE_COMPLETED',
        entityType: 'BOOKING_PARTICIPANT_DEPARTURE_ASSIGNMENT',
        entityId: candidate.assignment_id,
        outcome: 'SUCCESS',
        requestId,
        reason: 'Participant forfeited at the active assignment H-3 deadline and capacity membership released',
        metadata: {
          bookingId: candidate.booking_id, participantId: candidate.participant_id,
          departureId: candidate.departure_id, balanceDueAt: participant.balance_due_at.toISOString(),
          balanceDueAtEpochMs: participant.balance_due_at.getTime(),
          releasedCapacityUnits: releaseUnits,
        },
      });
    });
  }
}
