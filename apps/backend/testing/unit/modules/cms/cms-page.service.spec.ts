import {
  BadRequestException,
  InternalServerErrorException,
  NotFoundException,
  ServiceUnavailableException,
} from '@nestjs/common';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { CmsPageService } from '../../../../src/modules/cms/cms-page.service.js';
import { CmsTemplateRegistry } from '../../../../src/modules/cms/cms-template.registry.js';

describe('CmsPageService public projection', () => {
  const prisma = { $queryRaw: vi.fn() };
  let service: CmsPageService;

  beforeEach(() => {
    vi.resetAllMocks();
    service = new CmsPageService(prisma as never, new CmsTemplateRegistry(), {
      record: vi.fn(),
    } as never);
  });

  it('returns the published projection for a fixed template', async () => {
    prisma.$queryRaw
      .mockResolvedValueOnce([
        {
          slug: 'tentang-kami',
          template_key: 'ABOUT',
          revision_id: 'revision-1',
          content_snapshot: {
            schemaVersion: 1,
            templateVersion: 1,
            content: {
              hero: { title: 'Tentang NUN ADVENTURE' },
              story: { heading: 'Cerita Kami', body: 'Kenali tim kami.' },
            },
            mediaSlots: {},
          },
        },
      ])
      .mockResolvedValueOnce([]);
    await expect(service.getPublicPage('tentang-kami')).resolves.toEqual({
      slug: 'tentang-kami',
      templateKey: 'ABOUT',
      templateVersion: 1,
      schemaVersion: 1,
      revisionId: 'revision-1',
      content: {
        hero: { title: 'Tentang NUN ADVENTURE' },
        story: { heading: 'Cerita Kami', body: 'Kenali tim kami.' },
      },
      media: [],
      seo: null,
    });
  });

  it('does not return drafts or unpublished pages', async () => {
    prisma.$queryRaw.mockResolvedValueOnce([]).mockResolvedValueOnce([]);
    await expect(service.getPublicPage('our-team')).rejects.toBeInstanceOf(NotFoundException);
  });

  it('rejects malformed slugs before querying the database', async () => {
    await expect(service.getPublicPage('../admin')).rejects.toBeInstanceOf(BadRequestException);
    expect(prisma.$queryRaw).not.toHaveBeenCalled();
  });

  it('fails closed if a published snapshot no longer matches its fixed template', async () => {
    prisma.$queryRaw.mockResolvedValueOnce([
      {
        slug: 'our-team',
        template_key: 'TEAM_DIRECTORY',
        revision_id: 'revision-1',
        content_snapshot: {
          schemaVersion: 1,
          templateVersion: 1,
          content: { hero: { title: 'About' }, injected: true },
          mediaSlots: {},
        },
      },
    ]);
    await expect(service.getPublicPage('our-team')).rejects.toBeInstanceOf(
      InternalServerErrorException,
    );
  });
  it('omits unavailable media without failing the published page projection', async () => {
    const mediaDelivery = {
      resolveCmsPageMedia: vi
        .fn()
        .mockRejectedValue(new NotFoundException({ code: 'PUBLIC_MEDIA_NOT_AVAILABLE' })),
    };
    const instance = new CmsPageService(
      prisma as never,
      new CmsTemplateRegistry(),
      { record: vi.fn() } as never,
      mediaDelivery as never,
    );
    const resolve = Reflect.get(instance, 'resolvePublicPageMedia') as (input: {
      pageRevisionId: string;
      mediaAssetId: string;
      usageRole: string;
    }) => Promise<unknown | null>;

    await expect(
      resolve.call(instance, {
        pageRevisionId: '00000000-0000-4000-8000-000000000001',
        mediaAssetId: '00000000-0000-4000-8000-000000000002',
        usageRole: 'HERO',
      }),
    ).resolves.toBeNull();
  });

  it('does not hide public media database or delivery outages', async () => {
    const mediaDelivery = {
      resolveCmsPageMedia: vi
        .fn()
        .mockRejectedValue(
          new ServiceUnavailableException({ code: 'MEDIA_PUBLIC_READ_DATABASE_NOT_CONFIGURED' }),
        ),
    };
    const instance = new CmsPageService(
      prisma as never,
      new CmsTemplateRegistry(),
      { record: vi.fn() } as never,
      mediaDelivery as never,
    );
    const resolve = Reflect.get(instance, 'resolvePublicPageMedia') as (input: {
      pageRevisionId: string;
      mediaAssetId: string;
      usageRole: string;
    }) => Promise<unknown | null>;

    await expect(
      resolve.call(instance, {
        pageRevisionId: '00000000-0000-4000-8000-000000000001',
        mediaAssetId: '00000000-0000-4000-8000-000000000002',
        usageRole: 'HERO',
      }),
    ).rejects.toBeInstanceOf(ServiceUnavailableException);
  });
});
