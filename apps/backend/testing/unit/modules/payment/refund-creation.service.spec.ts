import { describe, expect, it, vi } from 'vitest';
import type { PrismaService } from '@zirocraft/database';
import { RefundCreationService } from '../../../../src/modules/payment/refund-creation.service.js';

const bookingId = '00000000-0000-4000-8000-000000000101';
const participantId = '00000000-0000-4000-8000-000000000102';
const requestId = '00000000-0000-4000-8000-000000000103';
const actorId = '00000000-0000-4000-8000-000000000104';
const dpId = '00000000-0000-4000-8000-000000000105';
const balanceId = '00000000-0000-4000-8000-000000000106';

function createService(
  options: {
    paidShare?: string;
    sourceBalance?: string;
    requesterType?: string;
    cancellationStatus?: string;
    participantStatus?: string;
  } = {},
) {
  const queries: Array<{ sql: string; args: unknown[] }> = [];
  const writes: Array<{ sql: string; args: unknown[] }> = [];
  const tx = {
    $queryRawUnsafe: vi.fn(async (sql: string, ...args: unknown[]) => {
      queries.push({ sql, args });
      if (sql.includes('FROM idempotency_records')) return [];
      if (sql.includes('pg_advisory_xact_lock')) return [];
      if (
        sql.includes('FROM booking_participants participant') &&
        sql.includes('booking_participant_departure_assignments')
      ) {
        return [{ departure_id: '00000000-0000-4000-8000-000000000108' }];
      }
      if (sql.includes('FROM departures WHERE id = $1::uuid FOR UPDATE'))
        return [{ id: '00000000-0000-4000-8000-000000000108' }];
      if (sql.includes('FROM bookings WHERE id = $1::uuid FOR UPDATE')) {
        return [
          { id: bookingId, booking_reference: 'NUN-B-101', status: 'CONFIRMED', currency: 'IDR' },
        ];
      }
      if (sql.includes('FROM booking_participants') && sql.includes('participant_reference = $2')) {
        return [
          {
            id: participantId,
            participant_reference: 'NUN-P-101',
            status: options.participantStatus ?? 'CANCELLED',
          },
        ];
      }
      if (sql.includes('FROM booking_cancellation_requests')) {
        return [
          {
            id: requestId,
            scope_type: 'PARTICIPANT',
            participant_id: participantId,
            status: options.cancellationStatus ?? 'APPROVED',
            requested_by_type: options.requesterType ?? 'CUSTOMER',
            requested_at: new Date('2027-01-10T02:00:00.000Z'),
          },
        ];
      }
      if (
        sql.includes('FROM refunds WHERE booking_participant_id') &&
        sql.includes('booking_cancellation_request_id')
      )
        return [];
      if (sql.includes('FROM refunds WHERE booking_participant_id') && sql.includes('status = ANY'))
        return [];
      if (sql.includes('FROM booking_participant_departure_assignments')) {
        return [
          {
            departure_id: '00000000-0000-4000-8000-000000000108',
            starts_at: new Date('2027-01-20T02:00:00.000Z'),
          },
        ];
      }
      if (sql.includes('FROM booking_refund_policy_snapshots')) {
        return [
          {
            refund_policy_id: '00000000-0000-4000-8000-000000000109',
            policy_version_snapshot: 1,
            rules_snapshot: [
              {
                min_days_before_departure: 7,
                max_days_before_departure: 13,
                refund_percentage: '50.0000',
              },
            ],
          },
        ];
      }
      if (sql.includes('FROM payment_obligations'))
        return [{ id: '00000000-0000-4000-8000-000000000110' }];
      if (
        sql.includes('FROM payment_transaction_participant_allocations') &&
        sql.includes('ORDER BY pt.id FOR UPDATE')
      )
        return [];
      if (sql.includes('AS paid_share_amount'))
        return [{ paid_share_amount: options.paidShare ?? '2000000.00' }];
      if (sql.includes('AS net_allocated_amount')) {
        return [
          {
            payment_transaction_id: dpId,
            transaction_reference: 'PT-DP-101',
            received_at: new Date('2026-12-01T03:00:00.000Z'),
            net_allocated_amount: options.sourceBalance ?? '1000000.00',
            reserved_amount: '0.00',
          },
          {
            payment_transaction_id: balanceId,
            transaction_reference: 'PT-BAL-101',
            received_at: new Date('2026-12-10T03:00:00.000Z'),
            net_allocated_amount: options.sourceBalance ?? '1000000.00',
            reserved_amount: '0.00',
          },
        ];
      }
      if (sql.includes('INSERT INTO refund_policy_calculation_snapshots'))
        return [{ id: '00000000-0000-4000-8000-000000000111' }];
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
  const outbox = { enqueue: vi.fn().mockResolvedValue({ outboxMessageId: 'outbox-101' }) };
  return {
    service: new RefundCreationService(
      prisma as unknown as PrismaService,
      audit as never,
      outbox as never,
    ),
    tx,
    queries,
    writes,
    audit,
    outbox,
  };
}

describe('RefundCreationService', () => {
  it('calculates policy entitlement from paid share and automatically reserves FIFO sources', async () => {
    const harness = createService();
    const result = await harness.service.createParticipantRefund(
      bookingId,
      {
        participantReference: 'NUN-P-101',
        bookingCancellationRequestId: requestId,
        reason: 'Customer requested cancellation through official WhatsApp.',
      },
      'refund-create-key-0001',
      actorId,
      { requestId: 'request-101' },
    );

    expect(result).toMatchObject({
      bookingReference: 'NUN-B-101',
      participantReference: 'NUN-P-101',
      status: 'REQUESTED',
      requestedAmount: '1000000',
      currency: 'IDR',
      policyTimezone: 'Asia/Jakarta',
      daysBeforeDeparture: 10,
      refundPercentage: '50.0000',
      sourceAllocations: [{ paymentTransactionReference: 'PT-DP-101', sourceAmount: '1000000' }],
    });
    const refundInsert = harness.writes.find((item) => item.sql.includes('INSERT INTO refunds'));
    const sourceInsert = harness.writes.find((item) =>
      item.sql.includes('INSERT INTO refund_payment_transaction_sources'),
    );
    expect(refundInsert?.args[2]).toBe(participantId);
    expect(refundInsert?.args[7]).toBe('1000000');
    expect(sourceInsert?.args[1]).toBe(dpId);
    expect(sourceInsert?.args[2]).toBe('1000000');
    expect(harness.audit.record).toHaveBeenCalledOnce();
    expect(harness.outbox.enqueue).toHaveBeenCalledOnce();
  });

  it('fails closed when the participant source balance cannot cover the calculated entitlement', async () => {
    const harness = createService({ paidShare: '2000000.00', sourceBalance: '100.00' });
    await expect(
      harness.service.createParticipantRefund(
        bookingId,
        {
          participantReference: 'NUN-P-101',
          bookingCancellationRequestId: requestId,
          reason: 'Customer requested cancellation through official WhatsApp.',
        },
        'refund-create-key-0002',
        actorId,
        { requestId: 'request-102' },
      ),
    ).rejects.toMatchObject({ response: { code: 'REFUND_SOURCE_BALANCE_INSUFFICIENT' } });
    expect(harness.writes.some((item) => item.sql.includes('INSERT INTO refunds'))).toBe(false);
    expect(
      harness.writes.some((item) =>
        item.sql.includes('INSERT INTO refund_policy_calculation_snapshots'),
      ),
    ).toBe(false);
  });

  it('uses the recorded customer request timestamp and rejects Admin-entered request records', async () => {
    const harness = createService({ requesterType: 'ADMIN' });
    await expect(
      harness.service.createParticipantRefund(
        bookingId,
        {
          participantReference: 'NUN-P-101',
          bookingCancellationRequestId: requestId,
          reason: 'Customer requested cancellation through official WhatsApp.',
        },
        'refund-create-key-0003',
        actorId,
        { requestId: 'request-103' },
      ),
    ).rejects.toMatchObject({ response: { code: 'REFUND_CANCELLATION_REQUEST_NOT_APPROVED' } });
    expect(harness.writes.some((item) => item.sql.includes('INSERT INTO refunds'))).toBe(false);
  });
});
