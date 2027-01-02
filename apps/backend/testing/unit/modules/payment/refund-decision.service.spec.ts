import { describe, expect, it, vi } from 'vitest';
import type { PrismaService } from '@zirocraft/database';
import { RefundDecisionService } from '../../../../src/modules/payment/refund-decision.service.js';

const refundId = '00000000-0000-4000-8000-000000000201';
const bookingId = '00000000-0000-4000-8000-000000000202';
const actorId = '00000000-0000-4000-8000-000000000203';

function harness(
  status = 'REQUESTED',
  cancellationStatus = 'APPROVED',
  participantStatus = 'CANCELLED',
  departureCancellationRemedyId: string | null = null,
) {
  const writes: Array<{ sql: string; args: unknown[] }> = [];
  const tx = {
    $queryRawUnsafe: vi.fn(async (sql: string) => {
      if (sql.includes('FROM idempotency_records')) return [];
      if (sql.includes('SELECT booking_id::text AS booking_id FROM refunds'))
        return [{ booking_id: bookingId }];
      if (sql.includes('FROM bookings WHERE id = $1::uuid FOR UPDATE')) {
        return [{ id: bookingId, booking_reference: 'NUN-B-201' }];
      }
      if (sql.includes('FROM refunds refund JOIN bookings')) {
        return [
          {
            id: refundId,
            booking_id: bookingId,
            booking_reference: 'NUN-B-201',
            participant_reference: 'NUN-P-201',
            booking_participant_id: '00000000-0000-4000-8000-000000000204',
            booking_cancellation_request_id: departureCancellationRemedyId
              ? null
              : '00000000-0000-4000-8000-000000000205',
            departure_cancellation_remedy_id: departureCancellationRemedyId,
            status,
            requested_amount: '500000.00',
            currency: 'IDR',
          },
        ];
      }
      if (sql.includes('FROM booking_cancellation_requests cancellation'))
        return [
          {
            status: cancellationStatus,
            requested_by_type: 'CUSTOMER',
            scope_type: 'PARTICIPANT',
            participant_id: '00000000-0000-4000-8000-000000000204',
            participant_status: participantStatus,
          },
        ];
      if (sql.includes('UPDATE refunds SET status'))
        return [{ decided_at: new Date('2026-12-25T08:00:00.000Z') }];
      return [];
    }),
    $executeRawUnsafe: vi.fn(async (sql: string, ...args: unknown[]) => {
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
  const audit = { record: vi.fn().mockResolvedValue(undefined) };
  const outbox = {
    enqueue: vi.fn().mockResolvedValue({ outboxMessageId: 'outbox-refund-decision' }),
  };
  return {
    service: new RefundDecisionService(
      prisma as unknown as PrismaService,
      audit as never,
      outbox as never,
    ),
    tx,
    writes,
    audit,
    outbox,
  };
}

describe('RefundDecisionService', () => {
  it('approves the full server-calculated amount without accepting a client amount', async () => {
    const h = harness();
    const result = await h.service.decide(
      refundId,
      { decision: 'APPROVED', decisionReason: 'Policy verified against the immutable snapshot.' },
      'refund-decision-key-0001',
      actorId,
      { requestId: 'refund-decision-201' },
    );
    expect(result).toMatchObject({
      refundId,
      status: 'APPROVED',
      approvedAmount: '500000.00',
      requestedAmount: '500000.00',
    });
    expect(h.tx.$queryRawUnsafe).toHaveBeenCalledWith(
      expect.stringContaining('SELECT 1::integer AS locked FROM (SELECT pg_advisory_xact_lock'),
      'payment.refund.decision:refund-decision-key-0001',
    );
    expect(h.tx.$queryRawUnsafe).toHaveBeenCalledWith(
      expect.stringContaining(
        "approved_amount = CASE WHEN $2::varchar = 'APPROVED' THEN requested_amount",
      ),
      refundId,
      'APPROVED',
      actorId,
      'Policy verified against the immutable snapshot.',
    );
    expect(h.audit.record).toHaveBeenCalledOnce();
    expect(h.outbox.enqueue).toHaveBeenCalledOnce();
  });

  it('does not approve a customer Refund while its cancellation is pending', async () => {
    const h = harness('REQUESTED', 'SUBMITTED', 'ACTIVE');
    await expect(
      h.service.decide(
        refundId,
        {
          decision: 'APPROVED',
          decisionReason: 'Policy verified but cancellation is still pending.',
        },
        'refund-decision-pending-0001',
        actorId,
        { requestId: 'refund-decision-pending-001' },
      ),
    ).rejects.toMatchObject({ response: { code: 'REFUND_CANCELLATION_REQUEST_NOT_APPROVED' } });
    expect(h.writes.some((item) => item.sql.includes('UPDATE refunds SET status'))).toBe(false);
    expect(h.audit.record).not.toHaveBeenCalled();
    expect(h.outbox.enqueue).not.toHaveBeenCalled();
  });

  it('rejects without creating an approved amount', async () => {
    const h = harness();
    const result = await h.service.decide(
      refundId,
      {
        decision: 'REJECTED',
        decisionReason: 'Request does not satisfy the verified cancellation facts.',
      },
      'refund-decision-key-0002',
      actorId,
      { requestId: 'refund-decision-202' },
    );
    expect(result).toMatchObject({ status: 'REJECTED', approvedAmount: null });
    expect(h.tx.$queryRawUnsafe).toHaveBeenCalledWith(
      expect.stringContaining('UPDATE refunds SET status'),
      refundId,
      'REJECTED',
      actorId,
      'Request does not satisfy the verified cancellation facts.',
    );
  });

  it('cannot reject a FULL_REFUND remedy granted for operator cancellation', async () => {
    const h = harness('REQUESTED', 'APPROVED', 'CANCELLED', '00000000-0000-4000-8000-000000000206');
    await expect(
      h.service.decide(
        refundId,
        { decision: 'REJECTED', decisionReason: 'Operator cancellation remedy is guaranteed.' },
        'refund-decision-operator-0001',
        actorId,
        { requestId: 'refund-decision-operator-001' },
      ),
    ).rejects.toMatchObject({
      response: { code: 'OPERATOR_CANCELLATION_REFUND_MUST_BE_FULFILLED' },
    });
    expect(h.writes.some((item) => item.sql.includes('UPDATE refunds SET status'))).toBe(false);
    expect(h.audit.record).not.toHaveBeenCalled();
    expect(h.outbox.enqueue).not.toHaveBeenCalled();
  });

  it('does not allow a second decision after the Refund leaves REQUESTED', async () => {
    const h = harness('APPROVED');
    await expect(
      h.service.decide(
        refundId,
        { decision: 'REJECTED', decisionReason: 'Second decision must be blocked.' },
        'refund-decision-key-0003',
        actorId,
        { requestId: 'refund-decision-203' },
      ),
    ).rejects.toMatchObject({ response: { code: 'REFUND_NOT_DECISION_PENDING' } });
    expect(h.audit.record).not.toHaveBeenCalled();
    expect(h.outbox.enqueue).not.toHaveBeenCalled();
  });
});
