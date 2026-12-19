import { NotFoundException, ServiceUnavailableException } from '@nestjs/common';
import { plainToInstance } from 'class-transformer';
import { validateSync } from 'class-validator';
import { describe, expect, it, vi } from 'vitest';
import type { PrismaService } from '@zirocraft/database';
import type { AuditService } from '../identity-access/audit/audit.service.js';
import type { MediaDeliveryService } from '../media/media-delivery.service.js';
import type { MediaStorageGateway } from '../media/media-storage.gateway.js';
import type { TeamMemberContentDto } from './dto/team-member-content.dto.js';
import { UpdateTeamMemberProfileDraftDto } from './dto/update-team-member-profile-draft.dto.js';
import { TeamMemberProfileService } from './team-member-profile.service.js';

function createService(
  mediaDelivery = {} as MediaDeliveryService,
  storageGateway = {} as MediaStorageGateway,
) {
  return new TeamMemberProfileService(
    {} as PrismaService,
    {} as AuditService,
    mediaDelivery,
    storageGateway,
  );
}

describe('TeamMemberProfileService', () => {
  it('normalizes an allowed Team Directory content snapshot and keeps zero trip count', () => {
    const service = createService();
    const toSnapshot = Reflect.get(service, 'toSnapshot') as (input: TeamMemberContentDto) => Record<string, unknown>;
    const result = toSnapshot.call(service, {
      displayName: '  NUN Guide  ',
      roleLabel: 'Mountain Guide',
      biography: 'Experienced outdoor guide.',
      experienceLabel: '18 years',
      experienceStartYear: 2008,
      tripCount: 0,
      ratingValue: null,
      reviewCount: null,
      specialties: ['Mountain trekking'],
      credentials: [{ name: 'Outdoor First Aid', issuer: 'Training Provider', year: 2024 }],
    });

    expect(result).toMatchObject({
      displayName: 'NUN Guide',
      roleLabel: 'Mountain Guide',
      experienceStartYear: 2008,
      tripCount: 0,
      ratingValue: null,
      reviewCount: null,
      specialties: ['Mountain trekking'],
    });
  });

  it('rejects HTML in biography instead of storing executable markup', () => {
    const service = createService();
    const toSnapshot = Reflect.get(service, 'toSnapshot') as (input: TeamMemberContentDto) => Record<string, unknown>;

    expect(() => toSnapshot.call(service, {
      displayName: 'NUN Guide',
      biography: '<script>alert(1)</script>',
      specialties: [],
      credentials: [],
    })).toThrowError(expect.objectContaining({
      response: { code: 'TEAM_MEMBER_BIOGRAPHY_MUST_BE_PLAIN_TEXT' },
    }));
  });

  it('requires rating value and review count to be supplied together', () => {
    const service = createService();
    const toSnapshot = Reflect.get(service, 'toSnapshot') as (input: TeamMemberContentDto) => Record<string, unknown>;

    expect(() => toSnapshot.call(service, {
      displayName: 'NUN Guide',
      ratingValue: 4.8,
      specialties: [],
      credentials: [],
    })).toThrowError(expect.objectContaining({
      response: { code: 'TEAM_MEMBER_RATING_PAIR_INVALID' },
    }));
  });

  it('creates the official NUN Private Trip WhatsApp CTA using only the selected member name', () => {
    const service = createService();
    const buildUrl = Reflect.get(service, 'privateTripWhatsAppUrl') as (number: string, memberName: string) => string;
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
    const service = createService(mediaDelivery);
    const resolve = Reflect.get(service, 'resolvePublicTeamMemberMedia') as (input: {
      teamMemberProfileRevisionId: string; mediaAssetId: string; usageRole: string;
    }) => Promise<unknown | null>;

    await expect(resolve.call(service, {
      teamMemberProfileRevisionId: '00000000-0000-4000-8000-000000000001',
      mediaAssetId: '00000000-0000-4000-8000-000000000002',
      usageRole: 'PORTRAIT',
    })).resolves.toBeNull();
  });

  it('does not hide storage delivery failures as missing Team Directory media', async () => {
    const mediaDelivery = {
      resolveTeamMemberProfileMedia: async () => {
        throw new ServiceUnavailableException({ code: 'MEDIA_PUBLIC_DELIVERY_UNAVAILABLE' });
      },
    } as unknown as MediaDeliveryService;
    const service = createService(mediaDelivery);
    const resolve = Reflect.get(service, 'resolvePublicTeamMemberMedia') as (input: {
      teamMemberProfileRevisionId: string; mediaAssetId: string; usageRole: string;
    }) => Promise<unknown | null>;

    await expect(resolve.call(service, {
      teamMemberProfileRevisionId: '00000000-0000-4000-8000-000000000001',
      mediaAssetId: '00000000-0000-4000-8000-000000000002',
      usageRole: 'PORTRAIT',
    })).rejects.toBeInstanceOf(ServiceUnavailableException);
  });

  it('rejects markup in Team Directory fields rendered as plain text', () => {
    const service = createService();
    const toSnapshot = Reflect.get(service, 'toSnapshot') as (input: TeamMemberContentDto) => Record<string, unknown>;

    expect(() => toSnapshot.call(service, {
      displayName: 'NUN Guide',
      specialties: ['<img src=x onerror=alert(1)>'],
      credentials: [],
    })).toThrowError(expect.objectContaining({
      response: { code: 'TEAM_MEMBER_SPECIALTY_MUST_BE_PLAIN_TEXT' },
    }));
  });

  it('rejects markup in Team Directory media alt text and captions', () => {
    const service = createService();
    const normalize = Reflect.get(service, 'normalizeAssociations') as (input: Array<{
      mediaAssetId: string; usageRole: 'PORTRAIT' | 'GALLERY_IMAGE'; sortOrder: number; altText?: string;
    }>) => unknown;

    expect(() => normalize.call(service, [{
      mediaAssetId: '00000000-0000-4000-8000-000000000002',
      usageRole: 'PORTRAIT', sortOrder: 0, altText: '<svg onload=alert(1)>',
    }])).toThrowError(expect.objectContaining({
      response: { code: 'TEAM_MEMBER_MEDIA_TEXT_MUST_BE_PLAIN_TEXT' },
    }));
  });

  it('requires an explicit media association list when replacing a Team Directory draft', () => {
    const dto = plainToInstance(UpdateTeamMemberProfileDraftDto, {
      expectedRevisionId: null,
      contentSnapshot: { displayName: 'NUN Guide', specialties: [], credentials: [] },
    });

    expect(validateSync(dto).map(error => error.property)).toContain('mediaAssociations');
  });

  it('uses the Team Directory revision status column when counting public profiles', async () => {
    const queryRawUnsafe = vi.fn()
      .mockResolvedValueOnce([{ total: 0n }])
      .mockResolvedValueOnce([]);
    const service = new TeamMemberProfileService(
      { $queryRawUnsafe: queryRawUnsafe } as never, {} as AuditService, {} as MediaDeliveryService, {} as MediaStorageGateway,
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
    const queryRaw = vi.fn()
      .mockResolvedValueOnce([{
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
          credentials: [{
            name: 'Outdoor First Aid',
            issuer: 'Training Provider',
            year: 2024,
            displayNote: 'Valid',
          }],
        },
      }])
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
    const service = new TeamMemberProfileService(
      { $queryRaw: queryRaw } as never,
      {} as AuditService,
      { resolveTeamMemberProfileMedia } as unknown as MediaDeliveryService,
      {} as MediaStorageGateway,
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
