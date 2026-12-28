import { describe, expect, it, vi } from 'vitest';
import { ConflictException, NotFoundException } from '@nestjs/common';
import type { PrismaService } from '@zirocraft/database';
import type { MediaDeliveryService } from '../../../../src/modules/media/media-delivery.service.js';
import type { AuditService } from '../../../../src/modules/identity-access/audit/audit.service.js';
import { SiteConfigurationRegistry } from '../../../../src/modules/cms/site-configuration.registry.js';
import { SiteConfigurationService } from '../../../../src/modules/cms/site-configuration.service.js';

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
    footerNavigation: [
      { label: 'Instagram', targetType: 'URL', target: 'https://instagram.com/nunadventure' },
    ],
    faqs: [
      { question: 'Berapa DP?', answer: 'DP tepat 50% atau FULL 100%.', category: 'Pembayaran' },
    ],
    seo: { title: 'NUN ADVENTURE', description: null, canonicalPath: '/', robots: 'index,follow' },
    contact: { whatsappNumber: null, email: null },
    social: { instagramUrl: null, tiktokUrl: null },
  };
}

describe('SiteConfigurationService', () => {
  it('returns only the published snapshot and filters unavailable PAGE navigation targets', async () => {
    const queryRaw = vi
      .fn()
      .mockResolvedValueOnce([
        { id: 'owner-1', revision_id: 'revision-1', content_snapshot: publishedSnapshot() },
      ])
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
    const service = new SiteConfigurationService(prisma, media, new SiteConfigurationRegistry(), {
      record: vi.fn(),
    } as unknown as AuditService);

    const result = await service.getPublic();

    expect(result.revisionId).toBe('revision-1');
    expect(result.headerNavigation.map((item) => item.target)).toEqual(['home', 'TRIP_CATALOG']);
    expect(result.faqs[0]?.answer).toBe('DP tepat 50% atau FULL 100%.');
    expect(result.brandLogo).toMatchObject({
      usageRole: 'BRAND_LOGO',
      altText: 'Logo NUN ADVENTURE',
    });
    expect(queryRaw).toHaveBeenCalledTimes(3);
  });

  it('does not expose draft or unpublished SiteConfiguration snapshots', async () => {
    const prisma = { $queryRaw: vi.fn().mockResolvedValue([]) } as unknown as PrismaService;
    const media = { resolveCmsSiteConfigurationMedia: vi.fn() } as unknown as MediaDeliveryService;
    const service = new SiteConfigurationService(prisma, media, new SiteConfigurationRegistry(), {
      record: vi.fn(),
    } as unknown as AuditService);

    await expect(service.getPublic()).rejects.toBeInstanceOf(NotFoundException);
    expect(media.resolveCmsSiteConfigurationMedia).not.toHaveBeenCalled();
  });

  it('returns the owner revision pointers and media associations to the admin reader', async () => {
    const queryRaw = vi
      .fn()
      .mockResolvedValueOnce([
        {
          id: 'owner-1',
          code: 'PRIMARY',
          status: 'DRAFT',
          current_draft_revision_id: 'revision-1',
          published_revision_id: null,
          created_at: new Date(0),
          updated_at: new Date(0),
        },
      ])
      .mockResolvedValueOnce([
        {
          id: 'revision-1',
          revision_number: 1,
          publication_state: 'DRAFT',
          content_snapshot: publishedSnapshot(),
          edited_by_user_id: null,
          created_at: new Date(0),
          published_at: null,
        },
      ])
      .mockResolvedValueOnce([
        {
          site_configuration_revision_id: 'revision-1',
          media_asset_id: 'media-1',
          usage_role: 'BRAND_LOGO',
          alt_text: 'Logo NUN ADVENTURE',
          caption: null,
        },
      ]);
    const prisma = { $queryRaw: queryRaw } as unknown as PrismaService;
    const media = { resolveCmsSiteConfigurationMedia: vi.fn() } as unknown as MediaDeliveryService;
    const service = new SiteConfigurationService(prisma, media, new SiteConfigurationRegistry(), {
      record: vi.fn(),
    } as unknown as AuditService);

    const result = await service.getAdmin();

    expect(result.currentDraft?.id).toBe('revision-1');
    expect(result.revisions[0]?.mediaAssociations[0]).toMatchObject({
      mediaAssetId: 'media-1',
      usageRole: 'BRAND_LOGO',
      caption: null,
    });
  });
  it('previews only the current draft and reports unavailable PAGE targets', async () => {
    const queryRaw = vi
      .fn()
      .mockResolvedValueOnce([{ owner_id: 'owner-1', content_snapshot: publishedSnapshot() }])
      .mockResolvedValueOnce([{ slug: 'home' }])
      .mockResolvedValueOnce([]);
    const prisma = { $queryRaw: queryRaw } as unknown as PrismaService;
    const media = { resolveCmsSiteConfigurationMedia: vi.fn() } as unknown as MediaDeliveryService;
    const audit = { record: vi.fn().mockResolvedValue(undefined) } as unknown as AuditService;
    const service = new SiteConfigurationService(
      prisma,
      media,
      new SiteConfigurationRegistry(),
      audit,
    );

    const result = await service.preview('revision-1', 'user-1', {
      requestId: 'request-1',
      sourceIp: '127.0.0.1',
      userAgent: 'test',
    });

    expect(result.warnings).toContainEqual({
      code: 'CMS_SITE_CONFIGURATION_PAGE_TARGET_UNAVAILABLE',
      target: 'about',
    });
    expect(audit.record).toHaveBeenCalledOnce();
  });

  it('publishes atomically after policy and media invariants pass', async () => {
    const tx = {
      $queryRaw: vi
        .fn()
        .mockResolvedValueOnce([
          {
            id: 'owner-1',
            current_draft_revision_id: 'revision-1',
            published_revision_id: null,
          },
        ])
        .mockResolvedValueOnce([{ content_snapshot: publishedSnapshot() }])
        .mockResolvedValueOnce([{ slug: 'privacy' }, { slug: 'terms' }, { slug: 'refund' }])
        .mockResolvedValueOnce([]),
      $executeRaw: vi.fn().mockResolvedValue(1),
    };
    const prisma = {
      $transaction: vi.fn(async (callback: (client: typeof tx) => Promise<unknown>) =>
        callback(tx),
      ),
    } as unknown as PrismaService;
    const media = { resolveCmsSiteConfigurationMedia: vi.fn() } as unknown as MediaDeliveryService;
    const audit = { record: vi.fn().mockResolvedValue(undefined) } as unknown as AuditService;
    const service = new SiteConfigurationService(
      prisma,
      media,
      new SiteConfigurationRegistry(),
      audit,
    );

    const result = await service.publish('revision-1', 'user-1', {
      requestId: 'request-1',
      sourceIp: '127.0.0.1',
      userAgent: 'test',
    });

    expect(result).toEqual({ revisionId: 'revision-1', status: 'PUBLISHED' });
    expect(tx.$executeRaw).toHaveBeenCalledTimes(2);
    expect(audit.record).toHaveBeenCalledOnce();
  });

  it('unpublishes without clearing the last published revision pointer', async () => {
    const tx = {
      $queryRaw: vi.fn().mockResolvedValueOnce([
        {
          id: 'owner-1',
          status: 'PUBLISHED',
          published_revision_id: 'revision-1',
        },
      ]),
      $executeRaw: vi.fn().mockResolvedValue(1),
    };
    const prisma = {
      $transaction: vi.fn(async (callback: (client: typeof tx) => Promise<unknown>) =>
        callback(tx),
      ),
    } as unknown as PrismaService;
    const media = { resolveCmsSiteConfigurationMedia: vi.fn() } as unknown as MediaDeliveryService;
    const audit = { record: vi.fn().mockResolvedValue(undefined) } as unknown as AuditService;
    const service = new SiteConfigurationService(
      prisma,
      media,
      new SiteConfigurationRegistry(),
      audit,
    );

    const result = await service.unpublish('Owner requested temporary maintenance', 'user-1', {
      requestId: 'request-1',
      sourceIp: '127.0.0.1',
      userAgent: 'test',
    });

    expect(result).toEqual({ revisionId: 'revision-1', status: 'UNPUBLISHED' });
    expect(tx.$executeRaw).toHaveBeenCalledOnce();
    expect(audit.record).toHaveBeenCalledOnce();
  });

  it('rejects a stale draft pointer without mutating publication state', async () => {
    const tx = {
      $queryRaw: vi.fn().mockResolvedValueOnce([
        {
          id: 'owner-1',
          current_draft_revision_id: 'newer-revision',
          published_revision_id: null,
        },
      ]),
      $executeRaw: vi.fn().mockResolvedValue(1),
    };
    const prisma = {
      $transaction: vi.fn(async (callback: (client: typeof tx) => Promise<unknown>) =>
        callback(tx),
      ),
    } as unknown as PrismaService;
    const media = { resolveCmsSiteConfigurationMedia: vi.fn() } as unknown as MediaDeliveryService;
    const audit = { record: vi.fn().mockResolvedValue(undefined) } as unknown as AuditService;
    const service = new SiteConfigurationService(
      prisma,
      media,
      new SiteConfigurationRegistry(),
      audit,
    );

    await expect(
      service.publish('stale-revision', 'user-1', {
        requestId: 'request-1',
      }),
    ).rejects.toBeInstanceOf(ConflictException);

    expect(tx.$executeRaw).not.toHaveBeenCalled();
    expect(audit.record).not.toHaveBeenCalled();
  });

  it('blocks publication when the associated brand logo is not publicly eligible', async () => {
    const tx = {
      $queryRaw: vi
        .fn()
        .mockResolvedValueOnce([
          {
            id: 'owner-1',
            current_draft_revision_id: 'revision-1',
            published_revision_id: null,
          },
        ])
        .mockResolvedValueOnce([{ content_snapshot: publishedSnapshot() }])
        .mockResolvedValueOnce([{ slug: 'privacy' }, { slug: 'terms' }, { slug: 'refund' }])
        .mockResolvedValueOnce([
          {
            usage_role: 'BRAND_LOGO',
            alt_text: 'Logo NUN ADVENTURE',
            purpose: 'CMS_CONTENT',
            scan_status: 'CLEAN',
            visibility: 'PRIVATE',
            public_delivery_blocked_at: null,
            storage_object_version: 'v1',
            storage_delete_reserved_at: null,
            storage_delete_started_at: null,
            storage_deleted_at: null,
            thumbnail_ready: true,
            display_ready: true,
          },
        ]),
      $executeRaw: vi.fn().mockResolvedValue(1),
    };
    const prisma = {
      $transaction: vi.fn(async (callback: (client: typeof tx) => Promise<unknown>) =>
        callback(tx),
      ),
    } as unknown as PrismaService;
    const media = { resolveCmsSiteConfigurationMedia: vi.fn() } as unknown as MediaDeliveryService;
    const audit = { record: vi.fn().mockResolvedValue(undefined) } as unknown as AuditService;
    const service = new SiteConfigurationService(
      prisma,
      media,
      new SiteConfigurationRegistry(),
      audit,
    );

    await expect(
      service.publish('revision-1', 'user-1', {
        requestId: 'request-1',
      }),
    ).rejects.toBeInstanceOf(ConflictException);

    expect(tx.$executeRaw).not.toHaveBeenCalled();
    expect(audit.record).not.toHaveBeenCalled();
  });

  it('saves a new immutable draft from editable fields and captures active source records', async () => {
    const tx = {
      $queryRaw: vi
        .fn()
        .mockResolvedValueOnce([
          {
            id: 'owner-1',
            current_draft_revision_id: 'revision-1',
            published_revision_id: null,
          },
        ])
        .mockResolvedValueOnce([{ publication_state: 'DRAFT' }])
        .mockResolvedValueOnce([
          { id: 'menu-header', code: 'HEADER_PRIMARY' },
          { id: 'menu-footer', code: 'FOOTER_PRIMARY' },
        ])
        .mockResolvedValueOnce([{ locked: 1 }])
        .mockResolvedValueOnce([{ locked: 1 }])
        .mockResolvedValueOnce([{ locked: 1 }])
        .mockResolvedValueOnce([
          {
            code: 'HEADER_PRIMARY',
            label: 'Beranda',
            target_type: 'PAGE',
            target_value: 'home',
            sort_order: 0,
          },
          {
            code: 'FOOTER_PRIMARY',
            label: 'Kontak',
            target_type: 'PAGE',
            target_value: 'contact',
            sort_order: 0,
          },
        ])
        .mockResolvedValueOnce([
          {
            question: 'Bagaimana pembayaran?',
            answer: 'DP 50% atau FULL 100%.',
            category: 'Pembayaran',
          },
        ])
        .mockResolvedValueOnce([{ next_revision_number: 2 }]),
      $executeRaw: vi.fn().mockResolvedValue(1),
    };
    const prisma = {
      $transaction: vi.fn(async (callback: (client: typeof tx) => Promise<unknown>) =>
        callback(tx),
      ),
    } as unknown as PrismaService;
    const media = { resolveCmsSiteConfigurationMedia: vi.fn() } as unknown as MediaDeliveryService;
    const audit = { record: vi.fn().mockResolvedValue(undefined) } as unknown as AuditService;
    const service = new SiteConfigurationService(
      prisma,
      media,
      new SiteConfigurationRegistry(),
      audit,
    );
    const editable = {
      header: { brandName: 'NUN ADVENTURE' },
      footer: {
        brandName: 'NUN ADVENTURE',
        description: 'Petualangan aman dan berkesan.',
        physicalAddress: null,
        policyLinks: {
          privacy: { label: 'Privasi', pageSlug: 'privacy' },
          terms: { label: 'Syarat', pageSlug: 'terms' },
          refund: { label: 'Refund', pageSlug: 'refund' },
        },
      },
      headerCta: null,
      seo: {
        title: 'NUN ADVENTURE',
        description: null,
        canonicalPath: '/',
        robots: 'index,follow',
      },
      contact: { whatsappNumber: null, email: null },
      social: { instagramUrl: null, tiktokUrl: null },
    };

    const result = await service.saveDraft('revision-1', editable, undefined, 'user-1', {
      requestId: 'request-1',
      sourceIp: '127.0.0.1',
      userAgent: 'test',
    });

    expect(result).toMatchObject({ revisionNumber: 2, publicationState: 'DRAFT' });
    expect(tx.$executeRaw).toHaveBeenCalledTimes(4);
    expect(audit.record).toHaveBeenCalledOnce();
  });

  it('rejects stale draft saves before reading source records or writing', async () => {
    const tx = {
      $queryRaw: vi.fn().mockResolvedValueOnce([
        {
          id: 'owner-1',
          current_draft_revision_id: 'newer-revision',
          published_revision_id: null,
        },
      ]),
      $executeRaw: vi.fn(),
    };
    const prisma = {
      $transaction: vi.fn(async (callback: (client: typeof tx) => Promise<unknown>) =>
        callback(tx),
      ),
    } as unknown as PrismaService;
    const media = { resolveCmsSiteConfigurationMedia: vi.fn() } as unknown as MediaDeliveryService;
    const audit = { record: vi.fn() } as unknown as AuditService;
    const service = new SiteConfigurationService(
      prisma,
      media,
      new SiteConfigurationRegistry(),
      audit,
    );

    await expect(
      service.saveDraft('stale-revision', {}, undefined, 'user-1', {
        requestId: 'request-1',
      }),
    ).rejects.toBeInstanceOf(ConflictException);
    expect(tx.$queryRaw).toHaveBeenCalledOnce();
    expect(tx.$executeRaw).not.toHaveBeenCalled();
    expect(audit.record).not.toHaveBeenCalled();
  });
});
