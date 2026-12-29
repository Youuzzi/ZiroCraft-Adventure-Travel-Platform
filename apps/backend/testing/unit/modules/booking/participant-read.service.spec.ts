import { describe, expect, it, vi } from 'vitest';
import { ParticipantReadService } from '../../../../src/modules/booking/participant-read.service.js';

describe('ParticipantReadService', () => {
  it('returns operational participant rows without PII when contact permission is absent', async () => {
    const rows = [
      {
        participantId: '11111111-1111-4111-8111-111111111111',
        bookingId: '22222222-2222-4222-8222-222222222222',
        participantReference: 'PAX-ONE',
        participantStatus: 'ACTIVE',
        bookingReference: 'NUN-ONE',
        departureReference: 'DEP-ONE',
        departureStartsAt: new Date('2027-01-10T01:00:00.000Z'),
        assignmentStatus: 'ACTIVE',
        currency: 'IDR',
      },
    ];
    const query = vi
      .fn()
      .mockResolvedValueOnce(rows)
      .mockResolvedValueOnce([{ total: 1n }]);
    const tx = { $queryRawUnsafe: query };
    const prisma = {
      $transaction: vi.fn(async (callback: (transaction: typeof tx) => Promise<unknown>) =>
        callback(tx),
      ),
    };
    const allocation = {
      getRemainingActiveParticipantShares: vi
        .fn()
        .mockResolvedValue([{ participantId: rows[0]!.participantId, amountMinor: 2500n }]),
    };
    const audit = { record: vi.fn() };
    const pii = { decrypt: vi.fn().mockReturnValue('Peserta Satu') };
    const service = new ParticipantReadService(
      prisma as never,
      allocation as never,
      audit as never,
      { reveal: vi.fn().mockReturnValue('+628123456789') } as never,
      pii as never,
    );

    const result = await service.list(
      '33333333-3333-4333-8333-333333333333',
      false,
      {},
      {
        requestId: 'request-1',
        sourceIp: '127.0.0.1',
        userAgent: 'test',
      },
    );

    expect(result.data[0]).toMatchObject({
      participantReference: 'PAX-ONE',
      participantName: null,
      phone: null,
      remainingAmount: '2500',
      paymentStatus: 'BALANCE_DUE',
    });
    expect(query).toHaveBeenCalledTimes(2);
    expect(allocation.getRemainingActiveParticipantShares).toHaveBeenCalledOnce();
    expect(audit.record).not.toHaveBeenCalled();
  });

  it('reads and audits PII only when the caller has the dedicated permission', async () => {
    const row = {
      participantId: '11111111-1111-4111-8111-111111111111',
      bookingId: '22222222-2222-4222-8222-222222222222',
      participantReference: 'PAX-ONE',
      participantStatus: 'ACTIVE',
      bookingReference: 'NUN-ONE',
      departureReference: 'DEP-ONE',
      departureStartsAt: new Date('2027-01-10T01:00:00.000Z'),
      assignmentStatus: 'ACTIVE',
      currency: 'IDR',
    };
    const query = vi
      .fn()
      .mockResolvedValueOnce([row])
      .mockResolvedValueOnce([{ total: 1n }])
      .mockResolvedValueOnce([
        {
          participantId: row.participantId,
          participantName: 'Legacy plaintext name',
          participantNameCiphertext: 'encrypted-name',
          phoneCiphertext: 'ciphertext',
        },
      ]);
    const tx = { $queryRawUnsafe: query };
    const prisma = {
      $transaction: vi.fn(async (callback: (transaction: typeof tx) => Promise<unknown>) =>
        callback(tx),
      ),
    };
    const allocation = {
      getRemainingActiveParticipantShares: vi
        .fn()
        .mockResolvedValue([{ participantId: row.participantId, amountMinor: 0n }]),
    };
    const audit = { record: vi.fn().mockResolvedValue(undefined) };
    const service = new ParticipantReadService(
      prisma as never,
      allocation as never,
      audit as never,
      { reveal: vi.fn().mockReturnValue('+628123456789') } as never,
      { decrypt: vi.fn((ciphertext: string) => ciphertext) } as never,
    );

    const result = await service.list(
      '33333333-3333-4333-8333-333333333333',
      true,
      {},
      {
        requestId: 'request-2',
        sourceIp: '127.0.0.1',
        userAgent: 'test',
      },
    );

    expect(result.data[0]).toMatchObject({
      participantName: 'Peserta Satu',
      phone: '+628123456789',
      paymentStatus: 'PAID',
    });
    expect(pii.decrypt).toHaveBeenCalledWith('encrypted-name', 'PARTICIPANT_NAME');
    expect(query).toHaveBeenCalledTimes(3);
    expect(audit.record).toHaveBeenCalledOnce();
    expect(JSON.stringify(audit.record.mock.calls[0]?.[1])).not.toContain('+628123456789');
  });
});
