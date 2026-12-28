import { describe, expect, it, vi } from 'vitest';
import { CatalogSourceService } from '../../../../src/modules/catalog/catalog-source.service.js';

function invokePrivate<T>(service: CatalogSourceService, name: string, ...args: unknown[]): T {
  const method = Reflect.get(service, name) as (...values: unknown[]) => T;
  return method.apply(service, args);
}

describe('CatalogSourceService input boundaries', () => {
  it('normalizes slugs and rejects invalid slug shapes', () => {
    const service = new CatalogSourceService({} as never, {} as never, {} as never);
    expect(invokePrivate<string>(service, 'slug', '  Ranu-Kumbolo  ')).toBe('ranu-kumbolo');
    for (const value of ['', '-leading', 'trailing-', 'two words', 'path/name', 'a--b']) {
      expect(() => invokePrivate(service, 'slug', value)).toThrow();
    }
  });

  it('rejects empty names and markup in plain text fields', () => {
    const service = new CatalogSourceService({} as never, {} as never, {} as never);
    expect(() => invokePrivate(service, 'requiredText', '   ')).toThrow();
    expect(() => invokePrivate(service, 'requiredText', '<script>alert(1)</script>')).toThrow();
    expect(() => invokePrivate(service, 'optionalText', '<b>unsafe</b>')).toThrow();
    expect(invokePrivate(service, 'optionalText', '  ')).toBeNull();
  });

  it('validates pagination, status, and search filters', () => {
    const service = new CatalogSourceService({} as never, {} as never, {} as never);
    expect(invokePrivate(service, 'pagination', undefined, undefined)).toEqual({
      page: 1,
      pageSize: 20,
    });
    expect(invokePrivate(service, 'pagination', '2', '50')).toEqual({ page: 2, pageSize: 50 });
    expect(() => invokePrivate(service, 'pagination', '0', '20')).toThrow();
    expect(() => invokePrivate(service, 'pagination', '1', '101')).toThrow();
    expect(invokePrivate(service, 'statusFilter', 'ACTIVE')).toBe('ACTIVE');
    expect(() => invokePrivate(service, 'statusFilter', 'PUBLISHED')).toThrow();
    expect(invokePrivate(service, 'searchFilter', '  Rinjani  ')).toBe('Rinjani');
    expect(() => invokePrivate(service, 'searchFilter', 'x'.repeat(181))).toThrow();
  });

  it('uses parameterized filters and returns a paginated destination projection', async () => {
    const now = '2026-12-20T10:00:00.000000Z';
    const query = vi
      .fn()
      .mockResolvedValueOnce([
        {
          id: 'destination-id',
          slug: 'rinjani',
          name: 'Rinjani',
          description: null,
          region: 'Lombok',
          status: 'ACTIVE',
          cover_media_asset_id: null,
          created_at: now,
          updated_at: now,
        },
      ])
      .mockResolvedValueOnce([{ total: 1n }]);
    const service = new CatalogSourceService(
      { $queryRawUnsafe: query } as never,
      {} as never,
      {} as never,
    );
    const result = await service.listDestinations({
      status: 'ACTIVE',
      search: 'Rinjani',
      page: '1',
      pageSize: '10',
    });
    expect(result).toEqual({
      items: [
        {
          id: 'destination-id',
          slug: 'rinjani',
          name: 'Rinjani',
          description: null,
          region: 'Lombok',
          status: 'ACTIVE',
          coverMediaAssetId: null,
          createdAt: now,
          updatedAt: now,
        },
      ],
      page: 1,
      pageSize: 10,
      total: 1,
    });
    expect(query).toHaveBeenCalledTimes(2);
    expect(query.mock.calls[0]?.[0]).toContain('$1::text IS NULL');
    expect(query.mock.calls[0]?.slice(1)).toEqual(['ACTIVE', 'Rinjani', 10, 0]);
  });

  it('rejects an update with no mutable fields before reading the database', async () => {
    const query = vi.fn();
    const service = new CatalogSourceService(
      { $queryRawUnsafe: query } as never,
      {} as never,
      {} as never,
    );
    await expect(
      service.updateDestination(
        '00000000-0000-4000-8000-000000000001',
        {
          expectedUpdatedAt: '2026-12-20T10:00:00.000Z',
        },
        'actor',
        { requestId: 'request' },
      ),
    ).rejects.toMatchObject({ response: { code: 'CATALOG_UPDATE_EMPTY' } });
    expect(query).not.toHaveBeenCalled();
  });
  it('refreshes every dependent product revision inside the catalog source transaction', async () => {
    const now = '2026-12-20T10:00:00.000000Z';
    const tx = {
      $queryRawUnsafe: vi
        .fn()
        .mockResolvedValueOnce([
          {
            id: 'destination-id',
            slug: 'rinjani',
            name: 'Rinjani Baru',
            description: null,
            region: 'Lombok',
            status: 'ACTIVE',
            created_at: now,
            updated_at: now,
          },
        ])
        .mockResolvedValueOnce([{ id: 'product-a' }, { id: 'product-b' }]),
    };
    const transaction = vi.fn(async (callback: (value: unknown) => Promise<unknown>) =>
      callback(tx),
    );
    const refreshDrafts = vi.fn().mockResolvedValue(['revision-a', 'revision-b']);
    const audit = { record: vi.fn().mockResolvedValue(undefined) };
    const service = new CatalogSourceService(
      { $transaction: transaction } as never,
      audit as never,
      { refreshDrafts } as never,
    );

    const result = invokePrivate<Promise<unknown>>(
      service,
      'updateSource',
      'destinations',
      'DESTINATION',
      'destination-id',
      now,
      {
        slug: 'rinjani',
        name: 'Rinjani Baru',
        description: null,
        region: 'Lombok',
        status: 'ACTIVE',
      },
      'actor',
      { requestId: 'request' },
    );

    await expect(result).resolves.toMatchObject({ name: 'Rinjani Baru' });
    expect(refreshDrafts).toHaveBeenCalledWith(tx, ['product-a', 'product-b'], 'actor', {
      requestId: 'request',
    });
    expect(audit.record).toHaveBeenCalledTimes(1);
    expect(transaction).toHaveBeenCalledTimes(1);
  });
});
