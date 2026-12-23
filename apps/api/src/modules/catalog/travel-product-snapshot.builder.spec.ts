import { describe, expect, it, vi } from 'vitest';
import { TravelProductSnapshotBuilder } from './travel-product-snapshot.builder.js';
import { TravelProductSnapshotRegistry } from './travel-product-snapshot.registry.js';

describe('TravelProductSnapshotBuilder', () => {
  it('creates a complete snapshot from the product source model and pins revision media', async () => {
    const destination = {
      id: '00000000-0000-4000-8000-000000000020', slug: 'rinjani', name: 'Rinjani',
      region: 'Lombok', registered_address_policy: 'REQUIRED',
    };
    const media = {
      media_asset_id: '00000000-0000-4000-8000-000000000010',
      usage_role: 'COVER',
      sort_order: 0,
      alt_text: 'Pemandangan gunung',
      caption: 'Area pendakian',
    };
    const queryRawUnsafe = vi.fn(async (query: string) => {
      if (query.includes('FROM product_destinations')) return [destination];
      if (query.includes('FROM product_media')) return [media];
      if (query.includes('FROM travel_product_revision_media')) return [{ id: '00000000-0000-4000-8000-000000000011' }];
      return [];
    });
    const executeRawUnsafe = vi.fn().mockResolvedValue(1);
    const builder = new TravelProductSnapshotBuilder(new TravelProductSnapshotRegistry());

    const result = await builder.build(
      { $queryRawUnsafe: queryRawUnsafe, $executeRawUnsafe: executeRawUnsafe } as never,
      '00000000-0000-4000-8000-000000000001',
      '00000000-0000-4000-8000-000000000002',
      {
        schemaVersion: 1,
        templateVersion: 1,
        content: { title: 'Pendakian', description: 'Deskripsi produk' },
      },
    );

    expect(result).toMatchObject({
      schemaVersion: 1,
      templateVersion: 1,
      content: {
        title: 'Pendakian',
        description: 'Deskripsi produk',
        facilities: [],
        requirements: [],
        safetyNotices: [],
      },
      destinations: [{ id: destination.id, slug: destination.slug, name: destination.name, region: destination.region, registeredAddressPolicy: 'REQUIRED' }],
      experienceCategories: [],
      packages: [],
    });
    expect(executeRawUnsafe).toHaveBeenCalledTimes(1);
    expect(queryRawUnsafe.mock.calls.some(call => String(call[0]).includes('FROM product_facilities') && String(call[0]).includes('ORDER BY sort_order, id'))).toBe(true);
    expect(queryRawUnsafe.mock.calls.some(call => String(call[0]).includes('FROM product_requirements') && String(call[0]).includes('ORDER BY sort_order, id'))).toBe(true);
    expect(queryRawUnsafe.mock.calls.some(call => String(call[0]).includes('FROM product_safety_notices') && String(call[0]).includes('ORDER BY sort_order, id'))).toBe(true);
    expect(executeRawUnsafe.mock.calls[0]?.[0]).toContain('INSERT INTO travel_product_revision_media');
    expect(queryRawUnsafe).toHaveBeenCalledWith(
      expect.stringContaining('SELECT id FROM travel_product_revision_media'),
      '00000000-0000-4000-8000-000000000002',
      media.media_asset_id,
      media.usage_role,
    );
  });

  it('rejects an invalid editorial snapshot before any revision media is pinned', async () => {
    const queryRawUnsafe = vi.fn().mockResolvedValue([]);
    const executeRawUnsafe = vi.fn();
    const builder = new TravelProductSnapshotBuilder(new TravelProductSnapshotRegistry());

    await expect(builder.build(
      { $queryRawUnsafe: queryRawUnsafe, $executeRawUnsafe: executeRawUnsafe } as never,
      '00000000-0000-4000-8000-000000000001',
      '00000000-0000-4000-8000-000000000002',
      {
        schemaVersion: 1,
        templateVersion: 1,
        content: { title: '', description: 'Deskripsi produk' },
      },
    )).rejects.toMatchObject({ response: { code: 'TRAVEL_PRODUCT_TITLE_INVALID' } });
    expect(executeRawUnsafe).not.toHaveBeenCalled();
  });
});
