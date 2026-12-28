import { describe, expect, it, vi } from 'vitest';
import { MeetingPointPricingService } from '../../../../src/modules/catalog/meeting-point.service.js';

const packageId = '11111111-1111-4111-8111-111111111111';
const productId = '22222222-2222-4222-8222-222222222222';
const actorId = '55555555-5555-4555-8555-555555555555';
const requestContext = { requestId: 'request-1', sourceIp: '127.0.0.1', userAgent: 'test' };

describe('MeetingPointPricingService', () => {
  it('replaces package Meeting Point fees with explicit non-negative amounts', async () => {
    const meetingPointId = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
    const mappingRow = {
      id: 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb',
      price_package_id: packageId,
      meeting_point_id: meetingPointId,
      code: 'BASE-CAMP',
      name: 'Base Camp',
      address: 'Jl. Gunung',
      amount: '0.00',
      currency: 'IDR',
      is_active: true,
    };
    const tx = {
      $queryRawUnsafe: vi
        .fn()
        .mockResolvedValueOnce([{ id: packageId, travel_product_id: productId, currency: 'IDR' }])
        .mockResolvedValueOnce([{ id: meetingPointId }])
        .mockResolvedValueOnce([mappingRow]),
      $executeRawUnsafe: vi.fn<(...args: unknown[]) => Promise<number>>(async () => 1),
    };
    const prisma = { $transaction: vi.fn(async (work: (value: typeof tx) => unknown) => work(tx)) };
    const audit = { record: vi.fn(async () => undefined) };
    const service = new MeetingPointPricingService(prisma as never, audit as never);

    await expect(
      service.replacePackageMeetingPointPrices(
        packageId,
        {
          items: [{ meetingPointId, additionalFeePerParticipant: '0', currency: 'IDR' }],
        },
        actorId,
        requestContext,
      ),
    ).resolves.toEqual({
      items: [
        {
          id: mappingRow.id,
          pricePackageId: packageId,
          meetingPointId,
          code: 'BASE-CAMP',
          name: 'Base Camp',
          address: 'Jl. Gunung',
          additionalFeePerParticipant: '0.00',
          currency: 'IDR',
          isActive: true,
        },
      ],
      revisionUpdates: [],
    });
    expect(tx.$executeRawUnsafe).toHaveBeenCalledTimes(2);
    expect(audit.record).toHaveBeenCalledWith(
      tx,
      expect.objectContaining({
        action: 'PRICING_PACKAGE_MEETING_POINTS_REPLACED',
        entityId: packageId,
      }),
    );
  });
});
