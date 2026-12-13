import { BadRequestException, InternalServerErrorException, NotFoundException } from '@nestjs/common';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { CmsPageService } from './cms-page.service.js';
import { CmsTemplateRegistry } from './cms-template.registry.js';

describe('CmsPageService public projection', () => {
  const prisma = { $queryRaw: vi.fn() };
  let service: CmsPageService;

  beforeEach(() => {
    vi.resetAllMocks();
    service = new CmsPageService(prisma as never, new CmsTemplateRegistry(), { record: vi.fn() } as never);
  });

  it('returns the published projection for a fixed template', async () => {
    prisma.$queryRaw.mockResolvedValueOnce([{
      slug: 'tentang-kami',
      template_key: 'ABOUT',
      revision_id: 'revision-1',
      content_snapshot: {
        schemaVersion: 1, templateVersion: 1,
        content: { hero: { title: 'Tentang NUN ADVENTURE' }, story: { heading: 'Cerita Kami', body: 'Kenali tim kami.' } },
        mediaSlots: {},
      },
    }]).mockResolvedValueOnce([]);
    await expect(service.getPublicPage('tentang-kami')).resolves.toEqual({
      slug: 'tentang-kami', templateKey: 'ABOUT', templateVersion: 1,
      schemaVersion: 1, revisionId: 'revision-1',
      content: { hero: { title: 'Tentang NUN ADVENTURE' }, story: { heading: 'Cerita Kami', body: 'Kenali tim kami.' } }, media: [], seo: null,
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
    prisma.$queryRaw.mockResolvedValueOnce([{
      slug: 'our-team', template_key: 'TEAM_DIRECTORY', revision_id: 'revision-1',
      content_snapshot: { schemaVersion: 1, templateVersion: 1, content: { hero: { title: 'About' }, injected: true }, mediaSlots: {} },
    }]);
    await expect(service.getPublicPage('our-team')).rejects.toBeInstanceOf(InternalServerErrorException);
  });
});
