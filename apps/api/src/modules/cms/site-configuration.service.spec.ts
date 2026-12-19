import { describe, expect, it, vi } from 'vitest';
import { NotFoundException } from '@nestjs/common';
import type { PrismaService } from '@zirocraft/database';
import type { MediaDeliveryService } from '../media/media-delivery.service.js';
import type { AuditService } from '../identity-access/audit/audit.service.js';
import { SiteConfigurationRegistry } from './site-configuration.registry.js';
import { SiteConfigurationService } from './site-configuration.service.js';

function publishedSnapshot() {
  return {
    schemaVersion: 1,
    header: { brandName: 'NUN ADVENTURE' },
    footer: {
      brandName: 'NUN ADVENTURE',
      description: 'Petualangan aman dan berkesan.',
      physicalAddress: null,
      policyLinks: {
        privacy: { label: 'Privasi', pageSlug: 'privacy' },
        terms: { label: 'Syarat dan Ketentuan', pageSlug: 'terms' },
        refund: { label: 'Kebijakan Refund', pageSlug: 'refund' },
      },
    },
    headerCta: null,
    headerNavigation: [
      { label: 'Beranda', targetType: 'PAGE', target: 'home' },
      { label: 'Paket Trip', targetType: 'SYSTEM_ROUTE', target: 'TRIP_CATALOG' },
      { label: 'Tentang Kami', targetType: 'PAGE', target: 'about' },
    ],
    footerNavigation: [{ label: 'Instagram', targetType: 'URL', target: 'https://instagram.com/nunadventure' }],
    faqs: [{ question: 'Berapa DP?', answer: 'DP tepat 50% atau FULL 100%.', category: 'Pembayaran' }],
    seo: { title: 'NUN ADVENTURE', description: null, canonicalPath: '/', robots: 'index,follow' },
    contact: { whatsappNumber: null, email: null },
    social: { instagramUrl: null, tiktokUrl: null },
  };
}

describe('SiteConfigurationService', () => {
  it('returns only the published snapshot and filters unavailable PAGE navigation targets', async () => {
    const queryRaw = vi.fn()
      .mockResolvedValueOnce([{ id: 'owner-1', revision_id: 'revision-1', content_snapshot: publishedSnapshot() }])
      .mockResolvedValueOnce([{ slug: 'home' }])
      .mockResolvedValueOnce([{ media_asset_id: 'media-1', usage_role: 'BRAND_LOGO' }]);
    const prisma = { $queryRaw: queryRaw } as unknown as PrismaService;
    const media = {
      resolveCmsSiteConfigurationMedia: vi.fn().mockResolvedValue({
        url: 'https://media.example/logo.webp',
        usageRole: 'BRAND_LOGO',
        altText: 'Logo NUN ADVENTURE',
        caption: null,
      }),
    } as unknown as MediaDeliveryService;
    const service = new SiteConfigurationService(prisma, media, new SiteConfigurationRegistry(), { record: vi.fn() } as unknown as AuditService);

    const result = await service.getPublic();

    expect(result.revisionId).toBe('revision-1');
    expect(result.headerNavigation.map(item => item.target)).toEqual(['home', 'TRIP_CATALOG']);
    expect(result.faqs[0]?.answer).toBe('DP tepat 50% atau FULL 100%.');
    expect(result.brandLogo).toMatchObject({ usageRole: 'BRAND_LOGO', altText: 'Logo NUN ADVENTURE' });
    expect(queryRaw).toHaveBeenCalledTimes(3);
  });

  it('does not expose draft or unpublished SiteConfiguration snapshots', async () => {
    const prisma = { $queryRaw: vi.fn().mockResolvedValue([]) } as unknown as PrismaService;
    const media = { resolveCmsSiteConfigurationMedia: vi.fn() } as unknown as MediaDeliveryService;
    const service = new SiteConfigurationService(prisma, media, new SiteConfigurationRegistry(), { record: vi.fn() } as unknown as AuditService);

    await expect(service.getPublic()).rejects.toBeInstanceOf(NotFoundException);
    expect(media.resolveCmsSiteConfigurationMedia).not.toHaveBeenCalled();
  });

  it('returns the owner revision pointers and media associations to the admin reader', async () => {
    const queryRaw = vi.fn()
      .mockResolvedValueOnce([{
        id: 'owner-1', code: 'PRIMARY', status: 'DRAFT',
        current_draft_revision_id: 'revision-1', published_revision_id: null,
        created_at: new Date(0), updated_at: new Date(0),
      }])
      .mockResolvedValueOnce([{
        id: 'revision-1', revision_number: 1, publication_state: 'DRAFT',
        content_snapshot: publishedSnapshot(), edited_by_user_id: null,
        created_at: new Date(0), published_at: null,
      }])
      .mockResolvedValueOnce([{
        site_configuration_revision_id: 'revision-1', media_asset_id: 'media-1',
        usage_role: 'BRAND_LOGO', alt_text: 'Logo NUN ADVENTURE', caption: null,
      }]);
    const prisma = { $queryRaw: queryRaw } as unknown as PrismaService;
    const media = { resolveCmsSiteConfigurationMedia: vi.fn() } as unknown as MediaDeliveryService;
    const service = new SiteConfigurationService(prisma, media, new SiteConfigurationRegistry(), { record: vi.fn() } as unknown as AuditService);

    const result = await service.getAdmin();

    expect(result.currentDraft?.id).toBe('revision-1');
    expect(result.revisions[0]?.mediaAssociations[0]).toMatchObject({
      mediaAssetId: 'media-1', usageRole: 'BRAND_LOGO', caption: null,
    });
  });
});
