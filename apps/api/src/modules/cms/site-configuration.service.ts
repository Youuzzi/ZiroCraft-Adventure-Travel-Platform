import { Injectable, InternalServerErrorException, NotFoundException } from '@nestjs/common';
import { PrismaService } from '@zirocraft/database';
import { MediaDeliveryService } from '../media/media-delivery.service.js';
import type { PublicMediaRef } from '../media/media-delivery.service.js';
import { SiteConfigurationRegistry, type SiteConfigurationSnapshotV1 } from './site-configuration.registry.js';

type SiteConfigurationRow = {
  id: string;
  code: string;
  status: string;
  current_draft_revision_id: string | null;
  published_revision_id: string | null;
  created_at: Date;
  updated_at: Date;
};

@Injectable()
export class SiteConfigurationService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly media: MediaDeliveryService,
    private readonly registry: SiteConfigurationRegistry,
  ) {}

  async getAdmin() {
    const rows = await this.prisma.$queryRaw<SiteConfigurationRow[]>`
      SELECT id, code, status, current_draft_revision_id, published_revision_id, created_at, updated_at
      FROM site_configurations WHERE code = 'PRIMARY' LIMIT 1
    `;
    const owner = rows[0];
    if (!owner) throw new NotFoundException({ code: 'CMS_SITE_CONFIGURATION_NOT_PROVISIONED' });

    const revisions = await this.prisma.$queryRaw<Array<{
      id: string; revision_number: number; publication_state: string;
      content_snapshot: unknown; edited_by_user_id: string | null;
      created_at: Date; published_at: Date | null;
    }>>`
      SELECT id, revision_number, publication_state, content_snapshot, edited_by_user_id, created_at, published_at
      FROM site_configuration_revisions
      WHERE site_configuration_id = ${owner.id}::uuid
      ORDER BY revision_number DESC
    `;
    const revisionIds = revisions.map(revision => revision.id);
    const associations = revisionIds.length
      ? await this.prisma.$queryRaw<Array<{
          site_configuration_revision_id: string; media_asset_id: string;
          usage_role: string; alt_text: string | null; caption: string | null;
        }>>`
          SELECT site_configuration_revision_id, media_asset_id, usage_role, alt_text, caption
          FROM site_configuration_revision_media
          WHERE site_configuration_revision_id = ANY(${revisionIds}::uuid[])
          ORDER BY site_configuration_revision_id, usage_role
        `
      : [];

    return {
      ...owner,
      currentDraft: revisions.find(item => item.id === owner.current_draft_revision_id) ?? null,
      published: revisions.find(item => item.id === owner.published_revision_id) ?? null,
      revisions: revisions.map(revision => ({
        ...revision,
        mediaAssociations: associations
          .filter(item => item.site_configuration_revision_id === revision.id)
          .map(item => ({
            mediaAssetId: item.media_asset_id,
            usageRole: item.usage_role,
            altText: item.alt_text,
            caption: item.caption,
          })),
      })),
    };
  }

  async getPublic() {
    const rows = await this.prisma.$queryRaw<Array<{
      id: string; revision_id: string; content_snapshot: unknown;
    }>>`
      SELECT owner.id, revision.id AS revision_id, revision.content_snapshot
      FROM site_configurations owner
      INNER JOIN site_configuration_revisions revision
        ON revision.id = owner.published_revision_id
        AND revision.site_configuration_id = owner.id
        AND revision.publication_state = 'PUBLISHED'
      WHERE owner.code = 'PRIMARY' AND owner.status = 'PUBLISHED'
      LIMIT 1
    `;
    const current = rows[0];
    if (!current) throw new NotFoundException({ code: 'CMS_SITE_CONFIGURATION_NOT_PUBLISHED' });

    let snapshot: SiteConfigurationSnapshotV1;
    try {
      snapshot = this.registry.validate(current.content_snapshot);
    } catch {
      throw new InternalServerErrorException({ code: 'CMS_SITE_CONFIGURATION_PUBLISHED_SNAPSHOT_INVALID' });
    }

    const pageSlugs = [...new Set([
      ...snapshot.headerNavigation,
      ...snapshot.footerNavigation,
      ...(snapshot.headerCta ? [snapshot.headerCta] : []),
    ].filter(item => item.targetType === 'PAGE').map(item => item.target))];
    const publishedSlugs = new Set<string>();
    if (pageSlugs.length) {
      const pages = await this.prisma.$queryRaw<Array<{ slug: string }>>`
        SELECT page.slug
        FROM pages page
        INNER JOIN page_revisions revision
          ON revision.id = page.published_revision_id AND revision.page_id = page.id
          AND revision.publication_state = 'PUBLISHED'
        WHERE page.status = 'PUBLISHED' AND page.slug = ANY(${pageSlugs}::text[])
      `;
      for (const page of pages) publishedSlugs.add(page.slug);
    }

    const headerNavigation = snapshot.headerNavigation.filter(item =>
      item.targetType !== 'PAGE' || publishedSlugs.has(item.target));
    const footerNavigation = snapshot.footerNavigation.filter(item =>
      item.targetType !== 'PAGE' || publishedSlugs.has(item.target));

    const mediaRows = await this.prisma.$queryRaw<Array<{
      media_asset_id: string; usage_role: string;
    }>>`
      SELECT media_asset_id, usage_role
      FROM site_configuration_revision_media
      WHERE site_configuration_revision_id = ${current.revision_id}::uuid
        AND usage_role = 'BRAND_LOGO'
      ORDER BY id
    `;
    if (mediaRows.length > 1) {
      throw new InternalServerErrorException({ code: 'CMS_SITE_CONFIGURATION_BRAND_LOGO_CARDINALITY_INVALID' });
    }

    let brandLogo: PublicMediaRef | null = null;
    const association = mediaRows[0];
    if (association) {
      try {
        brandLogo = await this.media.resolveCmsSiteConfigurationMedia({
          revisionId: current.revision_id,
          mediaAssetId: association.media_asset_id,
          usageRole: association.usage_role,
        });
      } catch (error) {
        if (!(error instanceof NotFoundException)) throw error;
      }
    }

    const headerCta = snapshot.headerCta?.targetType === 'PAGE'
      && !publishedSlugs.has(snapshot.headerCta.target) ? null : snapshot.headerCta;

    return {
      revisionId: current.revision_id,
      brandLogo,
      header: snapshot.header,
      footer: snapshot.footer,
      headerNavigation,
      headerCta,
      footerNavigation,
      faqs: snapshot.faqs,
      seo: snapshot.seo,
      contact: snapshot.contact,
      social: snapshot.social,
    };
  }
}
