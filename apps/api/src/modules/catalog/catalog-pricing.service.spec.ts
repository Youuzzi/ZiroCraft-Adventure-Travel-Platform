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
  it('validates whole Rupiah amounts, fixed currency, and inclusive participant ranges', () => {
    const service = new CatalogPricingService({} as never, {} as never);
    expect(invokePrivate(service, 'validateTierInput', {
      minParticipants: 2, maxParticipants: 4, baseAmount: '125000', currency: 'IDR',
    })).toEqual({
      minParticipants: 2, maxParticipants: 4, baseAmount: '125000', currency: 'IDR',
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
      { minParticipants: 1, baseAmount: '125000.50', currency: 'IDR' },
      { minParticipants: 1, baseAmount: '100.01', currency: 'IDR' },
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

  it('validates ordered package inclusions and rejects duplicate sort positions', () => {
    const service = new CatalogPricingService({} as never, {} as never);
    expect(invokePrivate(service, 'normalizePackageInclusionItems', [
      { title: ' Transportasi ', description: ' Antar jemput ', isActive: true, sortOrder: 0 },
    ])).toEqual([{ title: 'Transportasi', description: 'Antar jemput', isActive: true, sortOrder: 0 }]);
    expect(() => invokePrivate(service, 'normalizePackageInclusionItems', [
      { title: 'A', isActive: true, sortOrder: 0 }, { title: 'B', isActive: false, sortOrder: 0 },
    ])).toThrow();
    expect(() => invokePrivate(service, 'normalizePackageInclusionItems', [
      { title: ' ', isActive: true, sortOrder: 0 },
    ])).toThrow();
  });

  it('lists all package inclusions in deterministic order and includes parent revision', async () => {
    const row = {
      id: '99999999-9999-4999-8999-999999999998', price_package_id: packageId,
      title: 'Transportasi asal', description: null, sort_order: 0, is_active: true,
      created_at: now, updated_at: now,
    };
    const prisma = {
      $queryRawUnsafe: vi.fn()
        .mockResolvedValueOnce([{ id: packageId, travel_product_id: productId, currency: 'IDR', updated_at: now }])
        .mockResolvedValueOnce([row]),
    };
    const service = new CatalogPricingService(prisma as never, {} as never);
    await expect(service.listPackageInclusions(packageId)).resolves.toMatchObject({
      packageId, updatedAt: now,
      items: [{ id: row.id, title: 'Transportasi asal', isActive: true, sortOrder: 0 }],
    });
    expect(prisma.$queryRawUnsafe.mock.calls[1]?.[0]).toContain('ORDER BY sort_order, id');
  });

  it('replaces package inclusions atomically, idempotently, and records an audit event', async () => {
    const inclusionId = '99999999-9999-4999-8999-999999999997';
    const nextUpdatedAt = '2026-12-21T09:00:00.000000Z';
    const inclusionRow = {
      id: inclusionId, price_package_id: packageId, title: 'Transportasi lokal',
      description: null, sort_order: 0, is_active: true, created_at: now, updated_at: now,
    };
    const tx = {
      $queryRawUnsafe: vi.fn()
        .mockResolvedValueOnce([])
        .mockResolvedValueOnce([{ id: 'idempotency-record' }])
        .mockResolvedValueOnce([{ id: packageId, updated_at: nextUpdatedAt }])
        .mockResolvedValueOnce([inclusionRow]),
      $executeRawUnsafe: vi.fn<(...args: unknown[]) => Promise<number>>(async () => 1),
    };
    const prisma = { $transaction: vi.fn(async (work: (value: typeof tx) => unknown) => work(tx)) };
    const audit = { record: vi.fn(async () => undefined) };
    const service = new CatalogPricingService(prisma as never, audit as never);

    await expect(service.replacePackageInclusions(packageId, {
      expectedUpdatedAt: now,
      items: [{ title: 'Transportasi lokal', isActive: true, sortOrder: 0 }],
    }, actorId, 'package-inclusions-key-01', requestContext)).resolves.toEqual({
      packageId, updatedAt: nextUpdatedAt,
      items: [{
        id: inclusionId, pricePackageId: packageId, title: 'Transportasi lokal',
        description: null, sortOrder: 0, isActive: true, createdAt: now, updatedAt: now,
      }],
      revisionUpdates: [],
    });
    expect(tx.$queryRawUnsafe.mock.calls[2]?.[0]).toContain('UPDATE price_packages');
    expect(tx.$queryRawUnsafe.mock.calls[2]?.[0]).toContain('updated_at = $2::timestamptz');
    expect(tx.$queryRawUnsafe.mock.calls[2]?.[1]).toBe(packageId);
    expect(tx.$queryRawUnsafe.mock.calls[2]?.[2]).toBe(now);
    expect(tx.$executeRawUnsafe.mock.calls[0]?.[0]).toContain('DELETE FROM package_inclusions');
    expect(tx.$queryRawUnsafe.mock.calls[3]?.[0]).toContain('INSERT INTO package_inclusions');
    expect(audit.record).toHaveBeenCalledWith(tx, expect.objectContaining({
      action: 'PRICING_PACKAGE_INCLUSIONS_REPLACED', entityType: 'PRICE_PACKAGE', entityId: packageId,
    }));
  });

  it('validates ordered package exclusions and rejects duplicate sort positions', () => {
    const service = new CatalogPricingService({} as never, {} as never);
    expect(invokePrivate(service, 'normalizePackageExclusionItems', [
      { title: ' Transportasi ', description: ' Dari kota asal ', isActive: true, sortOrder: 0 },
    ])).toEqual([{ title: 'Transportasi', description: 'Dari kota asal', isActive: true, sortOrder: 0 }]);
    expect(() => invokePrivate(service, 'normalizePackageExclusionItems', [
      { title: 'A', isActive: true, sortOrder: 0 }, { title: 'B', isActive: false, sortOrder: 0 },
    ])).toThrow();
  });

  it('lists all package exclusions in deterministic order and includes parent revision', async () => {
    const exclusionRow = {
      id: '99999999-9999-4999-8999-999999999998', price_package_id: packageId,
      title: 'Transportasi asal', description: null, sort_order: 0, is_active: false,
      created_at: now, updated_at: now,
    };
    const prisma = {
      $queryRawUnsafe: vi.fn().mockResolvedValueOnce([{
        id: packageId, travel_product_id: productId, code: 'A', name: 'Package A',
        description: null, terms: null, pricing_mode: 'TIERED', pricing_unit: 'PER_PARTICIPANT',
        min_participants: 1, max_participants: 4, base_amount: '250000.00', currency: 'IDR',
        is_public: false, is_active: true, valid_from: now, valid_until: null,
        created_at: now, updated_at: now,
      }]).mockResolvedValueOnce([exclusionRow]),
    };
    const service = new CatalogPricingService(prisma as never, {} as never);
    await expect(service.listPackageExclusions(packageId)).resolves.toMatchObject({
      packageId, updatedAt: now,
      items: [{ id: exclusionRow.id, title: 'Transportasi asal', isActive: false }],
    });
    expect(prisma.$queryRawUnsafe.mock.calls[1]?.[0]).toContain('ORDER BY sort_order, id');
  });

  it('replaces package exclusions with parent optimistic concurrency, idempotency, and audit in one transaction', async () => {
    const exclusionId = '99999999-9999-4999-8999-999999999998';
    const nextUpdatedAt = '2026-12-21T08:00:00.000000Z';
    const exclusionRow = {
      id: exclusionId, price_package_id: packageId, title: 'Transportasi asal',
      description: null, sort_order: 0, is_active: true, created_at: now, updated_at: now,
    };
    const tx = {
      $queryRawUnsafe: vi.fn()
        .mockResolvedValueOnce([])
        .mockResolvedValueOnce([{ id: 'idempotency-record' }])
        .mockResolvedValueOnce([{ id: packageId, updated_at: nextUpdatedAt }])
        .mockResolvedValueOnce([exclusionRow]),
      $executeRawUnsafe: vi.fn<(...args: unknown[]) => Promise<number>>(async () => 1),
    };
    const prisma = { $transaction: vi.fn(async (work: (value: typeof tx) => unknown) => work(tx)) };
    const audit = { record: vi.fn(async () => undefined) };
    const service = new CatalogPricingService(prisma as never, audit as never);

    await expect(service.replacePackageExclusions(packageId, {
      expectedUpdatedAt: now,
      items: [{ title: 'Transportasi asal', isActive: true, sortOrder: 0 }],
    }, actorId, 'package-exclusions-key-01', requestContext)).resolves.toEqual({
      packageId, updatedAt: nextUpdatedAt,
      items: [{
        id: exclusionId, pricePackageId: packageId, title: 'Transportasi asal',
        description: null, sortOrder: 0, isActive: true, createdAt: now, updatedAt: now,
      }],
      revisionUpdates: [],
    });
    expect(tx.$executeRawUnsafe).toHaveBeenCalledTimes(2);
    expect(tx.$queryRawUnsafe.mock.calls[2]?.[0]).toContain('UPDATE price_packages');
    expect(tx.$queryRawUnsafe.mock.calls[3]?.[0]).toContain('INSERT INTO package_exclusions');
    expect(audit.record).toHaveBeenCalledWith(tx, expect.objectContaining({
      action: 'PRICING_PACKAGE_EXCLUSIONS_REPLACED', entityType: 'PRICE_PACKAGE', entityId: packageId,
    }));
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
      $executeRawUnsafe: vi.fn<(...args: unknown[]) => Promise<number>>(async () => 1),
    };
    const prisma = { $transaction: vi.fn(async (work: (value: typeof tx) => unknown) => work(tx)) };
    const audit = { record: vi.fn(async () => undefined) };
    const service = new CatalogPricingService(prisma as never, audit as never);

    await expect(service.createPackage(productId, {
      code: 'A', name: 'Package A', minParticipants: 1, maxParticipants: 4,
      baseAmount: '250000', currency: 'IDR', validFrom: now,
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
      $executeRawUnsafe: vi.fn<(...args: unknown[]) => Promise<number>>(async () => 1),
    };
    const prisma = { $transaction: vi.fn(async (work: (value: typeof tx) => unknown) => work(tx)) };
    const audit = { record: vi.fn(async () => undefined) };
    const service = new CatalogPricingService(prisma as never, audit as never);

    await expect(service.createPackageTier(packageId, {
      minParticipants: 2, maxParticipants: 4, baseAmount: '125000', currency: 'IDR',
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
      $executeRawUnsafe: vi.fn<(...args: unknown[]) => Promise<number>>(async () => 1),
    };
    const prisma = { $transaction: vi.fn(async (work: (value: typeof tx) => unknown) => work(tx)) };
    const audit = { record: vi.fn(async () => undefined) };
    const service = new CatalogPricingService(prisma as never, audit as never);

    await expect(service.replaceProductAddOnEligibility(productId, productAddOnId, {
      items: [{ pricePackageId: packageId, departureId, isAvailable: true }],
    }, actorId, requestContext)).resolves.toEqual({ items: [{
      id: eligibilityRow.id, productAddOnId, travelProductId: productId,
      pricePackageId: packageId, packageCode: 'A', departureId,
      departureReference: 'DEP-001', isAvailable: true, createdAt: now, updatedAt: now,
    }], revisionUpdates: [] });
    expect(tx.$executeRawUnsafe).toHaveBeenCalledTimes(2);
    expect(audit.record).toHaveBeenCalledWith(tx, expect.objectContaining({
      action: 'CATALOG_PRODUCT_ADD_ON_ELIGIBILITY_REPLACED', entityId: productAddOnId,
    }));

    const mismatchTx = {
      $queryRawUnsafe: vi.fn()
        .mockResolvedValueOnce([{ id: productAddOnId }])
        .mockResolvedValueOnce([]),
      $executeRawUnsafe: vi.fn<(...args: unknown[]) => Promise<number>>(async () => 1),
    };
    const mismatchPrisma = { $transaction: vi.fn(async (work: (value: typeof mismatchTx) => unknown) => work(mismatchTx)) };
    const mismatchService = new CatalogPricingService(mismatchPrisma as never, audit as never);
    await expect(mismatchService.replaceProductAddOnEligibility(productId, productAddOnId, {
      items: [{ pricePackageId: packageId, departureId, isAvailable: true }],
    }, actorId, requestContext)).rejects.toMatchObject({
      response: { code: 'ADD_ON_ELIGIBILITY_PRODUCT_MISMATCH' },
    });
  });

  it('validates Meeting Point coordinates, Add-on units, and full-replacement mapping bounds', () => {
    const service = new CatalogPricingService({} as never, {} as never);
    expect(invokePrivate(service, 'normalizeMeetingPointInput', {
      code: 'BASE-CAMP', name: 'Base Camp', address: 'Jl. Gunung', latitude: -6.2, longitude: 106.8,
    })).toMatchObject({ code: 'BASE-CAMP', latitude: -6.2, longitude: 106.8 });
    expect(() => invokePrivate(service, 'normalizeMeetingPointInput', {
      code: 'BASE-CAMP', name: 'Base Camp', address: 'Jl. Gunung', latitude: -6.2,
    })).toThrow();
    expect(invokePrivate(service, 'normalizeAddOnInput', {
      code: 'PORTER', name: 'Porter', pricingUnit: 'PER_GUIDE', baseAmount: '75000', currency: 'IDR',
    })).toMatchObject({ pricingUnit: 'PER_GUIDE', baseAmount: '75000' });
    expect(() => invokePrivate(service, 'normalizePackageMeetingPointItems', [
      { meetingPointId: packageId, additionalFeePerParticipant: '0', currency: 'IDR' },
      { meetingPointId: packageId, additionalFeePerParticipant: '1000', currency: 'IDR' },
    ])).toThrow();
    expect(() => invokePrivate(service, 'normalizeProductAddOnItems', [
      { addOnId: packageId, isAvailable: true, minQuantity: 3, maxQuantity: 2 },
    ])).toThrow();
  });

  it('replaces package Meeting Point fees with explicit non-negative amounts', async () => {
    const meetingPointId = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
    const mappingRow = {
      id: 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb', price_package_id: packageId,
      meeting_point_id: meetingPointId, code: 'BASE-CAMP', name: 'Base Camp',
      address: 'Jl. Gunung', amount: '0.00', currency: 'IDR', is_active: true,
    };
    const tx = {
      $queryRawUnsafe: vi.fn()
        .mockResolvedValueOnce([{ id: packageId, travel_product_id: productId, currency: 'IDR' }])
        .mockResolvedValueOnce([{ id: meetingPointId }])
        .mockResolvedValueOnce([mappingRow]),
      $executeRawUnsafe: vi.fn<(...args: unknown[]) => Promise<number>>(async () => 1),
    };
    const prisma = { $transaction: vi.fn(async (work: (value: typeof tx) => unknown) => work(tx)) };
    const audit = { record: vi.fn(async () => undefined) };
    const service = new CatalogPricingService(prisma as never, audit as never);

    await expect(service.replacePackageMeetingPointPrices(packageId, {
      items: [{ meetingPointId, additionalFeePerParticipant: '0', currency: 'IDR' }],
    }, actorId, requestContext)).resolves.toEqual({ items: [{
      id: mappingRow.id, pricePackageId: packageId, meetingPointId,
      code: 'BASE-CAMP', name: 'Base Camp', address: 'Jl. Gunung',
      additionalFeePerParticipant: '0.00', currency: 'IDR', isActive: true,
    }], revisionUpdates: [] });
    expect(tx.$executeRawUnsafe).toHaveBeenCalledTimes(2);
    expect(audit.record).toHaveBeenCalledWith(tx, expect.objectContaining({
      action: 'PRICING_PACKAGE_MEETING_POINTS_REPLACED', entityId: packageId,
    }));
  });

  it('replaces ProductAddOn mappings without exposing or overwriting legacy price_override', async () => {
    const addOnId = 'cccccccc-cccc-4ccc-8ccc-cccccccccccc';
    const productAddOnRow = {
      id: 'dddddddd-dddd-4ddd-8ddd-dddddddddddd', travel_product_id: productId,
      add_on_id: addOnId, code: 'PORTER', name: 'Porter', pricing_unit: 'PER_GUIDE',
      base_amount: '75000.00', currency: 'IDR', is_active: true, is_available: true,
      min_quantity: 0, max_quantity: 2, has_legacy_price_override: false,
    };
    const tx = {
      $queryRawUnsafe: vi.fn()
        .mockResolvedValueOnce([{ id: productId, status: 'DRAFT' }])
        .mockResolvedValueOnce([{ id: addOnId }])
        .mockResolvedValueOnce([productAddOnRow]),
      $executeRawUnsafe: vi.fn<(...args: unknown[]) => Promise<number>>(async () => 1),
    };
    const prisma = { $transaction: vi.fn(async (work: (value: typeof tx) => unknown) => work(tx)) };
    const audit = { record: vi.fn(async () => undefined) };
    const service = new CatalogPricingService(prisma as never, audit as never);

    await expect(service.replaceProductAddOns(productId, {
      items: [{ addOnId, isAvailable: true, minQuantity: 0, maxQuantity: 2 }],
    }, actorId, requestContext)).resolves.toEqual({ items: [{
      id: productAddOnRow.id, travelProductId: productId, addOnId,
      code: 'PORTER', name: 'Porter', pricingUnit: 'PER_GUIDE',
      baseAmount: '75000.00', currency: 'IDR', addOnIsActive: true,
      isAvailable: true, minQuantity: 0, maxQuantity: 2, hasLegacyPriceOverride: false,
    }], revisionUpdates: [] });
    expect(tx.$executeRawUnsafe).toHaveBeenCalledTimes(2);
    expect(tx.$executeRawUnsafe.mock.calls[1]?.[0]).toContain('price_override');
    expect(tx.$executeRawUnsafe.mock.calls[1]?.[0]).not.toContain('price_override = EXCLUDED');
    expect(audit.record).toHaveBeenCalledWith(tx, expect.objectContaining({
      action: 'CATALOG_PRODUCT_ADD_ONS_REPLACED', entityId: productId,
    }));
  });

  it('creates Meeting Point and Add-on master records with idempotency snapshots', async () => {
    const meetingPointId = 'eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee';
    const addOnId = 'ffffffff-ffff-4fff-8fff-ffffffffffff';
    const meetingPointRow = {
      id: meetingPointId, code: 'BASE-CAMP', name: 'Base Camp', description: null,
      address: 'Jl. Gunung', latitude: '-6.2000000', longitude: '106.8000000',
      map_url: null, meeting_instructions: null, is_active: true, created_at: now, updated_at: now,
    };
    const addOnRow = {
      id: addOnId, code: 'PORTER', name: 'Porter', description: null,
      pricing_unit: 'PER_GUIDE', base_amount: '75000.00', currency: 'IDR',
      is_active: true, created_at: now, updated_at: now,
    };
    const txMeetingPoint = {
      $queryRawUnsafe: vi.fn()
        .mockResolvedValueOnce([])
        .mockResolvedValueOnce([{ id: 'idempotency-record' }])
        .mockResolvedValueOnce([meetingPointRow]),
      $executeRawUnsafe: vi.fn<(...args: unknown[]) => Promise<number>>(async () => 1),
    };
    const txAddOn = {
      $queryRawUnsafe: vi.fn()
        .mockResolvedValueOnce([])
        .mockResolvedValueOnce([{ id: 'idempotency-record' }])
        .mockResolvedValueOnce([addOnRow]),
      $executeRawUnsafe: vi.fn<(...args: unknown[]) => Promise<number>>(async () => 1),
    };
    const prisma = {
      $transaction: vi.fn()
        .mockImplementationOnce(async (work: (value: typeof txMeetingPoint) => unknown) => work(txMeetingPoint))
        .mockImplementationOnce(async (work: (value: typeof txAddOn) => unknown) => work(txAddOn)),
    };
    const audit = { record: vi.fn(async () => undefined) };
    const service = new CatalogPricingService(prisma as never, audit as never);

    await expect(service.createMeetingPoint({
      code: 'BASE-CAMP', name: 'Base Camp', address: 'Jl. Gunung',
      latitude: -6.2, longitude: 106.8,
    }, actorId, 'meeting-point-key-01', requestContext)).resolves.toMatchObject({
      id: meetingPointId, code: 'BASE-CAMP', name: 'Base Camp', isActive: true,
    });
    await expect(service.createAddOn({
      code: 'PORTER', name: 'Porter', pricingUnit: 'PER_GUIDE',
      baseAmount: '75000.00', currency: 'IDR',
    }, actorId, 'add-on-create-key-01', requestContext)).resolves.toMatchObject({
      id: addOnId, code: 'PORTER', pricingUnit: 'PER_GUIDE', baseAmount: '75000.00',
    });
    expect(txMeetingPoint.$executeRawUnsafe).toHaveBeenCalledTimes(1);
    expect(txAddOn.$executeRawUnsafe).toHaveBeenCalledTimes(1);
  });
  it('refreshes every dependent product revision for master MeetingPoint and AddOn edits in the same transaction', async () => {
    const secondProductId = '66666666-6666-4666-8666-666666666666';
    const meetingPointId = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
    const addOnId = 'cccccccc-cccc-4ccc-8ccc-cccccccccccc';
    const meetingPointRow = {
      id: meetingPointId, code: 'BASE-CAMP', name: 'Base Camp Updated', description: null,
      address: 'Jl. Gunung', latitude: null, longitude: null, map_url: null,
      meeting_instructions: null, is_active: true, created_at: now, updated_at: now,
    };
    const addOnRow = {
      id: addOnId, code: 'PORTER', name: 'Porter Updated', description: null,
      pricing_unit: 'PER_GUIDE', base_amount: '80000.00', currency: 'IDR',
      is_active: true, created_at: now, updated_at: now,
    };
    const meetingPointTx = {
      $queryRawUnsafe: vi.fn()
        .mockResolvedValueOnce([meetingPointRow])
        .mockResolvedValueOnce([{ id: productId }, { id: secondProductId }]),
      $executeRawUnsafe: vi.fn<(...args: unknown[]) => Promise<number>>(async () => 1),
    };
    const addOnTx = {
      $queryRawUnsafe: vi.fn()
        .mockResolvedValueOnce([addOnRow])
        .mockResolvedValueOnce([{ id: productId }, { id: secondProductId }]),
      $executeRawUnsafe: vi.fn<(...args: unknown[]) => Promise<number>>(async () => 1),
    };
    const prisma = {
      $transaction: vi.fn()
        .mockImplementationOnce(async (work: (value: typeof meetingPointTx) => unknown) => work(meetingPointTx))
        .mockImplementationOnce(async (work: (value: typeof addOnTx) => unknown) => work(addOnTx)),
    };
    const audit = { record: vi.fn(async () => undefined) };
    const revisionUpdate = { productId, revisionId: '77777777-7777-4777-8777-777777777777', revisionNumber: 4 };
    const revisions = { refreshDrafts: vi.fn(async () => [revisionUpdate]) };
    const service = new CatalogPricingService(prisma as never, audit as never, revisions as never);

    await expect(service.updateMeetingPoint(meetingPointId, {
      expectedUpdatedAt: now, name: 'Base Camp Updated', address: 'Jl. Gunung', isActive: true,
    }, actorId, requestContext)).resolves.toMatchObject({ id: meetingPointId, name: 'Base Camp Updated', revisionUpdates: [revisionUpdate] });
    expect(revisions.refreshDrafts).toHaveBeenNthCalledWith(1, meetingPointTx, [productId, secondProductId], actorId, requestContext);

    await expect(service.updateAddOn(addOnId, {
      expectedUpdatedAt: now, name: 'Porter Updated', pricingUnit: 'PER_GUIDE',
      baseAmount: '80000', currency: 'IDR', isActive: true,
    }, actorId, requestContext)).resolves.toMatchObject({ id: addOnId, name: 'Porter Updated', revisionUpdates: [revisionUpdate] });
    expect(revisions.refreshDrafts).toHaveBeenNthCalledWith(2, addOnTx, [productId, secondProductId], actorId, requestContext);
    expect(audit.record).toHaveBeenCalledTimes(2);
  });

});
