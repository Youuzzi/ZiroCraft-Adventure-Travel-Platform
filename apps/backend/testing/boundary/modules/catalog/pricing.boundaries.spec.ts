import { describe, expect, it, vi } from 'vitest';
import { MeetingPointPricingService } from '../../../../src/modules/catalog/meeting-point.service.js';
import { AddOnPricingService } from '../../../../src/modules/catalog/add-on.service.js';

function invokePrivate<T>(service: object, name: string, ...args: unknown[]): T {
  const method = Reflect.get(service, name) as (...values: unknown[]) => T;
  return method.apply(service, args);
}

const packageId = '11111111-1111-4111-8111-111111111111';
const productId = '22222222-2222-4222-8222-222222222222';
const actorId = '55555555-5555-4555-8555-555555555555';
const requestContext = { requestId: 'request-1', sourceIp: '127.0.0.1', userAgent: 'test' };
const now = '2026-12-20T10:00:00.000000Z';

describe('CatalogPricing shared resource boundaries', () => {
  it('validates Meeting Point coordinates, Add-on units, and full-replacement mapping bounds', () => {
    const meetingPoints = new MeetingPointPricingService({} as never, {} as never);
    const addOns = new AddOnPricingService({} as never, {} as never);
    expect(
      invokePrivate(meetingPoints, 'normalizeMeetingPointInput', {
        code: 'BASE-CAMP',
        name: 'Base Camp',
        address: 'Jl. Gunung',
        latitude: -6.2,
        longitude: 106.8,
      }),
    ).toMatchObject({ code: 'BASE-CAMP', latitude: -6.2, longitude: 106.8 });
    expect(() =>
      invokePrivate(meetingPoints, 'normalizeMeetingPointInput', {
        code: 'BASE-CAMP',
        name: 'Base Camp',
        address: 'Jl. Gunung',
        latitude: -6.2,
      }),
    ).toThrow();
    expect(
      invokePrivate(addOns, 'normalizeAddOnInput', {
        code: 'PORTER',
        name: 'Porter',
        pricingUnit: 'PER_GUIDE',
        baseAmount: '75000',
        currency: 'IDR',
      }),
    ).toMatchObject({ pricingUnit: 'PER_GUIDE', baseAmount: '75000' });
    expect(() =>
      invokePrivate(meetingPoints, 'normalizePackageMeetingPointItems', [
        { meetingPointId: packageId, additionalFeePerParticipant: '0', currency: 'IDR' },
        { meetingPointId: packageId, additionalFeePerParticipant: '1000', currency: 'IDR' },
      ]),
    ).toThrow();
    expect(() =>
      invokePrivate(addOns, 'normalizeProductAddOnItems', [
        { addOnId: packageId, isAvailable: true, minQuantity: 3, maxQuantity: 2 },
      ]),
    ).toThrow();
  });

  it('creates Meeting Point and Add-on master records with idempotency snapshots', async () => {
    const meetingPointId = 'eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee';
    const addOnId = 'ffffffff-ffff-4fff-8fff-ffffffffffff';
    const meetingPointRow = {
      id: meetingPointId,
      code: 'BASE-CAMP',
      name: 'Base Camp',
      description: null,
      address: 'Jl. Gunung',
      latitude: '-6.2000000',
      longitude: '106.8000000',
      map_url: null,
      meeting_instructions: null,
      is_active: true,
      created_at: now,
      updated_at: now,
    };
    const addOnRow = {
      id: addOnId,
      code: 'PORTER',
      name: 'Porter',
      description: null,
      pricing_unit: 'PER_GUIDE',
      base_amount: '75000.00',
      currency: 'IDR',
      is_active: true,
      created_at: now,
      updated_at: now,
    };
    const txMeetingPoint = {
      $queryRawUnsafe: vi
        .fn()
        .mockResolvedValueOnce([])
        .mockResolvedValueOnce([{ id: 'idempotency-record' }])
        .mockResolvedValueOnce([meetingPointRow]),
      $executeRawUnsafe: vi.fn<(...args: unknown[]) => Promise<number>>(async () => 1),
    };
    const txAddOn = {
      $queryRawUnsafe: vi
        .fn()
        .mockResolvedValueOnce([])
        .mockResolvedValueOnce([{ id: 'idempotency-record' }])
        .mockResolvedValueOnce([addOnRow]),
      $executeRawUnsafe: vi.fn<(...args: unknown[]) => Promise<number>>(async () => 1),
    };
    const prisma = {
      $transaction: vi
        .fn()
        .mockImplementationOnce(async (work: (value: typeof txMeetingPoint) => unknown) =>
          work(txMeetingPoint),
        )
        .mockImplementationOnce(async (work: (value: typeof txAddOn) => unknown) => work(txAddOn)),
    };
    const audit = { record: vi.fn(async () => undefined) };
    const meetingPointService = new MeetingPointPricingService(prisma as never, audit as never);
    const addOnService = new AddOnPricingService(prisma as never, audit as never);

    await expect(
      meetingPointService.createMeetingPoint(
        {
          code: 'BASE-CAMP',
          name: 'Base Camp',
          address: 'Jl. Gunung',
          latitude: -6.2,
          longitude: 106.8,
        },
        actorId,
        'meeting-point-key-01',
        requestContext,
      ),
    ).resolves.toMatchObject({
      id: meetingPointId,
      code: 'BASE-CAMP',
      name: 'Base Camp',
      isActive: true,
    });
    await expect(
      addOnService.createAddOn(
        {
          code: 'PORTER',
          name: 'Porter',
          pricingUnit: 'PER_GUIDE',
          baseAmount: '75000',
          currency: 'IDR',
        },
        actorId,
        'add-on-create-key-01',
        requestContext,
      ),
    ).resolves.toMatchObject({
      id: addOnId,
      code: 'PORTER',
      pricingUnit: 'PER_GUIDE',
      baseAmount: '75000.00',
    });
    expect(txMeetingPoint.$executeRawUnsafe).toHaveBeenCalledTimes(1);
    expect(txAddOn.$executeRawUnsafe).toHaveBeenCalledTimes(1);
  });

  it('refreshes every dependent product revision for master MeetingPoint and AddOn edits in the same transaction', async () => {
    const secondProductId = '66666666-6666-4666-8666-666666666666';
    const meetingPointId = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
    const addOnId = 'cccccccc-cccc-4ccc-8ccc-cccccccccccc';
    const meetingPointRow = {
      id: meetingPointId,
      code: 'BASE-CAMP',
      name: 'Base Camp Updated',
      description: null,
      address: 'Jl. Gunung',
      latitude: null,
      longitude: null,
      map_url: null,
      meeting_instructions: null,
      is_active: true,
      created_at: now,
      updated_at: now,
    };
    const addOnRow = {
      id: addOnId,
      code: 'PORTER',
      name: 'Porter Updated',
      description: null,
      pricing_unit: 'PER_GUIDE',
      base_amount: '80000.00',
      currency: 'IDR',
      is_active: true,
      created_at: now,
      updated_at: now,
    };
    const meetingPointTx = {
      $queryRawUnsafe: vi
        .fn()
        .mockResolvedValueOnce([meetingPointRow])
        .mockResolvedValueOnce([{ id: productId }, { id: secondProductId }]),
      $executeRawUnsafe: vi.fn<(...args: unknown[]) => Promise<number>>(async () => 1),
    };
    const addOnTx = {
      $queryRawUnsafe: vi
        .fn()
        .mockResolvedValueOnce([addOnRow])
        .mockResolvedValueOnce([{ id: productId }, { id: secondProductId }]),
      $executeRawUnsafe: vi.fn<(...args: unknown[]) => Promise<number>>(async () => 1),
    };
    const prisma = {
      $transaction: vi
        .fn()
        .mockImplementationOnce(async (work: (value: typeof meetingPointTx) => unknown) =>
          work(meetingPointTx),
        )
        .mockImplementationOnce(async (work: (value: typeof addOnTx) => unknown) => work(addOnTx)),
    };
    const audit = { record: vi.fn(async () => undefined) };
    const revisionUpdate = {
      productId,
      revisionId: '77777777-7777-4777-8777-777777777777',
      revisionNumber: 4,
    };
    const revisions = { refreshDrafts: vi.fn(async () => [revisionUpdate]) };
    const meetingPointService = new MeetingPointPricingService(
      prisma as never,
      audit as never,
      revisions as never,
    );
    const addOnService = new AddOnPricingService(
      prisma as never,
      audit as never,
      revisions as never,
    );

    await expect(
      meetingPointService.updateMeetingPoint(
        meetingPointId,
        {
          expectedUpdatedAt: now,
          name: 'Base Camp Updated',
          address: 'Jl. Gunung',
          isActive: true,
        },
        actorId,
        requestContext,
      ),
    ).resolves.toMatchObject({
      id: meetingPointId,
      name: 'Base Camp Updated',
      revisionUpdates: [revisionUpdate],
    });
    expect(revisions.refreshDrafts).toHaveBeenNthCalledWith(
      1,
      meetingPointTx,
      [productId, secondProductId],
      actorId,
      requestContext,
    );

    await expect(
      addOnService.updateAddOn(
        addOnId,
        {
          expectedUpdatedAt: now,
          name: 'Porter Updated',
          pricingUnit: 'PER_GUIDE',
          baseAmount: '80000',
          currency: 'IDR',
          isActive: true,
        },
        actorId,
        requestContext,
      ),
    ).resolves.toMatchObject({
      id: addOnId,
      name: 'Porter Updated',
      revisionUpdates: [revisionUpdate],
    });
    expect(revisions.refreshDrafts).toHaveBeenNthCalledWith(
      2,
      addOnTx,
      [productId, secondProductId],
      actorId,
      requestContext,
    );
    expect(audit.record).toHaveBeenCalledTimes(2);
  });
});
