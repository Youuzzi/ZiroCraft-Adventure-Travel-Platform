import { describe, expect, it, vi } from 'vitest';
import { CatalogPricingService } from './catalog-pricing.service.js';

function invokePrivate<T>(service: CatalogPricingService, name: string, ...args: unknown[]): T {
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

describe('CatalogPricingService', () => {
  it('validates exact decimal money, currency, and inclusive participant ranges', () => {
    const service = new CatalogPricingService({} as never, {} as never);
    expect(invokePrivate(service, 'validateTierInput', {
      minParticipants: 2, maxParticipants: 4, baseAmount: '125000.50', currency: 'IDR',
    })).toEqual({
      minParticipants: 2, maxParticipants: 4, baseAmount: '125000.50', currency: 'IDR',
    });
    expect(invokePrivate(service, 'validateTierInput', {
      minParticipants: 5, baseAmount: '0', currency: 'IDR',
    })).toEqual({
      minParticipants: 5, maxParticipants: null, baseAmount: '0', currency: 'IDR',
    });
    for (const value of [
      { minParticipants: 0, baseAmount: '10', currency: 'IDR' },
      { minParticipants: 4, maxParticipants: 3, baseAmount: '10', currency: 'IDR' },
      { minParticipants: 1, baseAmount: '-1', currency: 'IDR' },
      { minParticipants: 1, baseAmount: '1,000', currency: 'IDR' },
      { minParticipants: 1, baseAmount: '1000000000000', currency: 'IDR' },
      { minParticipants: 1, baseAmount: '10', currency: 'ID' },
    ]) {
      expect(() => invokePrivate(service, 'validateTierInput', value)).toThrow();
    }
  });

  it('rejects duplicate package/departure eligibility pairs', () => {
    const service = new CatalogPricingService({} as never, {} as never);
    expect(() => invokePrivate(service, 'normalizeEligibilityItems', [
      { pricePackageId: packageId, departureId, isAvailable: true },
      { pricePackageId: packageId, departureId, isAvailable: false },
    ])).toThrow();
    expect(invokePrivate(service, 'normalizeEligibilityItems', [])).toEqual([]);
  });

  it('creates a stable A/B/C package with a server-created default participant tier', async () => {
    const packageRow = {
      id: '99999999-9999-4999-8999-999999999999', travel_product_id: productId,
      code: 'A', name: 'Package A', description: null, terms: null,
      pricing_mode: 'TIERED', pricing_unit: 'PER_PARTICIPANT',
      min_participants: 1, max_participants: 4, base_amount: '250000.00', currency: 'IDR',
      is_public: false, is_active: true, valid_from: now, valid_until: null,
      created_at: now, updated_at: now,
    };
    const tx = {
      $queryRawUnsafe: vi.fn()
        .mockResolvedValueOnce([])
        .mockResolvedValueOnce([{ id: 'idempotency-record' }])
        .mockResolvedValueOnce([{ id: productId, status: 'DRAFT' }])
        .mockResolvedValueOnce([packageRow]),
      $executeRawUnsafe: vi.fn(async () => 1),
    };
    const prisma = { $transaction: vi.fn(async (work: (value: typeof tx) => unknown) => work(tx)) };
    const audit = { record: vi.fn(async () => undefined) };
    const service = new CatalogPricingService(prisma as never, audit as never);

    await expect(service.createPackage(productId, {
      code: 'A', name: 'Package A', minParticipants: 1, maxParticipants: 4,
      baseAmount: '250000.00', currency: 'IDR', validFrom: now,
    }, actorId, 'package-create-key-01', requestContext)).resolves.toMatchObject({
      id: packageRow.id, code: 'A', pricingMode: 'TIERED', pricingUnit: 'PER_PARTICIPANT',
      minParticipants: 1, maxParticipants: 4, baseAmount: '250000.00',
    });
    expect(tx.$executeRawUnsafe).toHaveBeenCalledTimes(2);
    expect(tx.$queryRawUnsafe).toHaveBeenCalledTimes(4);
    expect(audit.record).toHaveBeenCalledWith(tx, expect.objectContaining({
      action: 'PRICING_PACKAGE_CREATED', entityType: 'PRICE_PACKAGE', entityId: expect.any(String),
    }));
  });

  it('lists tiers using exact package scope and decimal-string projection', async () => {
    const query = vi.fn()
      .mockResolvedValueOnce([{ id: packageId, travel_product_id: productId, currency: 'IDR' }])
      .mockResolvedValueOnce([{
        id: '66666666-6666-4666-8666-666666666666', price_package_id: packageId,
        min_participants: 2, max_participants: 5, base_amount: '125000.00', currency: 'IDR',
        created_at: now, updated_at: now,
      }]);
    const service = new CatalogPricingService({ $queryRawUnsafe: query } as never, {} as never);

    await expect(service.listPackageTiers(packageId)).resolves.toEqual([{
      id: '66666666-6666-4666-8666-666666666666', pricePackageId: packageId,
      minParticipants: 2, maxParticipants: 5, baseAmount: '125000.00', currency: 'IDR',
      createdAt: now, updatedAt: now,
    }]);
    expect(query).toHaveBeenCalledTimes(2);
    expect(query.mock.calls[1]?.[0]).toContain('FROM price_package_tiers');
    expect(query.mock.calls[1]?.slice(1)).toEqual([packageId]);
  });

  it('creates an idempotent tier and audits the selected package', async () => {
    const tierId = '77777777-7777-4777-8777-777777777777';
    const tx = {
      $queryRawUnsafe: vi.fn()
        .mockResolvedValueOnce([])
        .mockResolvedValueOnce([{ id: 'idempotency-record' }])
        .mockResolvedValueOnce([{ id: packageId, travel_product_id: productId, currency: 'IDR' }])
        .mockResolvedValueOnce([{
          id: tierId, price_package_id: packageId, min_participants: 2, max_participants: 4,
          base_amount: '125000.00', currency: 'IDR', created_at: now, updated_at: now,
        }]),
      $executeRawUnsafe: vi.fn(async () => 1),
    };
    const prisma = { $transaction: vi.fn(async (work: (value: typeof tx) => unknown) => work(tx)) };
    const audit = { record: vi.fn(async () => undefined) };
    const service = new CatalogPricingService(prisma as never, audit as never);

    await expect(service.createPackageTier(packageId, {
      minParticipants: 2, maxParticipants: 4, baseAmount: '125000.00', currency: 'IDR',
    }, actorId, 'tier-create-key-01', requestContext)).resolves.toMatchObject({
      id: tierId, pricePackageId: packageId, minParticipants: 2, maxParticipants: 4,
      baseAmount: '125000.00', currency: 'IDR',
    });
    expect(tx.$queryRawUnsafe).toHaveBeenCalledTimes(4);
    expect(tx.$executeRawUnsafe).toHaveBeenCalledTimes(1);
    expect(audit.record).toHaveBeenCalledWith(tx, expect.objectContaining({
      action: 'PRICING_PACKAGE_TIER_CREATED', entityId: expect.any(String),
    }));
  });

  it('replaces eligibility atomically and rejects cross-product package/departure pairs', async () => {
    const eligibilityRow = {
      id: '88888888-8888-4888-8888-888888888888', product_add_on_id: productAddOnId,
      travel_product_id: productId, price_package_id: packageId, package_code: 'A',
      departure_id: departureId, departure_reference: 'DEP-001', is_available: true,
      created_at: now, updated_at: now,
    };
    const tx = {
      $queryRawUnsafe: vi.fn()
        .mockResolvedValueOnce([{ id: productAddOnId }])
        .mockResolvedValueOnce([{ id: packageId }])
        .mockResolvedValueOnce([eligibilityRow]),
      $executeRawUnsafe: vi.fn(async () => 1),
    };
    const prisma = { $transaction: vi.fn(async (work: (value: typeof tx) => unknown) => work(tx)) };
    const audit = { record: vi.fn(async () => undefined) };
    const service = new CatalogPricingService(prisma as never, audit as never);

    await expect(service.replaceProductAddOnEligibility(productId, productAddOnId, {
      items: [{ pricePackageId: packageId, departureId, isAvailable: true }],
    }, actorId, requestContext)).resolves.toEqual([{
      id: eligibilityRow.id, productAddOnId, travelProductId: productId,
      pricePackageId: packageId, packageCode: 'A', departureId,
      departureReference: 'DEP-001', isAvailable: true, createdAt: now, updatedAt: now,
    }]);
    expect(tx.$executeRawUnsafe).toHaveBeenCalledTimes(2);
    expect(audit.record).toHaveBeenCalledWith(tx, expect.objectContaining({
      action: 'CATALOG_PRODUCT_ADD_ON_ELIGIBILITY_REPLACED', entityId: productAddOnId,
    }));

    const mismatchTx = {
      $queryRawUnsafe: vi.fn()
        .mockResolvedValueOnce([{ id: productAddOnId }])
        .mockResolvedValueOnce([]),
      $executeRawUnsafe: vi.fn(async () => 1),
    };
    const mismatchPrisma = { $transaction: vi.fn(async (work: (value: typeof mismatchTx) => unknown) => work(mismatchTx)) };
    const mismatchService = new CatalogPricingService(mismatchPrisma as never, audit as never);
    await expect(mismatchService.replaceProductAddOnEligibility(productId, productAddOnId, {
      items: [{ pricePackageId: packageId, departureId, isAvailable: true }],
    }, actorId, requestContext)).rejects.toMatchObject({
      response: { code: 'ADD_ON_ELIGIBILITY_PRODUCT_MISMATCH' },
    });
  });
});
