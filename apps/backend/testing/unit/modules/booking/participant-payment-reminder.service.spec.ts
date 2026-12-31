import { describe, expect, it, vi } from 'vitest';
import { ParticipantPaymentReminderService } from '../../../../src/modules/booking/participant-payment-reminder.service.js';

describe('ParticipantPaymentReminderService', () => {
  it('returns only active DP participants with an outstanding share and audits each PII read without storing contact data', async () => {
    const candidates = [
      {
        participantId: '11111111-1111-4111-8111-111111111111',
        bookingId: '22222222-2222-4222-8222-222222222222',
        departureId: '33333333-3333-4333-8333-333333333333',
        participantReference: 'PAX-ONE',
        bookingReference: 'NUN-ONE',
        departureReference: 'DEP-ONE',
        departureStartsAt: new Date('2027-01-10T01:00:00.000Z'),
        balanceDueAt: new Date('2027-01-07T16:59:00.000Z'),
        currency: 'IDR',
      },
      {
        participantId: '44444444-4444-4444-8444-444444444444',
        bookingId: '22222222-2222-4222-8222-222222222222',
        departureId: '33333333-3333-4333-8333-333333333333',
        participantReference: 'PAX-TWO',
        bookingReference: 'NUN-ONE',
        departureReference: 'DEP-ONE',
        departureStartsAt: new Date('2027-01-10T01:00:00.000Z'),
        balanceDueAt: new Date('2027-01-07T16:59:00.000Z'),
        currency: 'IDR',
      },
    ];
    const query = vi
      .fn()
      .mockResolvedValueOnce(candidates)
      .mockResolvedValueOnce([
        {
          participantId: candidates[0]!.participantId,
          participantName: null,
          participantNameCiphertext: 'encrypted-participant-name',
          phoneCiphertext: 'ciphertext',
        },
      ]);
    const execute = vi.fn().mockResolvedValue(undefined);
    const tx = { $queryRawUnsafe: query, $executeRaw: execute };
    const prisma = {
      $transaction: vi.fn(async (callback: (transaction: typeof tx) => Promise<unknown>) =>
        callback(tx),
      ),
    };
    const allocation = {
      getRemainingActiveParticipantShares: vi.fn().mockResolvedValue([
        { participantId: candidates[0]!.participantId, amountMinor: 2500n },
        { participantId: candidates[1]!.participantId, amountMinor: 0n },
      ]),
    };
    const audit = { record: vi.fn().mockResolvedValue(undefined) };
    const pii = { decrypt: vi.fn().mockReturnValue('Peserta Satu') };
    const service = new ParticipantPaymentReminderService(
      prisma as never,
      allocation as never,
      audit as never,
      { reveal: vi.fn().mockReturnValue('+628123456789') } as never,
      pii as never,
    );

    const result = await service.list('55555555-5555-4555-8555-555555555555', {
      requestId: 'request-1',
      sourceIp: '127.0.0.1',
      userAgent: 'test',
    });

    expect(result.data).toHaveLength(1);
    expect(result.data[0]).toMatchObject({
      participantReference: 'PAX-ONE',
      participantName: 'Peserta Satu',
      phone: '+628123456789',
      remainingAmount: '2500',
      currency: 'IDR',
    });
    expect(result.meta).toMatchObject({ window: 'H-7..H-3', timezone: 'Asia/Jakarta', count: 1 });
    expect(query.mock.calls[0]?.[0]).toContain('Asia/Jakarta');
    expect(query.mock.calls[0]?.[0]).toContain(' - 5');
    expect(query.mock.calls[0]?.[0]).toContain(' - 1');
    expect(query).toHaveBeenCalledTimes(2);
    expect(query.mock.calls[1]?.[0]).toContain('booking_participants');
    expect(query.mock.calls[1]?.[0]).toContain(
      'CASE WHEN full_name_ciphertext IS NULL THEN full_name ELSE NULL END',
    );
    expect(pii.decrypt).toHaveBeenCalledWith('encrypted-participant-name', 'PARTICIPANT_NAME');
    expect(allocation.getRemainingActiveParticipantShares).toHaveBeenCalledTimes(1);
    expect(audit.record).toHaveBeenCalledTimes(1);
    expect(audit.record.mock.calls[0]?.[1]).toMatchObject({
      action: 'PARTICIPANT_PII_REMINDER_LIST_READ',
      entityId: candidates[0]!.participantId,
      actorUserId: '55555555-5555-4555-8555-555555555555',
    });
    expect(JSON.stringify(audit.record.mock.calls[0]?.[1])).not.toContain('+628123456789');
  });
});
