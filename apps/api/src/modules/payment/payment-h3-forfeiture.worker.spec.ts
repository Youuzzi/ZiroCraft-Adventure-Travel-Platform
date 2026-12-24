import { describe, expect, it, vi } from 'vitest';
import type { PrismaService } from '@zirocraft/database';
import type { AuditService } from '../identity-access/audit/audit.service.js';
import type { OutboxService } from '../outbox/outbox.service.js';
import type { PaymentAllocationService } from './payment-allocation.service.js';
import type { PaymentAttemptService } from './payment-attempt.service.js';
import type { CapacityAllocationService } from '../scheduling/capacity-allocation.service.js';
import { PaymentH3ForfeitureWorker } from './payment-h3-forfeiture.worker.js';

const candidate = {
  assignment_id: '00000000-0000-4000-8000-000000000001',
  booking_id: '00000000-0000-4000-8000-000000000002',
  participant_id: '00000000-0000-4000-8000-000000000003',
  departure_id: '00000000-0000-4000-8000-000000000004',
  payment_obligation_id: '00000000-0000-4000-8000-000000000005',
  balance_due_at: new Date('2026-12-20T00:00:00.000Z'),
};
const allocationId = '00000000-0000-4000-8000-000000000006';
const membershipId = '00000000-0000-4000-8000-000000000007';

function fixture(options?: {
  dueAttempts?: Array<{ id: string }>;
  attemptStatuses?: Array<{ id?: string; status: string }>;
  exceptions?: Array<{ payment_attempt_id: string | null; payment_stage?: string; exception_code: string; status?: string }>;
  remainingMinor?: bigint;
  capacityUnit?: 'PARTICIPANT' | 'GROUP';
  activeOthers?: bigint;
  departureStatus?: string;
  reconcileResult?: { outcome: string };
}) {
  const txQueries: string[] = [];
  const tx = {
    $queryRawUnsafe: vi.fn(async (sql: string) => {
      txQueries.push(sql);
      if (sql.includes('pg_try_advisory_xact_lock')) return [{ acquired: true }];
      if (sql.includes('FROM departures WHERE id = $1::uuid FOR UPDATE')) {
        return [{ id: candidate.departure_id, status: options?.departureStatus ?? 'PUBLISHED', capacity_unit: options?.capacityUnit ?? 'PARTICIPANT' }];
      }
      if (sql.includes('FROM bookings WHERE id = $1::uuid FOR UPDATE')) return [{ id: candidate.booking_id, status: 'CONFIRMED' }];
      if (sql.includes('FROM booking_participants participant') && sql.includes('FOR UPDATE OF participant, assignment')) {
        return [{
          id: candidate.participant_id, status: 'ACTIVE', assignment_id: candidate.assignment_id,
          assignment_status: 'ACTIVE', departure_id: candidate.departure_id, balance_due_at: candidate.balance_due_at,
        }];
      }
      if (sql.includes('FROM payment_obligations WHERE id = $1::uuid FOR UPDATE')) {
        return [{ id: candidate.payment_obligation_id, payment_plan: 'DEPOSIT_AND_BALANCE', currency: 'IDR' }];
      }
      if (sql.includes('FROM audit_events WHERE entity_type')) return [];
      if (sql.includes('FROM payment_attempts WHERE payment_obligation_id')) {
        return (options?.attemptStatuses ?? []).map((item, index) => ({
          id: item.id ?? (index === 0 ? '00000000-0000-4000-8000-000000000008' : '00000000-0000-4000-8000-000000000009'),
          status: item.status,
        }));
      }
      if (sql.includes('FROM payment_exceptions WHERE payment_obligation_id')) return options?.exceptions ?? [];
      if (sql.includes('FROM capacity_allocation_participants WHERE assignment_id')) {
        return [{ id: membershipId, capacity_allocation_id: allocationId }];
      }
      if (sql.includes('FROM capacity_allocations WHERE id = $1::uuid FOR UPDATE')) {
        return [{ id: allocationId, capacity_units: 2, status: 'ACTIVE' }];
      }
      if (sql.includes('FROM capacity_allocation_participants WHERE id = $1::uuid AND status')) return [{ id: membershipId }];
      if (sql.includes('count(*)::bigint AS count FROM capacity_allocation_participants')) return [{ count: options?.activeOthers ?? 0n }];
      if (sql.includes("UPDATE booking_participants SET status = 'FORFEITED'")) return [{ id: candidate.participant_id }];
      if (sql.includes('UPDATE capacity_allocations SET capacity_units')) return [{ id: allocationId }];
      if (sql.includes('UPDATE departures SET capacity_allocated')) return [{ id: candidate.departure_id }];
      return [];
    }),
    $executeRawUnsafe: vi.fn(async () => 1),
  };
  const prisma = {
    $queryRawUnsafe: vi.fn(async (sql: string) => {
      if (sql.includes('FROM payment_attempts attempt')) return options?.dueAttempts ?? [];
      if (sql.includes('FROM booking_participant_departure_assignments assignment')) return [candidate];
      return [];
    }),
    $transaction: vi.fn(async (callback: (transaction: typeof tx) => Promise<unknown>) => callback(tx)),
  };
  const attempts = {
    reconcileAttemptFromWorker: vi.fn().mockResolvedValue(options?.reconcileResult ?? { outcome: 'STATUS_UPDATED' }),
    closeUninitiatedBalanceAttemptAtDeadline: vi.fn().mockResolvedValue(true),
  };
  const allocation = {
    getRemainingActiveParticipantShares: vi.fn().mockResolvedValue([{
      participantId: candidate.participant_id,
      amountMinor: options?.remainingMinor ?? 500_000n,
    }]),
  };
  const capacity = {
    releaseParticipantMembership: vi.fn().mockResolvedValue({
      released: true,
      capacityUnits: (options?.capacityUnit ?? 'PARTICIPANT') === 'PARTICIPANT'
        ? 1 : (options?.activeOthers ?? 0n) === 0n ? 1 : 0,
    }),
  };
  const audit = { record: vi.fn().mockResolvedValue(undefined) };
  const outbox = { enqueue: vi.fn().mockResolvedValue({ outboxMessageId: 'outbox-1' }) };
  const worker = new PaymentH3ForfeitureWorker(
    prisma as unknown as PrismaService,
    attempts as unknown as PaymentAttemptService,
    allocation as unknown as PaymentAllocationService,
    capacity as unknown as CapacityAllocationService,
    audit as unknown as AuditService,
    outbox as unknown as OutboxService,
  );
  return { worker, prisma, tx, txQueries, attempts, allocation, capacity, audit, outbox };
}

describe('PaymentH3ForfeitureWorker', () => {
  it('forfeits only the due participant assignment and releases its PARTICIPANT capacity membership atomically', async () => {
    const f = fixture();
    await f.worker.processBatch();

    expect(f.tx.$queryRawUnsafe).toHaveBeenCalledWith(
      expect.stringContaining("UPDATE booking_participants SET status = 'FORFEITED'"),
      candidate.participant_id,
      candidate.booking_id,
    );
    expect(f.tx.$executeRawUnsafe).toHaveBeenCalledTimes(1);
    expect(f.capacity.releaseParticipantMembership).toHaveBeenCalledWith(expect.anything(), {
      assignmentId: candidate.assignment_id,
      participantId: candidate.participant_id,
    });
    expect(f.allocation.getRemainingActiveParticipantShares).toHaveBeenCalledWith(expect.anything(), candidate.booking_id);
    expect(f.outbox.enqueue).toHaveBeenCalledWith(expect.anything(), expect.objectContaining({
      eventType: 'booking.participant.forfeited.v1',
      aggregateId: candidate.participant_id,
    }));
    expect(f.audit.record).toHaveBeenCalledWith(expect.anything(), expect.objectContaining({
      action: 'PAYMENT_H3_ASSIGNMENT_FORFEITURE_COMPLETED',
      entityType: 'BOOKING_PARTICIPANT_DEPARTURE_ASSIGNMENT',
      entityId: candidate.assignment_id,
    }));
  });

  it('reconciles provider BALANCE attempts before evaluating assignment forfeiture', async () => {
    const f = fixture({
      dueAttempts: [{ id: '00000000-0000-4000-8000-000000000008' }],
      reconcileResult: { outcome: 'STATUS_NOT_AVAILABLE' },
      attemptStatuses: [{ status: 'PENDING' }],
    });
    await f.worker.processBatch();

    expect(f.attempts.reconcileAttemptFromWorker).toHaveBeenCalledWith(
      '00000000-0000-4000-8000-000000000008', expect.any(String),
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

  it('keeps a GROUP capacity unit while another participant remains in the cohort', async () => {
    const f = fixture({ capacityUnit: 'GROUP', activeOthers: 1n });
    await f.worker.processBatch();
    expect(f.capacity.releaseParticipantMembership).toHaveBeenCalledWith(expect.anything(), {
      assignmentId: candidate.assignment_id,
      participantId: candidate.participant_id,
    });
    expect(f.capacity.releaseParticipantMembership).toHaveBeenLastCalledWith(expect.anything(), expect.objectContaining({
      assignmentId: candidate.assignment_id,
    }));
    expect(f.outbox.enqueue).toHaveBeenCalled();
  });

  it('releases the GROUP capacity unit when the forfeited participant is the last active cohort member', async () => {
    const f = fixture({ capacityUnit: 'GROUP', activeOthers: 0n });
    await f.worker.processBatch();
    expect(f.capacity.releaseParticipantMembership).toHaveBeenCalledWith(expect.anything(), {
      assignmentId: candidate.assignment_id,
      participantId: candidate.participant_id,
    });
  });

  it('records a durable no-unpaid-balance evaluation without releasing the participant or capacity', async () => {
    const f = fixture({ remainingMinor: 0n });
    await f.worker.processBatch();
    expect(f.tx.$queryRawUnsafe).not.toHaveBeenCalledWith(
      expect.stringContaining("UPDATE booking_participants SET status = 'FORFEITED'"), expect.anything(), expect.anything(),
    );
    expect(f.audit.record).toHaveBeenCalledWith(expect.anything(), expect.objectContaining({
      action: 'PAYMENT_H3_ASSIGNMENT_NO_UNPAID_BALANCE',
      entityType: 'BOOKING_PARTICIPANT_DEPARTURE_ASSIGNMENT',
    }));
    expect(f.outbox.enqueue).not.toHaveBeenCalled();
    expect(f.capacity.releaseParticipantMembership).not.toHaveBeenCalled();
  });
});
