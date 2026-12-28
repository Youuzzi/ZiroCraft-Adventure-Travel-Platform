import 'reflect-metadata';
import { NotFoundException, ServiceUnavailableException } from '@nestjs/common';
import { describe, expect, it, vi } from 'vitest';
import type { PrismaService } from '@zirocraft/database';
import type { MediaDeliveryService } from '../../../../src/modules/media/media-delivery.service.js';
import { TeamMemberProfilePublicService } from '../../../../src/modules/cms/team-profile-public.service.js';

function createPublicService(mediaDelivery = {} as MediaDeliveryService) {
  return new TeamMemberProfilePublicService({} as PrismaService, mediaDelivery);
}

describe('TeamMemberProfilePublicService', () => {
  it('creates the official NUN Private Trip WhatsApp CTA using only the selected member name', () => {
    const service = createPublicService();
    const buildUrl = Reflect.get(service, 'privateTripWhatsAppUrl') as (
      number: string,
      memberName: string,
    ) => string;
    const url = new URL(buildUrl('+6281234567890', 'Sinta'));

    expect(url.origin + url.pathname).toBe('https://wa.me/6281234567890');
    const message = url.searchParams.get('text') ?? '';
    expect(message).toContain('NUN ADVENTURE');
    expect(message).toContain('Sinta');
    expect(message).not.toContain('Mountain Guide');
    expect(message).toContain('Private Trip');
  });
  it('keeps the published profile available when its media is no longer eligible for public delivery', async () => {
    const mediaDelivery = {
      resolveTeamMemberProfileMedia: async () => {
        throw new NotFoundException({ code: 'PUBLIC_MEDIA_NOT_AVAILABLE' });
      },
    } as unknown as MediaDeliveryService;
    const service = createPublicService(mediaDelivery);
    const resolve = Reflect.get(service, 'resolvePublicTeamMemberMedia') as (input: {
      teamMemberProfileRevisionId: string;
      mediaAssetId: string;
      usageRole: string;
    }) => Promise<unknown | null>;

    await expect(
      resolve.call(service, {
        teamMemberProfileRevisionId: '00000000-0000-4000-8000-000000000001',
        mediaAssetId: '00000000-0000-4000-8000-000000000002',
        usageRole: 'PORTRAIT',
      }),
    ).resolves.toBeNull();
  });

  it('does not hide storage delivery failures as missing Team Directory media', async () => {
    const mediaDelivery = {
      resolveTeamMemberProfileMedia: async () => {
        throw new ServiceUnavailableException({ code: 'MEDIA_PUBLIC_DELIVERY_UNAVAILABLE' });
      },
    } as unknown as MediaDeliveryService;
    const service = createPublicService(mediaDelivery);
    const resolve = Reflect.get(service, 'resolvePublicTeamMemberMedia') as (input: {
      teamMemberProfileRevisionId: string;
      mediaAssetId: string;
      usageRole: string;
    }) => Promise<unknown | null>;

    await expect(
      resolve.call(service, {
        teamMemberProfileRevisionId: '00000000-0000-4000-8000-000000000001',
        mediaAssetId: '00000000-0000-4000-8000-000000000002',
        usageRole: 'PORTRAIT',
      }),
    ).rejects.toBeInstanceOf(ServiceUnavailableException);
  });

  it('uses the Team Directory revision status column when counting public profiles', async () => {
    const queryRawUnsafe = vi
      .fn()
      .mockResolvedValueOnce([{ total: 0n }])
      .mockResolvedValueOnce([]);
    const service = new TeamMemberProfilePublicService(
      { $queryRawUnsafe: queryRawUnsafe } as never,
      {} as MediaDeliveryService,
    );

    await expect(service.publicList({})).resolves.toMatchObject({ total: 0, items: [] });
    expect(queryRawUnsafe.mock.calls[0]?.[0]).toContain("revision.status = 'PUBLISHED'");
    expect(queryRawUnsafe.mock.calls[0]?.[0]).not.toContain('revision.publication_state');
  });

  it('projects public team detail through the documented allowlist DTO', async () => {
    const resolveTeamMemberProfileMedia = vi.fn(async (input: { usageRole: string }) => ({
      url: `https://media.example/${input.usageRole.toLowerCase()}`,
      usageRole: input.usageRole,
      altText: null,
      caption: null,
    }));
    const queryRaw = vi
      .fn()
      .mockResolvedValueOnce([
        {
          id: '00000000-0000-4000-8000-000000000001',
          slug: 'sinta',
          category_code: 'GUIDE',
          revision_id: '00000000-0000-4000-8000-000000000002',
          content_snapshot: {
            displayName: 'Sinta',
            roleLabel: 'Mountain Guide',
            biography: 'Experienced guide.',
            experienceLabel: '12 years',
            experienceStartYear: 2014,
            tripCount: 30,
            ratingValue: 4.9,
            reviewCount: 12,
            specialties: ['Mountain trekking'],
            credentials: [
              {
                name: 'Outdoor First Aid',
                issuer: 'Training Provider',
                year: 2024,
                displayNote: 'Valid',
              },
            ],
          },
        },
      ])
      .mockResolvedValueOnce([
        {
          media_asset_id: '00000000-0000-4000-8000-000000000003',
          usage_role: 'PORTRAIT',
          sort_order: 0,
          alt_text: null,
          caption: null,
        },
        {
          media_asset_id: '00000000-0000-4000-8000-000000000004',
          usage_role: 'GALLERY_IMAGE',
          sort_order: 1,
          alt_text: null,
          caption: null,
        },
      ])
      .mockResolvedValueOnce([{ whatsapp_number: null }]);
    const service = new TeamMemberProfilePublicService(
      { $queryRaw: queryRaw } as never,
      { resolveTeamMemberProfileMedia } as unknown as MediaDeliveryService,
    );

    const result = await service.publicDetail('sinta');

    expect(result).toMatchObject({
      slug: 'sinta',
      categoryCode: 'GUIDE',
      credentials: ['Outdoor First Aid · Training Provider · 2024 · Valid'],
      portrait: { url: 'https://media.example/portrait' },
      gallery: [{ url: 'https://media.example/gallery_image' }],
      cta: null,
    });
    expect(result).not.toHaveProperty('media');
  });
});
