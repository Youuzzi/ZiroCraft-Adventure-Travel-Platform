import { describe, expect, it, vi } from 'vitest';
import type { PrismaService } from '@zirocraft/database';
import type { AuditService } from '../identity-access/audit/audit.service.js';
import type { OutboxService } from '../outbox/outbox.service.js';
import type { PaymentAllocationService } from './payment-allocation.service.js';
import type { PaymentAttemptService } from './payment-attempt.service.js';
import { PaymentH3ForfeitureWorker } from './payment-h3-forfeiture.worker.js';

const candidate = {
  payment_obligation_id: '00000000-0000-4000-8000-000000000002',
  booking_id: '00000000-0000-4000-8000-000000000003',
  departure_id: '00000000-0000-4000-8000-000000000004',
};
const participantId = '00000000-0000-4000-8000-000000000005';

function workerFixture(options?: { dueAttempts?: Array<{ id: string }>; attemptStatuses?: Array<{ id?: string; status: string }>; exceptions?: Array<{ payment_attempt_id: string; payment_stage?: string; exception_code: string; status?: string }> departureStatus?: string; reconcileResult?: { outcome: string }; remainingShares?: Array<{ participantId: string; amountMinor: bigint }> }) {
  const transactionQueries: string[] = [];
  const tx = {
    $queryRawUnsafe: vi.fn(async (sql: string) => {
      transactionQueries.push(sql);
      if (sql.includes('pg_try_advisory_xact_lock')) return [{ acquired: true }];
      if (sql.includes('FROM departures WHERE id = $1::uuid FOR UPDATE')) return [{ id: candidate.departure_id, status: options?.departureStatus ?? 'PUBLISHED' }];
      if (sql.includes('FROM bookings WHERE id = $1::uuid FOR UPDATE')) return [{ id: candidate.booking_id, status: 'CONFIRMED', departure_id: candidate.departure_id }];
      if (sql.includes('FROM payment_obligations WHERE id = $1::uuid FOR UPDATE')) {
        return [{ id: candidate.payment_obligation_id, payment_plan: 'DEPOSIT_AND_BALANCE', balance_due_at: new Date('2026-12-20T00:00:00Z'), currency: 'IDR', is_due: true }];
      }
      if (sql.includes('FROM payment_attempts WHERE payment_obligation_id = $1::uuid')) return (options?.attemptStatuses ?? []).map((attempt, index) => ({ id: attempt.id ?? (index === 0 ? '00000000-0000-4000-8000-000000000001' : '00000000-0000-4000-8000-000000000008'), status: attempt.status }));
      if (sql.includes('FROM payment_exceptions')) return (options?.exceptions ?? []).map(exception => ({ payment_stage: exception.payment_stage ?? 'BALANCE', status: exception.status ?? 'OPEN', ...exception }));
      if (sql.includes('SELECT id FROM booking_participants')) return [];
      if (sql.includes('UPDATE booking_participants SET status')) return [{ id: participantId }];
      return [];
    }),
  };
  const prisma = {
    $queryRawUnsafe: vi.fn(async (sql: string) => {
      if (sql.includes('FROM payment_attempts attempt')) return options?.dueAttempts ?? [];
      if (sql.includes('FROM payment_obligations obligation')) return [candidate];
      return [];
    }),
    $transaction: vi.fn(async (callback: (transaction: typeof tx) => Promise<unknown>) => callback(tx)),
  };
  const attempts = {
    reconcileAttemptFromWorker: vi.fn().mockResolvedValue(options?.reconcileResult ?? { outcome: 'STATUS_NOT_AVAILABLE' }),
    closeUninitiatedBalanceAttemptAtDeadline: vi.fn().mockResolvedValue(true),
  };
  const allocation = {
    getRemainingActiveParticipantShares: vi.fn().mockResolvedValue(options?.remainingShares ?? [
      { participantId, amountMinor: 500_000n },
      { participantId: '00000000-0000-4000-8000-000000000006', amountMinor: 0n },
    ]),
  };
  const audit = { record: vi.fn().mockResolvedValue(undefined) };
  const outbox = { enqueue: vi.fn().mockResolvedValue({ outboxMessageId: 'outbox-1' }) };
  const worker = new PaymentH3ForfeitureWorker(
    prisma as unknown as PrismaService,
    attempts as unknown as PaymentAttemptService,
    allocation as unknown as PaymentAllocationService,
    audit as unknown as AuditService,
    outbox as unknown as OutboxService,
  );
  return { worker, prisma, tx, transactionQueries, attempts, allocation, audit, outbox };
}

describe('PaymentH3ForfeitureWorker', () => {
  it('forfeits only active participants with unpaid shares and records Outbox plus Audit atomically', async () => {
    const fixture = workerFixture();
    await fixture.worker.processBatch();

    expect(fixture.tx.$queryRawUnsafe).toHaveBeenCalledWith(
      expect.stringContaining("UPDATE booking_participants SET status = 'FORFEITED'"),
      participantId,
      candidate.booking_id,
    );
    expect(fixture.allocation.getRemainingActiveParticipantShares).toHaveBeenCalled();
    expect(fixture.outbox.enqueue).toHaveBeenCalledWith(expect.anything(), expect.objectContaining({
      eventType: 'booking.participant.forfeited.v1',
      aggregateType: 'BOOKING_PARTICIPANT',
      aggregateId: participantId,
    }));
    expect(fixture.audit.record).toHaveBeenCalledWith(expect.anything(), expect.objectContaining({
      actorType: 'SYSTEM_WORKER',
      actorReference: 'payment-h3-forfeiture',
      action: 'BOOKING_PARTICIPANT_FORFEITED_H3',
      entityId: participantId,
    }));
    expect(fixture.transactionQueries.some(sql => sql.includes('capacity_allocations'))).toBe(false);
  });

  it('reconciles due BALANCE attempts and defers forfeiture while provider outcome remains pending', async () => {
    const fixture = workerFixture({
      dueAttempts: [{ id: '00000000-0000-4000-8000-000000000007' }],
      reconcileResult: { outcome: 'STATUS_UPDATED' },
      attemptStatuses: [{ status: 'PENDING' }],
    });
    await fixture.worker.processBatch();

    expect(fixture.attempts.reconcileAttemptFromWorker).toHaveBeenCalledWith(
      '00000000-0000-4000-8000-000000000007',
      expect.any(String),
    );
    expect(fixture.attempts.closeUninitiatedBalanceAttemptAtDeadline).not.toHaveBeenCalled();
    expect(fixture.tx.$queryRawUnsafe).not.toHaveBeenCalledWith(
      expect.stringContaining("UPDATE booking_participants SET status = 'FORFEITED'"),
      expect.anything(),
      expect.anything(),
    );
    expect(fixture.outbox.enqueue).not.toHaveBeenCalled();
    expect(fixture.audit.record).not.toHaveBeenCalled();
  });


  it('closes a Snap-only BALANCE attempt when Midtrans confirms no provider transaction at H-3', async () => {
    const fixture = workerFixture({
      dueAttempts: [{ id: '00000000-0000-4000-8000-000000000007' }],
      reconcileResult: { outcome: 'STATUS_NOT_AVAILABLE' },
      attemptStatuses: [{ status: 'CANCELLED' }],
    });
    await fixture.worker.processBatch();

    expect(fixture.attempts.closeUninitiatedBalanceAttemptAtDeadline).toHaveBeenCalledWith(
      '00000000-0000-4000-8000-000000000007',
      expect.any(String),
    );
    expect(fixture.outbox.enqueue).toHaveBeenCalled();
    expect(fixture.audit.record).toHaveBeenCalledWith(expect.anything(), expect.objectContaining({
      action: 'PAYMENT_H3_FORFEITURE_COMPLETED',
    }));
  });

  it('defers forfeiture when a PaymentAttempt is in an unresolved exception state', async () => {
    const fixture = workerFixture({
      attemptStatuses: [{ id: '00000000-0000-4000-8000-000000000001', status: 'EXCEPTION' }],
      exceptions: [{
        payment_attempt_id: '00000000-0000-4000-8000-000000000001',
        exception_code: 'PAYMENT_AMOUNT_OR_CURRENCY_MISMATCH',
        status: 'OPEN',
      }],
    });
    await fixture.worker.processBatch();

    expect(fixture.allocation.getRemainingActiveParticipantShares).not.toHaveBeenCalled();
    expect(fixture.outbox.enqueue).not.toHaveBeenCalled();
    expect(fixture.audit.record).not.toHaveBeenCalled();
  });


  it('continues H-3 forfeiture after an EXCEPTION has been formally closed', async () => {
    const fixture = workerFixture({
      attemptStatuses: [{ id: '00000000-0000-4000-8000-000000000001', status: 'EXCEPTION' }],
      exceptions: [{
        payment_attempt_id: '00000000-0000-4000-8000-000000000001',
        exception_code: 'PAYMENT_AMOUNT_OR_CURRENCY_MISMATCH',
        status: 'CLOSED',
      }],
    });
    await fixture.worker.processBatch();

    expect(fixture.allocation.getRemainingActiveParticipantShares).toHaveBeenCalled();
    expect(fixture.outbox.enqueue).toHaveBeenCalled();
    expect(fixture.audit.record).toHaveBeenCalledWith(expect.anything(), expect.objectContaining({
      action: 'PAYMENT_H3_FORFEITURE_COMPLETED',
    }));
  });

  it('keeps a known LATE_SUCCESS as a financial exception while forfeiting the unpaid participant', async () => {
    const fixture = workerFixture({
      attemptStatuses: [{ id: '00000000-0000-4000-8000-000000000001', status: 'LATE_SUCCESS' }],
      exceptions: [{ payment_attempt_id: '00000000-0000-4000-8000-000000000001', exception_code: 'BALANCE_PAYMENT_AFTER_BUSINESS_DEADLINE' }],
    });
    await fixture.worker.processBatch();

    expect(fixture.tx.$queryRawUnsafe).toHaveBeenCalledWith(
      expect.stringContaining("UPDATE booking_participants SET status = 'FORFEITED'"),
      participantId,
      candidate.booking_id,
    );
    expect(fixture.outbox.enqueue).toHaveBeenCalled();
    expect(fixture.audit.record).toHaveBeenCalledWith(expect.anything(), expect.objectContaining({
      action: 'PAYMENT_H3_FORFEITURE_COMPLETED',
      entityType: 'PAYMENT_OBLIGATION',
    }));
  });

  it('records a durable no-unpaid-balance evaluation instead of rescanning the Booking every minute', async () => {
    const fixture = workerFixture({
      remainingShares: [{ participantId, amountMinor: 0n }],
    });
    await fixture.worker.processBatch();

    expect(fixture.tx.$queryRawUnsafe).not.toHaveBeenCalledWith(
      expect.stringContaining("UPDATE booking_participants SET status = 'FORFEITED'"),
      expect.anything(),
      expect.anything(),
    );
    expect(fixture.audit.record).toHaveBeenCalledWith(expect.anything(), expect.objectContaining({
      action: 'PAYMENT_H3_FORFEITURE_NO_UNPAID_BALANCE',
      entityType: 'PAYMENT_OBLIGATION',
    }));
    expect(fixture.tx.$queryRawUnsafe).toHaveBeenCalledWith(
      expect.stringContaining("metadata->>'departureId'"),
      candidate.payment_obligation_id,
      ['PAYMENT_H3_FORFEITURE_COMPLETED', 'PAYMENT_H3_FORFEITURE_NO_UNPAID_BALANCE'],
      candidate.departure_id,
      new Date('2026-12-20T00:00:00Z').getTime(),
    );
    expect(fixture.outbox.enqueue).not.toHaveBeenCalled();
  });

  it('defers forfeiture when an open BALANCE PaymentException is not a known late receipt', async () => {
    const fixture = workerFixture({
      attemptStatuses: [{ id: '00000000-0000-4000-8000-000000000001', status: 'SETTLED' }],
      exceptions: [{ payment_attempt_id: '00000000-0000-4000-8000-000000000001', exception_code: 'MIDTRANS_REVERSAL_REVIEW' }],
    });
    await fixture.worker.processBatch();

    expect(fixture.allocation.getRemainingActiveParticipantShares).not.toHaveBeenCalled();
    expect(fixture.outbox.enqueue).not.toHaveBeenCalled();
    expect(fixture.audit.record).not.toHaveBeenCalled();
    const exceptionQuery = fixture.transactionQueries.find(sql => sql.includes('FROM payment_exceptions'));
    expect(exceptionQuery).toContain('payment_stage, exception_code, status');
  });

  it('does not forfeit participants when the Departure is no longer PUBLISHED', async () => {
    const fixture = workerFixture({ departureStatus: 'CANCELLED' });
    await fixture.worker.processBatch();

    expect(fixture.allocation.getRemainingActiveParticipantShares).not.toHaveBeenCalled();
    expect(fixture.outbox.enqueue).not.toHaveBeenCalled();
    expect(fixture.audit.record).not.toHaveBeenCalled();
  });
});
