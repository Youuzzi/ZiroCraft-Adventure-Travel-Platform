import { describe, expect, it, vi } from 'vitest';
import { TravelProductSnapshotBuilder } from '../../../../src/modules/catalog/travel-product-snapshot.builder.js';
import { TravelProductSnapshotRegistry } from '../../../../src/modules/catalog/travel-product-snapshot.registry.js';

describe('TravelProductSnapshotBuilder', () => {
  it('creates a complete snapshot from the product source model and pins revision media', async () => {
    const destination = {
      id: '00000000-0000-4000-8000-000000000020',
      slug: 'rinjani',
      name: 'Rinjani',
      region: 'Lombok',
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
      if (query.includes('FROM travel_product_revision_media'))
        return [{ id: '00000000-0000-4000-8000-000000000011' }];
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
      participantRequirements: { registeredAddressRequired: false },
      destinations: [
        {
          id: destination.id,
          slug: destination.slug,
          name: destination.name,
          region: destination.region,
        },
      ],
      experienceCategories: [],
      packages: [],
    });
    expect(executeRawUnsafe).toHaveBeenCalledTimes(1);
    expect(
      queryRawUnsafe.mock.calls.some(
        (call) =>
          String(call[0]).includes('FROM product_facilities') &&
          String(call[0]).includes('ORDER BY sort_order, id'),
      ),
    ).toBe(true);
    expect(
      queryRawUnsafe.mock.calls.some(
        (call) =>
          String(call[0]).includes('FROM product_requirements') &&
          String(call[0]).includes('ORDER BY sort_order, id'),
      ),
    ).toBe(true);
    expect(
      queryRawUnsafe.mock.calls.some(
        (call) =>
          String(call[0]).includes('FROM product_safety_notices') &&
          String(call[0]).includes('ORDER BY sort_order, id'),
      ),
    ).toBe(true);
    expect(executeRawUnsafe.mock.calls[0]?.[0]).toContain(
      'INSERT INTO travel_product_revision_media',
    );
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

    await expect(
      builder.build(
        { $queryRawUnsafe: queryRawUnsafe, $executeRawUnsafe: executeRawUnsafe } as never,
        '00000000-0000-4000-8000-000000000001',
        '00000000-0000-4000-8000-000000000002',
        {
          schemaVersion: 1,
          templateVersion: 1,
          content: { title: '', description: 'Deskripsi produk' },
        },
      ),
    ).rejects.toMatchObject({ response: { code: 'TRAVEL_PRODUCT_TITLE_INVALID' } });
    expect(executeRawUnsafe).not.toHaveBeenCalled();
  });

  it('normalizes all newly snapshotted catalog money to integer Rupiah strings', async () => {
    const packageId = '00000000-0000-4000-8000-000000000030';
    const tierId = '00000000-0000-4000-8000-000000000031';
    const meetingPointId = '00000000-0000-4000-8000-000000000032';
    const productAddOnId = '00000000-0000-4000-8000-000000000033';
    const addOnId = '00000000-0000-4000-8000-000000000034';
    const queryRawUnsafe = vi.fn(async (query: string) => {
      if (query.includes('FROM price_packages'))
        return [
          {
            id: packageId,
            code: 'A',
            name: 'Paket A',
            description: null,
            terms: null,
            pricing_unit: 'PER_PARTICIPANT',
            currency: 'IDR',
          },
        ];
      if (query.includes('FROM price_package_tiers'))
        return [
          {
            id: tierId,
            min_participants: 1,
            max_participants: null,
            base_amount: '250000',
          },
        ];
      if (query.includes('FROM package_meeting_point_prices'))
        return [
          {
            id: meetingPointId,
            code: 'JKT',
            name: 'Jakarta',
            address: 'Jakarta',
            amount: '0',
            currency: 'IDR',
          },
        ];
      if (query.includes('FROM product_add_ons'))
        return [
          {
            product_add_on_id: productAddOnId,
            add_on_id: addOnId,
            code: 'PORTER',
            name: 'Porter',
            pricing_unit: 'PER_GUIDE',
            unit_amount: '100000',
            currency: 'IDR',
            min_quantity: 0,
            max_quantity: 2,
            eligible_departure_ids: [],
          },
        ];
      return [];
    });
    const builder = new TravelProductSnapshotBuilder(new TravelProductSnapshotRegistry());
    const result = await builder.build(
      { $queryRawUnsafe: queryRawUnsafe, $executeRawUnsafe: vi.fn() } as never,
      '00000000-0000-4000-8000-000000000001',
      '00000000-0000-4000-8000-000000000002',
      {
        schemaVersion: 1,
        templateVersion: 1,
        content: { title: 'Pendakian', description: 'Deskripsi produk' },
      },
    );
    const packages = result.packages as Array<Record<string, unknown>>;
    const pkg = packages[0]!;
    expect(pkg.tiers).toEqual([
      { id: tierId, minParticipants: 1, maxParticipants: null, unitAmount: '250000' },
    ]);
    expect(pkg.meetingPoints).toEqual([
      {
        id: meetingPointId,
        code: 'JKT',
        name: 'Jakarta',
        address: 'Jakarta',
        additionalFeePerParticipant: '0',
        currency: 'IDR',
      },
    ]);
    expect(pkg.addOns).toEqual([
      expect.objectContaining({ unitAmount: '100000', currency: 'IDR' }),
    ]);
    expect(
      queryRawUnsafe.mock.calls.some((call) =>
        String(call[0]).includes('trunc(base_amount)::text'),
      ),
    ).toBe(true);
    expect(
      queryRawUnsafe.mock.calls.some((call) => String(call[0]).includes('trunc(pmp.amount)::text')),
    ).toBe(true);
    expect(
      queryRawUnsafe.mock.calls.some((call) =>
        String(call[0]).includes('trunc(COALESCE(pa.price_override, a.base_amount))::text'),
      ),
    ).toBe(true);
  });
});
