import { describe, expect, it, vi } from 'vitest';
import type { PrismaService } from '@zirocraft/database';
import { BookingCancellationService } from '../../../../src/modules/booking/cancellation.service.js';

describe('BookingCancellationService', () => {
  it('records a participant-scoped customer request without changing Booking or participant lifecycle', async () => {
    const bookingId = '00000000-0000-4000-8000-000000000101';
    const participantId = '00000000-0000-4000-8000-000000000102';
    const participantReference = 'NUN-P-101';
    const requestedAt = new Date(Date.now() - 60_000);
    const queries: Array<{ sql: string; args: unknown[] }> = [];
    const tx = {
      $queryRawUnsafe: vi.fn(async (sql: string, ...args: unknown[]) => {
        queries.push({ sql, args });
        if (sql.includes('FROM idempotency_records')) return [];
        if (sql.includes('FROM bookings WHERE id = $1::uuid FOR UPDATE')) {
          return [
            {
              id: bookingId,
              booking_reference: 'NUN-B-101',
              status: 'CONFIRMED',
              created_at: new Date('2026-12-20T00:00:00.000Z'),
            },
          ];
        }
        if (sql.includes('FROM booking_participants') && sql.includes('ORDER BY id FOR UPDATE')) {
          return [
            { id: participantId, participant_reference: participantReference, status: 'ACTIVE' },
          ];
        }
        if (sql.includes('FROM booking_participant_departure_assignments assignment')) {
          return [
            {
              participant_id: participantId,
              departure_id: '00000000-0000-4000-8000-000000000104',
              departure_reference: 'DEP-101',
              starts_at: new Date('2027-01-20T02:00:00.000Z'),
            },
          ];
        }
        if (sql.includes('FROM booking_cancellation_requests')) return [];
        if (sql.includes('INSERT INTO booking_cancellation_requests'))
          return [{ requested_at: requestedAt }];
        return [];
      }),
      $executeRawUnsafe: vi.fn().mockResolvedValue(1),
    };
    const prisma = {
      $transaction: vi.fn(async (callback: (transaction: typeof tx) => Promise<unknown>) =>
        callback(tx),
      ),
    };
    const audit = { record: vi.fn().mockResolvedValue(undefined) };
    const outbox = { enqueue: vi.fn().mockResolvedValue({ outboxMessageId: 'outbox-101' }) };
    const service = new BookingCancellationService(
      prisma as unknown as PrismaService,
      audit as never,
      outbox as never,
    );

    const result = await service.createRequest(
      bookingId,
      {
        scopeType: 'PARTICIPANT',
        participantReference,
        requestedByType: 'CUSTOMER',
        requestReceivedAt: requestedAt.toISOString(),
        reasonCategory: 'PERSONAL',
        reason: 'Customer requested cancellation via official WhatsApp.',
      },
      'cancellation-request-key-101',
      '00000000-0000-4000-8000-000000000105',
      { requestId: 'request-101' },
    );

    expect(
      queries.some((query) =>
        query.sql.includes('SELECT 1::integer AS locked FROM (SELECT pg_advisory_xact_lock'),
      ),
    ).toBe(true);
    expect(result).toMatchObject({
      cancellationRequestId: expect.any(String),
      bookingReference: 'NUN-B-101',
      scopeType: 'PARTICIPANT',
      participantReference,
      status: 'SUBMITTED',
      requestedAt: requestedAt.toISOString(),
    });
    const insert = queries.find((query) =>
      query.sql.includes('INSERT INTO booking_cancellation_requests'),
    );
    expect(insert?.args[2]).toBe('PARTICIPANT');
    expect(insert?.args[3]).toBe(participantId);
    expect(insert?.args[5]).toBeNull(); // Customer has no public User account; Admin actor is audited separately.
    expect(JSON.parse(String(insert?.args[9]))).toMatchObject({
      version: 1,
      state: 'PENDING_REVIEW',
      participantReferences: [participantReference],
      policy: 'NOT_EVALUATED_UNTIL_ADMIN_REVIEW',
    });
    expect(queries.some((query) => query.sql.includes('UPDATE bookings'))).toBe(false);
    expect(queries.some((query) => query.sql.includes('UPDATE booking_participants'))).toBe(false);
    expect(audit.record).toHaveBeenCalledOnce();
    expect(outbox.enqueue).toHaveBeenCalledOnce();
  });

  it('rejects a cancellation request atomically without changing Booking or participant lifecycle', async () => {
    const bookingId = '00000000-0000-4000-8000-000000000201';
    const requestId = '00000000-0000-4000-8000-000000000202';
    const reviewedAt = new Date('2026-12-25T10:00:00.000Z');
    const queries: string[] = [];
    const tx = {
      $queryRawUnsafe: vi.fn(async (sql: string) => {
        queries.push(sql);
        if (sql.includes('FROM idempotency_records')) return [];
        if (sql.includes('FROM bookings WHERE id = $1::uuid FOR UPDATE')) {
          return [{ id: bookingId, booking_reference: 'NUN-B-201' }];
        }
        if (sql.includes('FROM booking_cancellation_requests WHERE id = $1::uuid')) {
          return [
            {
              id: requestId,
              status: 'SUBMITTED',
              scope_type: 'PARTICIPANT',
              participant_id: '00000000-0000-4000-8000-000000000203',
              policy_evaluation_snapshot: { version: 1, state: 'PENDING_REVIEW' },
            },
          ];
        }
        if (sql.includes('UPDATE booking_cancellation_requests'))
          return [{ reviewed_at: reviewedAt }];
        return [];
      }),
      $executeRawUnsafe: vi.fn().mockResolvedValue(1),
    };
    const prisma = {
      $transaction: vi.fn(async (callback: (transaction: typeof tx) => Promise<unknown>) =>
        callback(tx),
      ),
    };
    const audit = { record: vi.fn().mockResolvedValue(undefined) };
    const outbox = { enqueue: vi.fn().mockResolvedValue({ outboxMessageId: 'outbox-201' }) };
    const service = new BookingCancellationService(
      prisma as unknown as PrismaService,
      audit as never,
      outbox as never,
    );

    const result = await service.reviewRequest(
      bookingId,
      requestId,
      {
        decision: 'REJECTED',
        decisionReason: 'Customer request does not meet the cancellation requirements.',
      },
      'cancellation-review-key-201',
      '00000000-0000-4000-8000-000000000204',
      { requestId: 'request-review-201' },
    );

    expect(
      queries.some((sql) =>
        sql.includes('SELECT 1::integer AS locked FROM (SELECT pg_advisory_xact_lock'),
      ),
    ).toBe(true);
    expect(result).toMatchObject({
      cancellationRequestId: requestId,
      bookingReference: 'NUN-B-201',
      status: 'REJECTED',
      decision: 'REJECTED',
      reviewedAt: reviewedAt.toISOString(),
      policyEvaluationSnapshot: {
        version: 1,
        state: 'REJECTED',
        decision: 'REJECTED',
        policy: 'NOT_EVALUATED_FOR_REJECTION',
      },
    });
    expect(queries.some((sql) => sql.includes("SET status = 'REJECTED'"))).toBe(true);
    expect(queries.some((sql) => sql.includes('UPDATE bookings'))).toBe(false);
    expect(queries.some((sql) => sql.includes('UPDATE booking_participants'))).toBe(false);
    expect(audit.record).toHaveBeenCalledOnce();
    expect(outbox.enqueue).toHaveBeenCalledOnce();
  });

  it('keeps cancellation approval blocked until the canonical refund workflow is ready', async () => {
    const service = new BookingCancellationService(
      {} as PrismaService,
      { record: vi.fn() } as never,
      { enqueue: vi.fn() } as never,
    );
    await expect(
      service.reviewRequest(
        '00000000-0000-4000-8000-000000000301',
        '00000000-0000-4000-8000-000000000302',
        { decision: 'APPROVED', decisionReason: 'Reviewed and approved under current policy.' },
        'cancellation-review-key-301',
        '00000000-0000-4000-8000-000000000303',
        { requestId: 'request-review-301' },
      ),
    ).rejects.toMatchObject({
      response: { code: 'CANCELLATION_APPROVAL_BLOCKED_REFUND_WORKFLOW_NOT_READY' },
    });
  });
});
