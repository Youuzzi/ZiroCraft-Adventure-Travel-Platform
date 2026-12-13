import { Injectable, InternalServerErrorException, NotFoundException } from '@nestjs/common';
import { PrismaService } from '@zirocraft/database';
import { CmsTemplateRegistry } from './cms-template.registry.js';

@Injectable()
export class CmsPageService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly templates: CmsTemplateRegistry,
  ) {}

  async getPublicPage(slug: string) {
    if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug) || slug.length > 180) {
      throw new NotFoundException({ code: 'CMS_PAGE_NOT_FOUND' });
    }
    const rows = await this.prisma.$queryRaw<Array<{
      slug: string;
      template_key: string;
      revision_id: string;
      content_snapshot: unknown;
    }>>`
      SELECT page.slug, page.template_key, revision.id AS revision_id, revision.content_snapshot
      FROM pages page
      INNER JOIN page_revisions revision
        ON revision.id = page.published_revision_id AND revision.page_id = page.id
      WHERE page.slug = ${slug}
        AND page.status = 'PUBLISHED'
        AND revision.publication_state = 'PUBLISHED'
      LIMIT 1
    `;
    const page = rows[0];
    if (!page) throw new NotFoundException({ code: 'CMS_PAGE_NOT_FOUND' });

    try {
      const snapshot = this.templates.validate(page.template_key, page.content_snapshot);
      return {
        slug: page.slug,
        templateKey: page.template_key,
        templateVersion: snapshot.templateVersion,
        schemaVersion: snapshot.schemaVersion,
        revisionId: page.revision_id,
        content: snapshot.content,
        seo: snapshot.seo ?? null,
      };
    } catch {
      throw new InternalServerErrorException({ code: 'CMS_PAGE_PUBLISHED_SNAPSHOT_INVALID' });
    }
  }
}
