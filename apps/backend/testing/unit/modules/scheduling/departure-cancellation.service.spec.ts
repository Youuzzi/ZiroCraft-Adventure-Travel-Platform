import { describe, expect, it, vi } from 'vitest';
import type { PrismaService } from '@zirocraft/database';
import { DepartureCancellationService } from '../../../../src/modules/scheduling/departure-cancellation.service.js';

const departureId = '00000000-0000-4000-8000-000000000301';
const actorId = '00000000-0000-4000-8000-000000000302';
const bookingId = '00000000-0000-4000-8000-000000000303';

describe('DepartureCancellationService', () => {
  it('creates participant-scoped eligibility and releases source capacity in the transaction', async () => {
    const remedyInserts: unknown[][] = [];
    const tx = {
      $queryRawUnsafe: vi.fn(async (sql: string) => {
        if (sql.includes('FROM idempotency_records')) return [];
        if (sql.includes('FROM departures') && sql.includes('FOR UPDATE')) {
          return [
            {
              id: departureId,
              departure_reference: 'NUN-D-301',
              status: 'PUBLISHED',
              updated_at: new Date('2027-01-02T02:00:00.000Z'),
            },
          ];
        }
        if (sql.includes('FROM departure_cancellation_events WHERE departure_id')) return [];
        if (sql.includes('FROM booking_participants participant')) {
          return [
            {
              booking_id: bookingId,
              booking_reference: 'NUN-B-301',
              participant_id: '00000000-0000-4000-8000-000000000311',
              participant_reference: 'NUN-P-311',
              participant_status: 'ACTIVE',
              assignment_id: '00000000-0000-4000-8000-000000000321',
              assignment_status: 'ACTIVE',
              membership_active: true,
            },
            {
              booking_id: bookingId,
              booking_reference: 'NUN-B-301',
              participant_id: '00000000-0000-4000-8000-000000000312',
              participant_reference: 'NUN-P-312',
              participant_status: 'FORFEITED',
              assignment_id: '00000000-0000-4000-8000-000000000322',
              assignment_status: 'RELEASED',
              membership_active: false,
            },
            {
              booking_id: bookingId,
              booking_reference: 'NUN-B-301',
              participant_id: '00000000-0000-4000-8000-000000000313',
              participant_reference: 'NUN-P-313',
              participant_status: 'CANCELLED',
              assignment_id: '00000000-0000-4000-8000-000000000323',
              assignment_status: 'RELEASED',
              membership_active: false,
            },
          ];
        }
        if (sql.includes('INSERT INTO departure_cancellation_events'))
          return [{ cancelled_at: new Date('2027-01-02T03:00:00.000Z') }];
        if (sql.includes('UPDATE departures SET status'))
          return [{ updated_at: new Date('2027-01-02T03:00:00.000Z') }];
        if (sql.includes('FROM capacity_allocations'))
          return [{ booking_id: bookingId, allocation_sequence: 1 }];
        return [];
      }),
      $executeRawUnsafe: vi.fn(async (sql: string, ...args: unknown[]) => {
        if (sql.includes('INSERT INTO departure_cancellation_participant_remedies'))
          remedyInserts.push(args);
        return 1;
      }),
      $executeRaw: vi.fn(),
    };
    const prisma = {
      $transaction: vi.fn(async (callback: (transaction: typeof tx) => Promise<unknown>) =>
        callback(tx),
      ),
    };
    const capacity = { release: vi.fn().mockResolvedValue({ released: true, capacityUnits: 1 }) };
    const audit = { record: vi.fn().mockResolvedValue(undefined) };
    const outbox = { enqueue: vi.fn().mockResolvedValue({ outboxMessageId: 'outbox-cancel-301' }) };
    const service = new DepartureCancellationService(
      prisma as unknown as PrismaService,
      capacity as never,
      audit as never,
      outbox as never,
    );

    const result = await service.cancelDeparture(
      departureId,
      {
        reasonCategory: 'WEATHER',
        reason: 'Forecast exceeds the safe operating threshold.',
        expectedUpdatedAt: '2027-01-02T02:00:00.000Z',
      },
      'departure-cancel-key-0001',
      actorId,
      { requestId: 'departure-cancel-request-301' },
    );

    expect(result).toMatchObject({ status: 'OPEN', participantCount: 3 });
    expect(result.remedies).toEqual([
      expect.objectContaining({
        participantReference: 'NUN-P-311',
        eligibilityStatus: 'ELIGIBLE',
        status: 'PENDING',
      }),
      expect.objectContaining({
        participantReference: 'NUN-P-312',
        eligibilityStatus: 'INELIGIBLE',
        status: 'INELIGIBLE',
      }),
      expect.objectContaining({
        participantReference: 'NUN-P-313',
        eligibilityStatus: 'REVIEW_REQUIRED',
        status: 'REVIEW_REQUIRED',
      }),
    ]);
    expect(remedyInserts).toHaveLength(3);
    expect(capacity.release).toHaveBeenCalledWith(tx, {
      departureId,
      bookingId,
      allocationSequence: 1,
    });
    expect(audit.record).toHaveBeenCalledOnce();
    expect(outbox.enqueue).toHaveBeenCalledOnce();
  });
});
