import { describe, expect, it, vi } from 'vitest';
import { AddOnPricingService } from '../../../../src/modules/catalog/add-on.service.js';

function invokePrivate<T>(service: object, name: string, ...args: unknown[]): T {
  const method = Reflect.get(service, name) as (...values: unknown[]) => T;
  return method.apply(service, args);
}

const packageId = '11111111-1111-4111-8111-111111111111';
const productId = '22222222-2222-4222-8222-222222222222';
const productAddOnId = '33333333-3333-4333-8333-333333333333';
const departureId = '44444444-4444-4444-8444-444444444444';
const actorId = '55555555-5555-4555-8555-555555555555';
const requestContext = { requestId: 'request-1', sourceIp: '127.0.0.1', userAgent: 'test' };
const now = '2026-12-20T10:00:00.000000Z';

describe('AddOnPricingService', () => {
  it('rejects duplicate package/departure eligibility pairs', () => {
    const service = new AddOnPricingService({} as never, {} as never);
    expect(() =>
      invokePrivate(service, 'normalizeEligibilityItems', [
        { pricePackageId: packageId, departureId, isAvailable: true },
        { pricePackageId: packageId, departureId, isAvailable: false },
      ]),
    ).toThrow();
    expect(invokePrivate(service, 'normalizeEligibilityItems', [])).toEqual([]);
  });

  it('replaces eligibility atomically and rejects cross-product package/departure pairs', async () => {
    const eligibilityRow = {
      id: '88888888-8888-4888-8888-888888888888',
      product_add_on_id: productAddOnId,
      travel_product_id: productId,
      price_package_id: packageId,
      package_code: 'A',
      departure_id: departureId,
      departure_reference: 'DEP-001',
      is_available: true,
      created_at: now,
      updated_at: now,
    };
    const tx = {
      $queryRawUnsafe: vi
        .fn()
        .mockResolvedValueOnce([{ id: productAddOnId }])
        .mockResolvedValueOnce([{ id: packageId }])
        .mockResolvedValueOnce([eligibilityRow]),
      $executeRawUnsafe: vi.fn<(...args: unknown[]) => Promise<number>>(async () => 1),
    };
    const prisma = { $transaction: vi.fn(async (work: (value: typeof tx) => unknown) => work(tx)) };
    const audit = { record: vi.fn(async () => undefined) };
    const service = new AddOnPricingService(prisma as never, audit as never);

    await expect(
      service.replaceProductAddOnEligibility(
        productId,
        productAddOnId,
        {
          items: [{ pricePackageId: packageId, departureId, isAvailable: true }],
        },
        actorId,
        requestContext,
      ),
    ).resolves.toEqual({
      items: [
        {
          id: eligibilityRow.id,
          productAddOnId,
          travelProductId: productId,
          pricePackageId: packageId,
          packageCode: 'A',
          departureId,
          departureReference: 'DEP-001',
          isAvailable: true,
          createdAt: now,
          updatedAt: now,
        },
      ],
      revisionUpdates: [],
    });
    expect(tx.$executeRawUnsafe).toHaveBeenCalledTimes(2);
    expect(audit.record).toHaveBeenCalledWith(
      tx,
      expect.objectContaining({
        action: 'CATALOG_PRODUCT_ADD_ON_ELIGIBILITY_REPLACED',
        entityId: productAddOnId,
      }),
    );

    const mismatchTx = {
      $queryRawUnsafe: vi
        .fn()
        .mockResolvedValueOnce([{ id: productAddOnId }])
        .mockResolvedValueOnce([]),
      $executeRawUnsafe: vi.fn<(...args: unknown[]) => Promise<number>>(async () => 1),
    };
    const mismatchPrisma = {
      $transaction: vi.fn(async (work: (value: typeof mismatchTx) => unknown) => work(mismatchTx)),
    };
    const mismatchService = new AddOnPricingService(mismatchPrisma as never, audit as never);
    await expect(
      mismatchService.replaceProductAddOnEligibility(
        productId,
        productAddOnId,
        {
          items: [{ pricePackageId: packageId, departureId, isAvailable: true }],
        },
        actorId,
        requestContext,
      ),
    ).rejects.toMatchObject({
      response: { code: 'ADD_ON_ELIGIBILITY_PRODUCT_MISMATCH' },
    });
  });

  it('replaces ProductAddOn mappings without exposing or overwriting legacy price_override', async () => {
    const addOnId = 'cccccccc-cccc-4ccc-8ccc-cccccccccccc';
    const productAddOnRow = {
      id: 'dddddddd-dddd-4ddd-8ddd-dddddddddddd',
      travel_product_id: productId,
      add_on_id: addOnId,
      code: 'PORTER',
      name: 'Porter',
      pricing_unit: 'PER_GUIDE',
      base_amount: '75000.00',
      currency: 'IDR',
      is_active: true,
      is_available: true,
      min_quantity: 0,
      max_quantity: 2,
      has_legacy_price_override: false,
    };
    const tx = {
      $queryRawUnsafe: vi
        .fn()
        .mockResolvedValueOnce([{ id: productId, status: 'DRAFT' }])
        .mockResolvedValueOnce([{ id: addOnId }])
        .mockResolvedValueOnce([productAddOnRow]),
      $executeRawUnsafe: vi.fn<(...args: unknown[]) => Promise<number>>(async () => 1),
    };
    const prisma = { $transaction: vi.fn(async (work: (value: typeof tx) => unknown) => work(tx)) };
    const audit = { record: vi.fn(async () => undefined) };
    const service = new AddOnPricingService(prisma as never, audit as never);

    await expect(
      service.replaceProductAddOns(
        productId,
        {
          items: [{ addOnId, isAvailable: true, minQuantity: 0, maxQuantity: 2 }],
        },
        actorId,
        requestContext,
      ),
    ).resolves.toEqual({
      items: [
        {
          id: productAddOnRow.id,
          travelProductId: productId,
          addOnId,
          code: 'PORTER',
          name: 'Porter',
          pricingUnit: 'PER_GUIDE',
          baseAmount: '75000.00',
          currency: 'IDR',
          addOnIsActive: true,
          isAvailable: true,
          minQuantity: 0,
          maxQuantity: 2,
          hasLegacyPriceOverride: false,
        },
      ],
      revisionUpdates: [],
    });
    expect(tx.$executeRawUnsafe).toHaveBeenCalledTimes(2);
    expect(tx.$executeRawUnsafe.mock.calls[1]?.[0]).toContain('price_override');
    expect(tx.$executeRawUnsafe.mock.calls[1]?.[0]).not.toContain('price_override = EXCLUDED');
    expect(audit.record).toHaveBeenCalledWith(
      tx,
      expect.objectContaining({
        action: 'CATALOG_PRODUCT_ADD_ONS_REPLACED',
        entityId: productId,
      }),
    );
  });
});
