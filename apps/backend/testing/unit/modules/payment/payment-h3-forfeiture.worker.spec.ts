import { describe, expect, it, vi } from 'vitest';
import type { PrismaService } from '@zirocraft/database';
import type { AuditService } from '../../../../src/modules/identity-access/audit/audit.service.js';
import type { OutboxService } from '../../../../src/modules/outbox/outbox.service.js';
import type { PaymentAllocationService } from '../../../../src/modules/payment/payment-allocation.service.js';
import type { PaymentAttemptService } from '../../../../src/modules/payment/payment-attempt.service.js';
import { PaymentH3ForfeitureWorker } from '../../../../src/modules/payment/payment-h3-forfeiture.worker.js';

const candidate = {
  assignment_id: '00000000-0000-4000-8000-000000000001',
  booking_id: '00000000-0000-4000-8000-000000000002',
  participant_id: '00000000-0000-4000-8000-000000000003',
  departure_id: '00000000-0000-4000-8000-000000000004',
  payment_obligation_id: '00000000-0000-4000-8000-000000000005',
  balance_due_at: new Date('2026-12-20T00:00:00.000Z'),
};

function fixture(options?: {
  dueAttempts?: Array<{ id: string }>;
  attemptStatuses?: Array<{ id?: string; status: string }>;
  exceptions?: Array<{
    payment_attempt_id: string | null;
    payment_stage?: string;
    exception_code: string;
    status?: string;
  }>;
  remainingMinor?: bigint;
  departureStatus?: string;
  reconcileResult?: { outcome: string };
}) {
  const txQueries: string[] = [];
  const tx = {
    $queryRawUnsafe: vi.fn(async (sql: string) => {
      txQueries.push(sql);
      if (sql.includes('pg_try_advisory_xact_lock')) return [{ acquired: true }];
      if (sql.includes('FROM departures WHERE id = $1::uuid FOR UPDATE')) {
        return [{ id: candidate.departure_id, status: options?.departureStatus ?? 'PUBLISHED' }];
      }
      if (sql.includes('FROM bookings WHERE id = $1::uuid FOR UPDATE'))
        return [{ id: candidate.booking_id, status: 'CONFIRMED' }];
      if (
        sql.includes('FROM booking_participants participant') &&
        sql.includes('FOR UPDATE OF participant, assignment')
      ) {
        return [
          {
            id: candidate.participant_id,
            status: 'ACTIVE',
            assignment_id: candidate.assignment_id,
            assignment_status: 'ACTIVE',
            departure_id: candidate.departure_id,
            balance_due_at: candidate.balance_due_at,
          },
        ];
      }
      if (sql.includes('FROM payment_obligations WHERE id = $1::uuid FOR UPDATE')) {
        return [
          {
            id: candidate.payment_obligation_id,
            payment_plan: 'DEPOSIT_AND_BALANCE',
            currency: 'IDR',
          },
        ];
      }
      if (sql.includes('FROM audit_events WHERE entity_type')) return [];
      if (sql.includes('FROM payment_attempts WHERE payment_obligation_id')) {
        return (options?.attemptStatuses ?? []).map((item, index) => ({
          id:
            item.id ??
            (index === 0
              ? '00000000-0000-4000-8000-000000000008'
              : '00000000-0000-4000-8000-000000000009'),
          status: item.status,
        }));
      }
      if (sql.includes('FROM payment_exceptions WHERE payment_obligation_id'))
        return options?.exceptions ?? [];
      if (sql.includes("UPDATE booking_participants SET status = 'FORFEITED'"))
        return [{ id: candidate.participant_id }];
      return [];
    }),
    $executeRawUnsafe: vi.fn(async () => 1),
  };
  const prisma = {
    $queryRawUnsafe: vi.fn(async (sql: string) => {
      if (sql.includes('FROM payment_attempts attempt')) return options?.dueAttempts ?? [];
      if (sql.includes('FROM booking_participant_departure_assignments assignment'))
        return [candidate];
      return [];
    }),
    $transaction: vi.fn(async (callback: (transaction: typeof tx) => Promise<unknown>) =>
      callback(tx),
    ),
  };
  const attempts = {
    reconcileAttemptFromWorker: vi
      .fn()
      .mockResolvedValue(options?.reconcileResult ?? { outcome: 'STATUS_UPDATED' }),
    closeUninitiatedBalanceAttemptAtDeadline: vi.fn().mockResolvedValue(true),
  };
  const allocation = {
    getRemainingActiveParticipantShares: vi.fn().mockResolvedValue([
      {
        participantId: candidate.participant_id,
        amountMinor: options?.remainingMinor ?? 500_000n,
      },
    ]),
  };
  const capacity = {
    releaseParticipantMembership: vi.fn().mockResolvedValue({ released: true, capacityUnits: 1 }),
  };
  const audit = { record: vi.fn().mockResolvedValue(undefined) };
  const outbox = { enqueue: vi.fn().mockResolvedValue({ outboxMessageId: 'outbox-1' }) };
  const worker = new PaymentH3ForfeitureWorker(
    prisma as unknown as PrismaService,
    attempts as unknown as PaymentAttemptService,
    allocation as unknown as PaymentAllocationService,
    audit as unknown as AuditService,
    outbox as unknown as OutboxService,
    capacity as never,
  );
  return { worker, prisma, tx, txQueries, attempts, allocation, capacity, audit, outbox };
}

describe('PaymentH3ForfeitureWorker', () => {
  it('forfeits only the due participant and releases exactly one participant capacity slot', async () => {
    const f = fixture();
    await f.worker.processBatch();

    expect(f.tx.$queryRawUnsafe).toHaveBeenCalledWith(
      expect.stringContaining("UPDATE booking_participants SET status = 'FORFEITED'"),
      candidate.participant_id,
      candidate.booking_id,
    );
    expect(f.capacity.releaseParticipantMembership).toHaveBeenCalledWith(expect.anything(), {
      assignmentId: candidate.assignment_id,
      participantId: candidate.participant_id,
    });
    expect(f.tx.$executeRawUnsafe).not.toHaveBeenCalled();
    expect(f.allocation.getRemainingActiveParticipantShares).toHaveBeenCalledWith(
      expect.anything(),
      candidate.booking_id,
    );
    expect(f.outbox.enqueue).toHaveBeenCalledWith(
      expect.anything(),
      expect.objectContaining({
        eventType: 'booking.participant.forfeited.v1',
        aggregateId: candidate.participant_id,
        payload: expect.objectContaining({
          capacityRetained: false,
          capacityReleased: true,
          releasedCapacityUnits: 1,
        }),
      }),
    );
    expect(f.audit.record).toHaveBeenCalledWith(
      expect.anything(),
      expect.objectContaining({
        action: 'PAYMENT_H3_ASSIGNMENT_FORFEITURE_COMPLETED',
        entityType: 'BOOKING_PARTICIPANT_DEPARTURE_ASSIGNMENT',
        entityId: candidate.assignment_id,
        metadata: expect.objectContaining({ capacityRetained: false, releasedCapacityUnits: 1 }),
      }),
    );
  });

  it('reconciles provider BALANCE attempts before evaluating assignment forfeiture', async () => {
    const f = fixture({
      dueAttempts: [{ id: '00000000-0000-4000-8000-000000000008' }],
      reconcileResult: { outcome: 'STATUS_NOT_AVAILABLE' },
      attemptStatuses: [{ status: 'PENDING' }],
    });
    await f.worker.processBatch();

    expect(f.attempts.reconcileAttemptFromWorker).toHaveBeenCalledWith(
      '00000000-0000-4000-8000-000000000008',
      expect.any(String),
    );
    expect(f.attempts.closeUninitiatedBalanceAttemptAtDeadline).toHaveBeenCalled();
    expect(f.outbox.enqueue).not.toHaveBeenCalled();
  });

  it('does not forfeit while an unresolved BALANCE attempt exists', async () => {
    const f = fixture({ attemptStatuses: [{ status: 'PENDING' }] });
    await f.worker.processBatch();
    expect(f.allocation.getRemainingActiveParticipantShares).not.toHaveBeenCalled();
    expect(f.outbox.enqueue).not.toHaveBeenCalled();
  });

  it('releases the participant slot even when other participants remain in the same Booking', async () => {
    const f = fixture();
    await f.worker.processBatch();
    expect(f.capacity.releaseParticipantMembership).toHaveBeenCalledWith(expect.anything(), {
      assignmentId: candidate.assignment_id,
      participantId: candidate.participant_id,
    });
    expect(f.outbox.enqueue).toHaveBeenCalled();
  });

  it('records a durable no-unpaid-balance evaluation without releasing the participant or capacity', async () => {
    const f = fixture({ remainingMinor: 0n });
    await f.worker.processBatch();
    expect(f.tx.$queryRawUnsafe).not.toHaveBeenCalledWith(
      expect.stringContaining("UPDATE booking_participants SET status = 'FORFEITED'"),
      expect.anything(),
      expect.anything(),
    );
    expect(f.audit.record).toHaveBeenCalledWith(
      expect.anything(),
      expect.objectContaining({
        action: 'PAYMENT_H3_ASSIGNMENT_NO_UNPAID_BALANCE',
        entityType: 'BOOKING_PARTICIPANT_DEPARTURE_ASSIGNMENT',
      }),
    );
    expect(f.outbox.enqueue).not.toHaveBeenCalled();
  });
});
