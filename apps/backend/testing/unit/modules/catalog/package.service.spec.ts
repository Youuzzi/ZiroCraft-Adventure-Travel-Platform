import { describe, expect, it, vi } from 'vitest';
import { PricePackageService } from '../../../../src/modules/catalog/package.service.js';

function invokePrivate<T>(service: object, name: string, ...args: unknown[]): T {
  const method = Reflect.get(service, name) as (...values: unknown[]) => T;
  return method.apply(service, args);
}

const packageId = '11111111-1111-4111-8111-111111111111';
const productId = '22222222-2222-4222-8222-222222222222';
const actorId = '55555555-5555-4555-8555-555555555555';
const requestContext = { requestId: 'request-1', sourceIp: '127.0.0.1', userAgent: 'test' };
const now = '2026-12-20T10:00:00.000000Z';

describe('PricePackageService', () => {
  it('validates whole Rupiah amounts, fixed currency, and inclusive participant ranges', () => {
    const service = new PricePackageService({} as never, {} as never);
    expect(
      invokePrivate(service, 'validateTierInput', {
        minParticipants: 2,
        maxParticipants: 4,
        baseAmount: '125000',
        currency: 'IDR',
      }),
    ).toEqual({
      minParticipants: 2,
      maxParticipants: 4,
      baseAmount: '125000',
      currency: 'IDR',
    });
    expect(
      invokePrivate(service, 'validateTierInput', {
        minParticipants: 5,
        baseAmount: '0',
        currency: 'IDR',
      }),
    ).toEqual({
      minParticipants: 5,
      maxParticipants: null,
      baseAmount: '0',
      currency: 'IDR',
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

  it('validates ordered package inclusions and rejects duplicate sort positions', () => {
    const service = new PricePackageService({} as never, {} as never);
    expect(
      invokePrivate(service, 'normalizePackageInclusionItems', [
        { title: ' Transportasi ', description: ' Antar jemput ', isActive: true, sortOrder: 0 },
      ]),
    ).toEqual([
      { title: 'Transportasi', description: 'Antar jemput', isActive: true, sortOrder: 0 },
    ]);
    expect(() =>
      invokePrivate(service, 'normalizePackageInclusionItems', [
        { title: 'A', isActive: true, sortOrder: 0 },
        { title: 'B', isActive: false, sortOrder: 0 },
      ]),
    ).toThrow();
    expect(() =>
      invokePrivate(service, 'normalizePackageInclusionItems', [
        { title: ' ', isActive: true, sortOrder: 0 },
      ]),
    ).toThrow();
  });

  it('lists all package inclusions in deterministic order and includes parent revision', async () => {
    const row = {
      id: '99999999-9999-4999-8999-999999999998',
      price_package_id: packageId,
      title: 'Transportasi asal',
      description: null,
      sort_order: 0,
      is_active: true,
      created_at: now,
      updated_at: now,
    };
    const prisma = {
      $queryRawUnsafe: vi
        .fn()
        .mockResolvedValueOnce([
          { id: packageId, travel_product_id: productId, currency: 'IDR', updated_at: now },
        ])
        .mockResolvedValueOnce([row]),
    };
    const service = new PricePackageService(prisma as never, {} as never);
    await expect(service.listPackageInclusions(packageId)).resolves.toMatchObject({
      packageId,
      updatedAt: now,
      items: [{ id: row.id, title: 'Transportasi asal', isActive: true, sortOrder: 0 }],
    });
    expect(prisma.$queryRawUnsafe.mock.calls[1]?.[0]).toContain('ORDER BY sort_order, id');
  });

  it('replaces package inclusions atomically, idempotently, and records an audit event', async () => {
    const inclusionId = '99999999-9999-4999-8999-999999999997';
    const nextUpdatedAt = '2026-12-21T09:00:00.000000Z';
    const inclusionRow = {
      id: inclusionId,
      price_package_id: packageId,
      title: 'Transportasi lokal',
      description: null,
      sort_order: 0,
      is_active: true,
      created_at: now,
      updated_at: now,
    };
    const tx = {
      $queryRawUnsafe: vi
        .fn()
        .mockResolvedValueOnce([])
        .mockResolvedValueOnce([{ id: 'idempotency-record' }])
        .mockResolvedValueOnce([{ id: packageId, updated_at: nextUpdatedAt }])
        .mockResolvedValueOnce([inclusionRow]),
      $executeRawUnsafe: vi.fn<(...args: unknown[]) => Promise<number>>(async () => 1),
    };
    const prisma = { $transaction: vi.fn(async (work: (value: typeof tx) => unknown) => work(tx)) };
    const audit = { record: vi.fn(async () => undefined) };
    const service = new PricePackageService(prisma as never, audit as never);

    await expect(
      service.replacePackageInclusions(
        packageId,
        {
          expectedUpdatedAt: now,
          items: [{ title: 'Transportasi lokal', isActive: true, sortOrder: 0 }],
        },
        actorId,
        'package-inclusions-key-01',
        requestContext,
      ),
    ).resolves.toEqual({
      packageId,
      updatedAt: nextUpdatedAt,
      items: [
        {
          id: inclusionId,
          pricePackageId: packageId,
          title: 'Transportasi lokal',
          description: null,
          sortOrder: 0,
          isActive: true,
          createdAt: now,
          updatedAt: now,
        },
      ],
      revisionUpdates: [],
    });
    expect(tx.$queryRawUnsafe.mock.calls[2]?.[0]).toContain('UPDATE price_packages');
    expect(tx.$queryRawUnsafe.mock.calls[2]?.[0]).toContain('updated_at = $2::timestamptz');
    expect(tx.$queryRawUnsafe.mock.calls[2]?.[1]).toBe(packageId);
    expect(tx.$queryRawUnsafe.mock.calls[2]?.[2]).toBe(now);
    expect(tx.$executeRawUnsafe.mock.calls[0]?.[0]).toContain('DELETE FROM package_inclusions');
    expect(tx.$queryRawUnsafe.mock.calls[3]?.[0]).toContain('INSERT INTO package_inclusions');
    expect(audit.record).toHaveBeenCalledWith(
      tx,
      expect.objectContaining({
        action: 'PRICING_PACKAGE_INCLUSIONS_REPLACED',
        entityType: 'PRICE_PACKAGE',
        entityId: packageId,
      }),
    );
  });

  it('validates ordered package exclusions and rejects duplicate sort positions', () => {
    const service = new PricePackageService({} as never, {} as never);
    expect(
      invokePrivate(service, 'normalizePackageExclusionItems', [
        { title: ' Transportasi ', description: ' Dari kota asal ', isActive: true, sortOrder: 0 },
      ]),
    ).toEqual([
      { title: 'Transportasi', description: 'Dari kota asal', isActive: true, sortOrder: 0 },
    ]);
    expect(() =>
      invokePrivate(service, 'normalizePackageExclusionItems', [
        { title: 'A', isActive: true, sortOrder: 0 },
        { title: 'B', isActive: false, sortOrder: 0 },
      ]),
    ).toThrow();
  });

  it('lists all package exclusions in deterministic order and includes parent revision', async () => {
    const exclusionRow = {
      id: '99999999-9999-4999-8999-999999999998',
      price_package_id: packageId,
      title: 'Transportasi asal',
      description: null,
      sort_order: 0,
      is_active: false,
      created_at: now,
      updated_at: now,
    };
    const prisma = {
      $queryRawUnsafe: vi
        .fn()
        .mockResolvedValueOnce([
          {
            id: packageId,
            travel_product_id: productId,
            code: 'A',
            name: 'Package A',
            description: null,
            terms: null,
            pricing_mode: 'TIERED',
            pricing_unit: 'PER_PARTICIPANT',
            min_participants: 1,
            max_participants: 4,
            base_amount: '250000.00',
            currency: 'IDR',
            is_public: false,
            is_active: true,
            valid_from: now,
            valid_until: null,
            created_at: now,
            updated_at: now,
          },
        ])
        .mockResolvedValueOnce([exclusionRow]),
    };
    const service = new PricePackageService(prisma as never, {} as never);
    await expect(service.listPackageExclusions(packageId)).resolves.toMatchObject({
      packageId,
      updatedAt: now,
      items: [{ id: exclusionRow.id, title: 'Transportasi asal', isActive: false }],
    });
    expect(prisma.$queryRawUnsafe.mock.calls[1]?.[0]).toContain('ORDER BY sort_order, id');
  });

  it('replaces package exclusions with parent optimistic concurrency, idempotency, and audit in one transaction', async () => {
    const exclusionId = '99999999-9999-4999-8999-999999999998';
    const nextUpdatedAt = '2026-12-21T08:00:00.000000Z';
    const exclusionRow = {
      id: exclusionId,
      price_package_id: packageId,
      title: 'Transportasi asal',
      description: null,
      sort_order: 0,
      is_active: true,
      created_at: now,
      updated_at: now,
    };
    const tx = {
      $queryRawUnsafe: vi
        .fn()
        .mockResolvedValueOnce([])
        .mockResolvedValueOnce([{ id: 'idempotency-record' }])
        .mockResolvedValueOnce([{ id: packageId, updated_at: nextUpdatedAt }])
        .mockResolvedValueOnce([exclusionRow]),
      $executeRawUnsafe: vi.fn<(...args: unknown[]) => Promise<number>>(async () => 1),
    };
    const prisma = { $transaction: vi.fn(async (work: (value: typeof tx) => unknown) => work(tx)) };
    const audit = { record: vi.fn(async () => undefined) };
    const service = new PricePackageService(prisma as never, audit as never);

    await expect(
      service.replacePackageExclusions(
        packageId,
        {
          expectedUpdatedAt: now,
          items: [{ title: 'Transportasi asal', isActive: true, sortOrder: 0 }],
        },
        actorId,
        'package-exclusions-key-01',
        requestContext,
      ),
    ).resolves.toEqual({
      packageId,
      updatedAt: nextUpdatedAt,
      items: [
        {
          id: exclusionId,
          pricePackageId: packageId,
          title: 'Transportasi asal',
          description: null,
          sortOrder: 0,
          isActive: true,
          createdAt: now,
          updatedAt: now,
        },
      ],
      revisionUpdates: [],
    });
    expect(tx.$executeRawUnsafe).toHaveBeenCalledTimes(2);
    expect(tx.$queryRawUnsafe.mock.calls[2]?.[0]).toContain('UPDATE price_packages');
    expect(tx.$queryRawUnsafe.mock.calls[3]?.[0]).toContain('INSERT INTO package_exclusions');
    expect(audit.record).toHaveBeenCalledWith(
      tx,
      expect.objectContaining({
        action: 'PRICING_PACKAGE_EXCLUSIONS_REPLACED',
        entityType: 'PRICE_PACKAGE',
        entityId: packageId,
      }),
    );
  });

  it('creates a stable A/B/C package with a server-created default participant tier', async () => {
    const packageRow = {
      id: '99999999-9999-4999-8999-999999999999',
      travel_product_id: productId,
      code: 'A',
      name: 'Package A',
      description: null,
      terms: null,
      pricing_mode: 'TIERED',
      pricing_unit: 'PER_PARTICIPANT',
      min_participants: 1,
      max_participants: 4,
      base_amount: '250000.00',
      currency: 'IDR',
      is_public: false,
      is_active: true,
      valid_from: now,
      valid_until: null,
      created_at: now,
      updated_at: now,
    };
    const tx = {
      $queryRawUnsafe: vi
        .fn()
        .mockResolvedValueOnce([])
        .mockResolvedValueOnce([{ id: 'idempotency-record' }])
        .mockResolvedValueOnce([{ id: productId, status: 'DRAFT' }])
        .mockResolvedValueOnce([packageRow]),
      $executeRawUnsafe: vi.fn<(...args: unknown[]) => Promise<number>>(async () => 1),
    };
    const prisma = { $transaction: vi.fn(async (work: (value: typeof tx) => unknown) => work(tx)) };
    const audit = { record: vi.fn(async () => undefined) };
    const service = new PricePackageService(prisma as never, audit as never);

    await expect(
      service.createPackage(
        productId,
        {
          code: 'A',
          name: 'Package A',
          minParticipants: 1,
          maxParticipants: 4,
          baseAmount: '250000',
          currency: 'IDR',
          validFrom: now,
        },
        actorId,
        'package-create-key-01',
        requestContext,
      ),
    ).resolves.toMatchObject({
      id: packageRow.id,
      code: 'A',
      pricingMode: 'TIERED',
      pricingUnit: 'PER_PARTICIPANT',
      minParticipants: 1,
      maxParticipants: 4,
      baseAmount: '250000.00',
    });
    expect(tx.$executeRawUnsafe).toHaveBeenCalledTimes(2);
    expect(tx.$queryRawUnsafe).toHaveBeenCalledTimes(4);
    expect(audit.record).toHaveBeenCalledWith(
      tx,
      expect.objectContaining({
        action: 'PRICING_PACKAGE_CREATED',
        entityType: 'PRICE_PACKAGE',
        entityId: expect.any(String),
      }),
    );
  });

  it('lists tiers using exact package scope and decimal-string projection', async () => {
    const query = vi
      .fn()
      .mockResolvedValueOnce([{ id: packageId, travel_product_id: productId, currency: 'IDR' }])
      .mockResolvedValueOnce([
        {
          id: '66666666-6666-4666-8666-666666666666',
          price_package_id: packageId,
          min_participants: 2,
          max_participants: 5,
          base_amount: '125000.00',
          currency: 'IDR',
          created_at: now,
          updated_at: now,
        },
      ]);
    const service = new PricePackageService({ $queryRawUnsafe: query } as never, {} as never);

    await expect(service.listPackageTiers(packageId)).resolves.toEqual([
      {
        id: '66666666-6666-4666-8666-666666666666',
        pricePackageId: packageId,
        minParticipants: 2,
        maxParticipants: 5,
        baseAmount: '125000.00',
        currency: 'IDR',
        createdAt: now,
        updatedAt: now,
      },
    ]);
    expect(query).toHaveBeenCalledTimes(2);
    expect(query.mock.calls[1]?.[0]).toContain('FROM price_package_tiers');
    expect(query.mock.calls[1]?.slice(1)).toEqual([packageId]);
  });

  it('creates an idempotent tier and audits the selected package', async () => {
    const tierId = '77777777-7777-4777-8777-777777777777';
    const tx = {
      $queryRawUnsafe: vi
        .fn()
        .mockResolvedValueOnce([])
        .mockResolvedValueOnce([{ id: 'idempotency-record' }])
        .mockResolvedValueOnce([{ id: packageId, travel_product_id: productId, currency: 'IDR' }])
        .mockResolvedValueOnce([
          {
            id: tierId,
            price_package_id: packageId,
            min_participants: 2,
            max_participants: 4,
            base_amount: '125000.00',
            currency: 'IDR',
            created_at: now,
            updated_at: now,
          },
        ]),
      $executeRawUnsafe: vi.fn<(...args: unknown[]) => Promise<number>>(async () => 1),
    };
    const prisma = { $transaction: vi.fn(async (work: (value: typeof tx) => unknown) => work(tx)) };
    const audit = { record: vi.fn(async () => undefined) };
    const service = new PricePackageService(prisma as never, audit as never);

    await expect(
      service.createPackageTier(
        packageId,
        {
          minParticipants: 2,
          maxParticipants: 4,
          baseAmount: '125000',
          currency: 'IDR',
        },
        actorId,
        'tier-create-key-01',
        requestContext,
      ),
    ).resolves.toMatchObject({
      id: tierId,
      pricePackageId: packageId,
      minParticipants: 2,
      maxParticipants: 4,
      baseAmount: '125000.00',
      currency: 'IDR',
    });
    expect(tx.$queryRawUnsafe).toHaveBeenCalledTimes(4);
    expect(tx.$executeRawUnsafe).toHaveBeenCalledTimes(1);
    expect(audit.record).toHaveBeenCalledWith(
      tx,
      expect.objectContaining({
        action: 'PRICING_PACKAGE_TIER_CREATED',
        entityId: expect.any(String),
      }),
    );
  });
});
