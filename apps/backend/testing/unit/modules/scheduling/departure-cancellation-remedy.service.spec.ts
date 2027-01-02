import { describe, expect, it, vi } from 'vitest';
import type { PrismaService } from '@zirocraft/database';
import { PaymentAllocationService } from '../../../../src/modules/payment/allocation.service.js';
import { OperatorCancellationRefundCommandService } from '../../../../src/modules/payment/operator-cancellation-refund-command.service.js';
import { DepartureCancellationRemedyService } from '../../../../src/modules/scheduling/departure-cancellation-remedy.service.js';

const eventId = '00000000-0000-4000-8000-000000000401';
const remedyId = '00000000-0000-4000-8000-000000000402';
const bookingId = '00000000-0000-4000-8000-000000000403';
const participantId = '00000000-0000-4000-8000-000000000404';
const sourceDepartureId = '00000000-0000-4000-8000-000000000405';
const sourceAssignmentId = '00000000-0000-4000-8000-000000000406';
const obligationId = '00000000-0000-4000-8000-000000000407';
const actorId = '00000000-0000-4000-8000-000000000408';
const verificationId = '00000000-0000-4000-8000-000000000414';
const transactionId = '00000000-0000-4000-8000-000000000409';

function remedyRow(status = 'PENDING') {
  return {
    id: remedyId,
    event_id: eventId,
    event_reference: 'DCE-401',
    departure_id: sourceDepartureId,
    source_assignment_id: sourceAssignmentId,
    booking_id: bookingId,
    booking_reference: 'NUN-B-401',
    participant_id: participantId,
    participant_reference: 'NUN-P-401',
    participant_status: 'ACTIVE',
    remedy_status: status,
    eligibility_status: 'ELIGIBLE',
    remedy_choice: status === 'OFFERED' ? 'OPERATOR_RESCHEDULE' : null,
    target_departure_id: null,
    target_departure_reference: null,
    target_starts_at: null,
    remedy_updated_at: new Date('2027-01-02T03:00:00.000Z'),
    travel_product_id: '00000000-0000-4000-8000-000000000410',
    price_package_id: '00000000-0000-4000-8000-000000000411',
    meeting_point_id: '00000000-0000-4000-8000-000000000412',
    booking_status: 'CONFIRMED',
    payment_plan: 'DEPOSIT_AND_BALANCE',
  };
}

describe('DepartureCancellationRemedyService', () => {
  it('creates FULL_REFUND for the participant actual allocated paid share using FIFO sources', async () => {
    const writes: Array<{ sql: string; args: unknown[] }> = [];
    const sequence: string[] = [];
    const tx = {
      $queryRawUnsafe: vi.fn(async (sql: string) => {
        if (sql.includes('SET status = $2')) sequence.push('remedy');
        if (sql.includes("UPDATE booking_participants SET status = 'CANCELLED'"))
          sequence.push('participant');
        if (sql.includes('FROM idempotency_records')) return [];
        if (sql.includes('UPDATE departure_cancellation_participant_verifications'))
          return [{ id: verificationId }];
        if (sql.includes('FROM departure_cancellation_participant_remedies remedy'))
          return [remedyRow()];
        if (sql.includes('FROM payment_obligations WHERE booking_id'))
          return [{ id: obligationId, currency: 'IDR' }];
        if (sql.includes('FROM payment_attempts attempt')) return [];
        if (sql.includes('FROM refunds WHERE booking_participant_id')) return [];
        if (sql.includes('AS paid_share')) return [{ paid_share: '1000.00' }];
        if (sql.includes('AS net_allocated'))
          return [
            {
              transaction_id: transactionId,
              received_at: new Date('2026-12-01T00:00:00.000Z'),
              net_allocated: '600.00',
              reserved: '0.00',
            },
            {
              transaction_id: '00000000-0000-4000-8000-000000000413',
              received_at: new Date('2026-12-02T00:00:00.000Z'),
              net_allocated: '400.00',
              reserved: '0.00',
            },
          ];
        if (sql.includes('SET status = $2')) return [{ id: remedyId }];
        if (sql.includes("UPDATE booking_participants SET status = 'CANCELLED'"))
          return [{ id: participantId }];
        return [];
      }),
      $executeRawUnsafe: vi.fn(async (sql: string, ...args: unknown[]) => {
        if (sql.includes('INSERT INTO refunds')) sequence.push('refund');
        writes.push({ sql, args });
        return 1;
      }),
      $executeRaw: vi.fn(),
    };
    const prisma = {
      $transaction: vi.fn(async (callback: (transaction: typeof tx) => Promise<unknown>) =>
        callback(tx),
      ),
    };
    const capacity = { joinCohort: vi.fn() };
    const audit = { record: vi.fn().mockResolvedValue(undefined) };
    const outbox = { enqueue: vi.fn().mockResolvedValue({ outboxMessageId: 'outbox-refund-401' }) };
    const operatorRefunds = new OperatorCancellationRefundCommandService(
      new PaymentAllocationService(),
      outbox as never,
    );
    const service = new DepartureCancellationRemedyService(
      prisma as unknown as PrismaService,
      capacity as never,
      operatorRefunds,
      audit as never,
      outbox as never,
    );

    const result = await service.recordChoice(
      eventId,
      'NUN-P-401',
      {
        choice: 'FULL_REFUND',
        reason: 'Participant confirmed refund after identity verification.',
        expectedUpdatedAt: '2027-01-02T03:00:00.000Z',
        verificationId,
      },
      'departure-refund-key-0001',
      actorId,
      { requestId: 'departure-refund-request-401' },
    );

    expect(result).toMatchObject({
      status: 'REFUND_REQUESTED',
      remedyChoice: 'FULL_REFUND',
      requestedAmount: '1000.00',
      sourceCount: 2,
    });
    expect(writes.some((item) => item.sql.includes('INSERT INTO refunds'))).toBe(true);
    expect(
      tx.$queryRawUnsafe.mock.calls.some((call) =>
        String(call[0]).includes('UPDATE departure_cancellation_participant_verifications'),
      ),
    ).toBe(true);
    expect(
      writes.filter((item) => item.sql.includes('INSERT INTO refund_payment_transaction_sources')),
    ).toHaveLength(2);
    expect(writes.find((item) => item.sql.includes('INSERT INTO refunds'))?.args).toContain(
      '1000.00',
    );
    expect(sequence).toEqual(['remedy', 'participant', 'refund']);
    expect(capacity.joinCohort).not.toHaveBeenCalled();
    expect(audit.record).toHaveBeenCalledOnce();
    expect(outbox.enqueue).toHaveBeenCalledOnce();
  });
  it('records a step-up Admin identity attestation scoped to one participant and FULL_REFUND action', async () => {
    const insertCalls: Array<{ sql: string; args: unknown[] }> = [];
    const tx = {
      $queryRawUnsafe: vi.fn(async (sql: string, ...args: unknown[]) => {
        if (sql.includes('FROM departure_cancellation_participant_remedies remedy'))
          return [remedyRow()];
        if (sql.includes('INSERT INTO departure_cancellation_participant_verifications')) {
          insertCalls.push({ sql, args });
          return [{ expires_at: new Date('2027-01-02T03:05:00.000Z') }];
        }
        return [];
      }),
      $executeRawUnsafe: vi.fn(),
      $executeRaw: vi.fn(),
    };
    const prisma = {
      $transaction: vi.fn(async (callback: (transaction: typeof tx) => Promise<unknown>) =>
        callback(tx),
      ),
    };
    const audit = { record: vi.fn().mockResolvedValue(undefined) };
    const service = new DepartureCancellationRemedyService(
      prisma as unknown as PrismaService,
      { joinCohort: vi.fn() } as never,
      {} as never,
      audit as never,
      { enqueue: vi.fn() } as never,
    );

    const result = await service.recordVerification(
      eventId,
      'NUN-P-401',
      {
        action: 'FULL_REFUND',
        reason: 'Identity confirmed with participant through registered WhatsApp.',
      },
      actorId,
      { requestId: 'departure-verification-request-401' },
    );

    expect(result).toMatchObject({
      action: 'FULL_REFUND',
      targetDepartureId: null,
      expiresAt: '2027-01-02T03:05:00.000Z',
    });
    expect(insertCalls).toHaveLength(1);
    expect(insertCalls[0]?.args).toEqual(
      expect.arrayContaining([remedyId, 'FULL_REFUND', null, actorId]),
    );
    expect(audit.record).toHaveBeenCalledWith(
      tx,
      expect.objectContaining({
        action: 'DEPARTURE_CANCELLATION_PARTICIPANT_VERIFIED',
        entityId: remedyId,
        actorUserId: actorId,
      }),
    );
  });

});
