import { Injectable, Logger } from '@nestjs/common';
import type { OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import { isRuntimeMaintenanceActive, PrismaService } from '@zirocraft/database';
import { AuditService } from '../identity-access/audit/audit.service.js';
import { PaymentAllocationService, minorUnitsToMoney } from './payment-allocation.service.js';
import { PaymentAttemptService } from './payment-attempt.service.js';
import { OutboxService } from '../outbox/outbox.service.js';

type DueAttempt = { id: string };
type DueBooking = { payment_obligation_id: string; booking_id: string; departure_id: string };

const RECONCILABLE_ATTEMPT_STATUSES = ['CREATING', 'PENDING', 'UNKNOWN'] as const;
const UNRESOLVED_ATTEMPT_STATUSES = ['CREATING', 'PENDING', 'UNKNOWN'] as const;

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
      await this.forfeitDueParticipants();
    } finally {
      this.running = false;
    }
  }

  private async reconcileDueBalanceAttempts(): Promise<void> {
    const due = await this.prisma.$queryRawUnsafe<DueAttempt[]>(
      'SELECT attempt.id::text AS id FROM payment_attempts attempt ' +
        'JOIN payment_obligations obligation ON obligation.id = attempt.payment_obligation_id ' +
        'JOIN bookings booking ON booking.id = obligation.booking_id ' +
        'WHERE attempt.payment_stage = \'BALANCE\' AND attempt.status = ANY($1::varchar[]) ' +
        'AND obligation.balance_due_at IS NOT NULL AND obligation.balance_due_at <= clock_timestamp() ' +
        'AND booking.status = \'CONFIRMED\' ORDER BY attempt.updated_at ASC, attempt.id ASC LIMIT $2::integer',
      [...RECONCILABLE_ATTEMPT_STATUSES], 5,
    );

    for (const attempt of due) {
      try {
        const result = await this.attempts.reconcileAttemptFromWorker(attempt.id, randomUUID());
        if (result.outcome === 'STATUS_NOT_AVAILABLE') {
          await this.attempts.closeUninitiatedBalanceAttemptAtDeadline(attempt.id, randomUUID());
        }
      } catch {
        // Provider outages and unresolved outcomes are fail-closed: the participant is not forfeited.
      }
    }
  }

  private async forfeitDueParticipants(): Promise<void> {
    const due = await this.prisma.$queryRawUnsafe<DueBooking[]>(
      'SELECT obligation.id::text AS payment_obligation_id, booking.id::text AS booking_id, ' +
        'booking.departure_id::text AS departure_id ' +
        'FROM payment_obligations obligation ' +
        'JOIN bookings booking ON booking.id = obligation.booking_id ' +
        'JOIN departures departure ON departure.id = booking.departure_id ' +
        'WHERE departure.status = \'PUBLISHED\' AND obligation.payment_plan = \'DEPOSIT_AND_BALANCE\' ' +
        'AND obligation.balance_due_at IS NOT NULL AND obligation.balance_due_at <= clock_timestamp() ' +
        'AND booking.status = \'CONFIRMED\' ' +
        'AND EXISTS (SELECT 1 FROM booking_participants participant ' +
          'WHERE participant.booking_id = booking.id AND participant.status = \'ACTIVE\') ' +
        'AND NOT EXISTS (SELECT 1 FROM audit_events evaluated ' +
          'WHERE evaluated.entity_type = \'PAYMENT_OBLIGATION\' AND evaluated.entity_id = obligation.id ' +
          'AND evaluated.action IN (\'PAYMENT_H3_FORFEITURE_COMPLETED\', \'PAYMENT_H3_FORFEITURE_NO_UNPAID_BALANCE\') ' +
          'AND evaluated.metadata->>\'departureId\' = booking.departure_id::text ' +
          'AND COALESCE((evaluated.metadata->>\'balanceDueAtEpochMs\')::bigint, -1) = ' +
            'floor(extract(epoch from obligation.balance_due_at) * 1000)::bigint) ' +
        'ORDER BY obligation.balance_due_at ASC, obligation.id ASC LIMIT $1::integer',
      10,
    );

    for (const candidate of due) {
      try {
        await this.forfeitBooking(candidate);
      } catch {
        this.logger.error('H-3 participant forfeiture candidate failed');
      }
    }
  }

  private async forfeitBooking(candidate: DueBooking): Promise<void> {
    const requestId = randomUUID();
    await this.prisma.$transaction(async tx => {
      const claimed = await tx.$queryRawUnsafe<Array<{ acquired: boolean }>>(
        'SELECT pg_try_advisory_xact_lock(hashtextextended($1, 0)) AS acquired',
        'payment-h3-forfeiture:' + candidate.payment_obligation_id,
      );
      if (!claimed[0]?.acquired) return;

      const departures = await tx.$queryRawUnsafe<Array<{ id: string; status: string }>>(
        'SELECT id::text AS id, status FROM departures WHERE id = $1::uuid FOR UPDATE',
        candidate.departure_id,
      );
      if (!departures[0] || departures[0].status !== 'PUBLISHED') return;

      const bookings = await tx.$queryRawUnsafe<Array<{ id: string; status: string; departure_id: string }>>(
        'SELECT id::text AS id, status, departure_id::text AS departure_id FROM bookings WHERE id = $1::uuid FOR UPDATE',
        candidate.booking_id,
      );
      if (!bookings[0] || bookings[0].status !== 'CONFIRMED' || bookings[0].departure_id !== candidate.departure_id) return;

      const obligations = await tx.$queryRawUnsafe<Array<{
        id: string; payment_plan: string; balance_due_at: Date | null; currency: string; is_due: boolean;
      }>>(
        'SELECT id::text AS id, payment_plan, balance_due_at, currency, ' +
          '(balance_due_at IS NOT NULL AND balance_due_at <= clock_timestamp()) AS is_due ' +
        'FROM payment_obligations WHERE id = $1::uuid FOR UPDATE',
        candidate.payment_obligation_id,
      );
      const obligation = obligations[0];
      if (!obligation || obligation.payment_plan !== 'DEPOSIT_AND_BALANCE' || !obligation.is_due || !obligation.balance_due_at) return;

      const processed = await tx.$queryRawUnsafe<Array<{ id: string }>>(
        'SELECT id::text AS id FROM audit_events WHERE entity_type = \'PAYMENT_OBLIGATION\' ' +
          'AND entity_id = $1::uuid AND action = ANY($2::varchar[]) ' +
          'AND metadata->>\'departureId\' = $3::text ' +
          'AND COALESCE((metadata->>\'balanceDueAtEpochMs\')::bigint, -1) = $4::bigint LIMIT 1',
        obligation.id,
        ['PAYMENT_H3_FORFEITURE_COMPLETED', 'PAYMENT_H3_FORFEITURE_NO_UNPAID_BALANCE'],
        candidate.departure_id,
        obligation.balance_due_at.getTime(),
      );
      if (processed.length > 0) return;

      const attempts = await tx.$queryRawUnsafe<Array<{ id: string; status: string }>>(
        'SELECT id::text AS id, status FROM payment_attempts WHERE payment_obligation_id = $1::uuid ' +
          'AND payment_stage = \'BALANCE\' ORDER BY attempt_number FOR UPDATE',
        obligation.id,
      );
      if (attempts.some(attempt => (UNRESOLVED_ATTEMPT_STATUSES as readonly string[]).includes(attempt.status))) return;

      const exceptions = await tx.$queryRawUnsafe<Array<{
        payment_attempt_id: string; payment_stage: string; exception_code: string; status: string;
      }>>(
        'SELECT payment_attempt_id::text AS payment_attempt_id, payment_stage, exception_code, status ' +
          'FROM payment_exceptions WHERE payment_obligation_id = $1::uuid FOR UPDATE',
        obligation.id,
      );
      const knownLateExceptionCodes = ['BALANCE_PAYMENT_AFTER_BUSINESS_DEADLINE', 'PAYMENT_RECEIVED_AFTER_PROVIDER_EXPIRY'];
      const exceptionalAttempts = attempts.filter(attempt => attempt.status === 'EXCEPTION' || attempt.status === 'LATE_SUCCESS');
      if (exceptionalAttempts.some(attempt => !exceptions.some(exception => exception.payment_attempt_id === attempt.id))) return;
      const unresolvedExceptions = exceptions.filter(exception => exception.status === 'OPEN' || exception.status === 'UNDER_REVIEW');
      if (unresolvedExceptions.some(exception => {
        const attempt = attempts.find(item => item.id === exception.payment_attempt_id);
        return !(exception.payment_stage === 'BALANCE'
          && attempt?.status === 'LATE_SUCCESS'
          && knownLateExceptionCodes.includes(exception.exception_code));
      })) return;

      // Lock participant rows before deriving the remaining shares. Forfeited slots are not released or reassigned.
      await tx.$queryRawUnsafe(
        'SELECT id FROM booking_participants WHERE booking_id = $1::uuid AND status = \'ACTIVE\' ORDER BY id FOR UPDATE',
        candidate.booking_id,
      );
      const remaining = await this.allocation.getRemainingActiveParticipantShares(tx, candidate.booking_id);
      const unpaid = remaining.filter(share => share.amountMinor > 0n);
      if (unpaid.length === 0) {
        await this.audit.record(tx, {
          actorType: 'SYSTEM_WORKER',
          actorReference: 'payment-h3-forfeiture',
          action: 'PAYMENT_H3_FORFEITURE_NO_UNPAID_BALANCE',
          entityType: 'PAYMENT_OBLIGATION',
          entityId: obligation.id,
          outcome: 'SUCCESS',
          requestId,
          reason: 'H-3 deadline evaluated; no active participant has an unpaid remaining amount',
          metadata: { bookingId: candidate.booking_id, departureId: candidate.departure_id, balanceDueAt: obligation.balance_due_at.toISOString(), balanceDueAtEpochMs: obligation.balance_due_at.getTime() },
        });
        return;
      }

      let forfeitedCount = 0;
      let forfeitedTotal = 0n;
      for (const share of unpaid) {
        const updated = await tx.$queryRawUnsafe<Array<{ id: string }>>(
          'UPDATE booking_participants SET status = \'FORFEITED\', updated_at = clock_timestamp() ' +
            'WHERE id = $1::uuid AND booking_id = $2::uuid AND status = \'ACTIVE\' RETURNING id::text AS id',
          share.participantId, candidate.booking_id,
        );
        if (!updated[0]) continue;
        await this.outbox.enqueue(tx, {
          deduplicationKey: 'booking.participant.forfeited.h3:' + share.participantId,
          eventType: 'booking.participant.forfeited.v1',
          eventVersion: 1,
          aggregateType: 'BOOKING_PARTICIPANT',
          aggregateId: share.participantId,
          payload: {
            bookingId: candidate.booking_id,
            participantId: share.participantId,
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
          entityId: share.participantId,
          outcome: 'SUCCESS',
          requestId,
          metadata: {
            bookingId: candidate.booking_id,
            paymentObligationId: obligation.id,
            balanceDueAt: obligation.balance_due_at.toISOString(),
            unpaidRemainingAmount: minorUnitsToMoney(share.amountMinor),
            currency: obligation.currency,
            reason: 'H3_BALANCE_DEADLINE_UNPAID',
          },
        });
        forfeitedCount += 1;
        forfeitedTotal += share.amountMinor;
      }
      if (forfeitedCount > 0) {
        await this.audit.record(tx, {
          actorType: 'SYSTEM_WORKER',
          actorReference: 'payment-h3-forfeiture',
          action: 'PAYMENT_H3_FORFEITURE_COMPLETED',
          entityType: 'PAYMENT_OBLIGATION',
          entityId: obligation.id,
          outcome: 'SUCCESS',
          requestId,
          reason: 'H-3 unpaid participant shares were forfeited',
          metadata: {
            bookingId: candidate.booking_id,
            departureId: candidate.departure_id,
            balanceDueAt: obligation.balance_due_at.toISOString(),
            balanceDueAtEpochMs: obligation.balance_due_at.getTime(),
            forfeitedParticipantCount: forfeitedCount,
            forfeitedUnpaidAmount: minorUnitsToMoney(forfeitedTotal),
            currency: obligation.currency,
          },
        });
      }
    });
  }
}
