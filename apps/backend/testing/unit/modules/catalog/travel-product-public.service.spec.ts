import {
  BadRequestException,
  InternalServerErrorException,
  NotFoundException,
  ServiceUnavailableException,
} from '@nestjs/common';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { TravelProductPublicService } from '../../../../src/modules/catalog/travel-product-public.service.js';
const uuid = '123e4567-e89b-42d3-a456-426614174000';
const snapshot = {
  schemaVersion: 1,
  templateVersion: 1,
  content: { title: 'Gunung A', description: 'Trip Gunung A', shortDescription: 'Pendakian' },
  seo: { title: null, description: null, canonicalPath: '/trip/gunung-a' },
  destinations: [],
  experienceCategories: [],
  packages: [
    {
      id: uuid,
      code: 'A',
      name: 'Paket A',
      description: null,
      terms: null,
      pricingUnit: 'PER_PARTICIPANT',
      currency: 'IDR',
      tiers: [{ id: uuid, minParticipants: 1, maxParticipants: null, unitAmount: '250000.00' }],
      inclusions: [],
      meetingPoints: [],
      addOns: [],
      itineraries: [],
    },
  ],
};
describe('TravelProductPublicService', () => {
  const prisma = { $queryRaw: vi.fn() };
  const registry = { validatePublished: vi.fn((value: unknown) => value) };
  const media = { resolveCatalogTravelProductMedia: vi.fn() };
  let service: TravelProductPublicService;
  beforeEach(() => {
    vi.resetAllMocks();
    registry.validatePublished.mockImplementation((value) => value as Record<string, unknown>);
    service = new TravelProductPublicService(prisma as never, registry as never, media as never);
  });
  it('lists only published revisions and derives display price from the frozen snapshot', async () => {
    prisma.$queryRaw.mockResolvedValueOnce([{ total: 1n }]).mockResolvedValueOnce([
      {
        id: uuid,
        slug: 'gunung-a',
        participation_type: 'OPEN_TRIP',
        revision_id: uuid,
        revision_number: 3,
        content_snapshot: snapshot,
        published_at: new Date(),
      },
    ]);
    await expect(service.list({})).resolves.toMatchObject({
      items: [
        {
          id: uuid,
          slug: 'gunung-a',
          title: 'Gunung A',
          destinations: [],
          experienceCategories: [],
          startingPrice: '250000',
          currency: 'IDR',
        },
      ],
      total: 1,
    });
    expect(prisma.$queryRaw).toHaveBeenCalledTimes(2);
  });
  it('compares high-value whole Rupiah prices without floating-point rounding', async () => {
    const large = {
      ...snapshot,
      packages: [
        {
          ...snapshot.packages[0],
          tiers: [
            { ...snapshot.packages[0]!.tiers[0]!, unitAmount: '999999999999.00' },
            {
              ...snapshot.packages[0]!.tiers[0]!,
              id: '123e4567-e89b-42d3-a456-426614174001',
              unitAmount: '999999999998.00',
            },
          ],
        },
      ],
    };
    prisma.$queryRaw.mockResolvedValueOnce([{ total: 1n }]).mockResolvedValueOnce([
      {
        id: uuid,
        slug: 'gunung-a',
        participation_type: 'OPEN_TRIP',
        revision_id: uuid,
        revision_number: 3,
        content_snapshot: large,
        published_at: new Date(),
      },
    ]);
    await expect(service.list({})).resolves.toMatchObject({
      items: [{ startingPrice: '999999999998' }],
    });
  });

  it('rejects invalid filters before querying', async () => {
    await expect(service.list({ participationType: 'CAMPING' })).rejects.toBeInstanceOf(
      BadRequestException,
    );
    await expect(service.getBySlug('../draft')).rejects.toBeInstanceOf(BadRequestException);
    expect(prisma.$queryRaw).not.toHaveBeenCalled();
  });
  it('returns the published revision and resolves media pinned to that revision', async () => {
    prisma.$queryRaw
      .mockResolvedValueOnce([
        {
          id: uuid,
          slug: 'gunung-a',
          participation_type: 'OPEN_TRIP',
          revision_id: uuid,
          revision_number: 3,
          content_snapshot: snapshot,
          published_at: new Date(),
        },
      ])
      .mockResolvedValueOnce([
        {
          media_asset_id: uuid,
          usage_role: 'COVER',
          sort_order: 0,
          alt_text: 'Gunung',
          caption: null,
        },
      ]);
    media.resolveCatalogTravelProductMedia.mockResolvedValueOnce({
      url: 'https://media.example/public.webp',
      usageRole: 'COVER',
      altText: 'Gunung',
      caption: null,
    });
    await expect(service.getBySlug('gunung-a')).resolves.toMatchObject({
      revisionId: uuid,
      content: { title: 'Gunung A' },
      media: [{ url: 'https://media.example/public.webp', sortOrder: 0 }],
    });
    expect(media.resolveCatalogTravelProductMedia).toHaveBeenCalledWith({
      travelProductRevisionId: uuid,
      mediaAssetId: uuid,
      usageRole: 'COVER',
    });
  });
  it('omits revoked media but propagates delivery infrastructure failures', async () => {
    prisma.$queryRaw
      .mockResolvedValueOnce([
        {
          id: uuid,
          slug: 'gunung-a',
          participation_type: 'OPEN_TRIP',
          revision_id: uuid,
          revision_number: 3,
          content_snapshot: snapshot,
          published_at: new Date(),
        },
      ])
      .mockResolvedValueOnce([
        { media_asset_id: uuid, usage_role: 'COVER', sort_order: 0, alt_text: null, caption: null },
      ]);
    media.resolveCatalogTravelProductMedia.mockRejectedValueOnce(new NotFoundException());
    await expect(service.getBySlug('gunung-a')).resolves.toMatchObject({ media: [] });
  });
  it('fails closed when a published snapshot is invalid', async () => {
    registry.validatePublished.mockImplementationOnce(() => {
      throw new Error('invalid');
    });
    prisma.$queryRaw.mockResolvedValueOnce([
      {
        id: uuid,
        slug: 'gunung-a',
        participation_type: 'OPEN_TRIP',
        revision_id: uuid,
        revision_number: 1,
        content_snapshot: {},
        published_at: new Date(),
      },
    ]);
    await expect(service.getBySlug('gunung-a')).rejects.toBeInstanceOf(
      InternalServerErrorException,
    );
  });
  it('retains the real total when a requested page has no rows', async () => {
    prisma.$queryRaw.mockResolvedValueOnce([{ total: 7n }]).mockResolvedValueOnce([]);
    await expect(service.list({ page: '9', pageSize: '1' })).resolves.toMatchObject({
      items: [],
      total: 7,
      page: 9,
    });
  });
  it('does not hide public media infrastructure failures', async () => {
    prisma.$queryRaw
      .mockResolvedValueOnce([
        {
          id: uuid,
          slug: 'gunung-a',
          participation_type: 'OPEN_TRIP',
          revision_id: uuid,
          revision_number: 3,
          content_snapshot: snapshot,
          published_at: new Date(),
        },
      ])
      .mockResolvedValueOnce([
        { media_asset_id: uuid, usage_role: 'COVER', sort_order: 0, alt_text: null, caption: null },
      ]);
    media.resolveCatalogTravelProductMedia.mockRejectedValueOnce(new ServiceUnavailableException());
    await expect(service.getBySlug('gunung-a')).rejects.toBeInstanceOf(ServiceUnavailableException);
  });
});
