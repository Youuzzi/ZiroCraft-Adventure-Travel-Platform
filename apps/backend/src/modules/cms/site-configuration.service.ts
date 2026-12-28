import { randomUUID } from 'node:crypto';
import {
  BadRequestException,
  ConflictException,
  Injectable,
  InternalServerErrorException,
  NotFoundException,
} from '@nestjs/common';
import { PrismaService } from '@zirocraft/database';
import { MediaDeliveryService } from '../media/media-delivery.service.js';
import { AuditService } from '../identity-access/audit/audit.service.js';
import type { AuditRequestContext } from '../../common/request-context.js';
import type { PublicMediaRef } from '../media/media-delivery.service.js';
import {
  SiteConfigurationRegistry,
  type SiteConfigurationSnapshotV1,
} from './site-configuration.registry.js';
import type { SiteConfigurationMediaAssociationDto } from './dto/site-configuration.dto.js';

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
    private readonly audit: AuditService,
  ) {}

  async getAdmin() {
    const rows = await this.prisma.$queryRaw<SiteConfigurationRow[]>`
      SELECT id, code, status, current_draft_revision_id, published_revision_id, created_at, updated_at
      FROM site_configurations WHERE code = 'PRIMARY' LIMIT 1
    `;
    const owner = rows[0];
    if (!owner) throw new NotFoundException({ code: 'CMS_SITE_CONFIGURATION_NOT_PROVISIONED' });

    const revisions = await this.prisma.$queryRaw<
      Array<{
        id: string;
        revision_number: number;
        publication_state: string;
        content_snapshot: unknown;
        edited_by_user_id: string | null;
        created_at: Date;
        published_at: Date | null;
      }>
    >`
      SELECT id, revision_number, publication_state, content_snapshot, edited_by_user_id, created_at, published_at
      FROM site_configuration_revisions
      WHERE site_configuration_id = ${owner.id}::uuid
      ORDER BY revision_number DESC
    `;
    const revisionIds = revisions.map((revision) => revision.id);
    const associations = revisionIds.length
      ? await this.prisma.$queryRaw<
          Array<{
            site_configuration_revision_id: string;
            media_asset_id: string;
            usage_role: string;
            alt_text: string | null;
            caption: string | null;
          }>
        >`
          SELECT site_configuration_revision_id, media_asset_id, usage_role, alt_text, caption
          FROM site_configuration_revision_media
          WHERE site_configuration_revision_id = ANY(${revisionIds}::uuid[])
          ORDER BY site_configuration_revision_id, usage_role
        `
      : [];

    return {
      ...owner,
      currentDraft: revisions.find((item) => item.id === owner.current_draft_revision_id) ?? null,
      published: revisions.find((item) => item.id === owner.published_revision_id) ?? null,
      revisions: revisions.map((revision) => ({
        ...revision,
        mediaAssociations: associations
          .filter((item) => item.site_configuration_revision_id === revision.id)
          .map((item) => ({
            mediaAssetId: item.media_asset_id,
            usageRole: item.usage_role,
            altText: item.alt_text,
            caption: item.caption,
          })),
      })),
    };
  }

  async getPublic() {
    const rows = await this.prisma.$queryRaw<
      Array<{
        id: string;
        revision_id: string;
        content_snapshot: unknown;
      }>
    >`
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
      throw new InternalServerErrorException({
        code: 'CMS_SITE_CONFIGURATION_PUBLISHED_SNAPSHOT_INVALID',
      });
    }

    const pageSlugs = [
      ...new Set(
        [
          ...snapshot.headerNavigation,
          ...snapshot.footerNavigation,
          ...(snapshot.headerCta ? [snapshot.headerCta] : []),
        ]
          .filter((item) => item.targetType === 'PAGE')
          .map((item) => item.target),
      ),
    ];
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

    const headerNavigation = snapshot.headerNavigation.filter(
      (item) => item.targetType !== 'PAGE' || publishedSlugs.has(item.target),
    );
    const footerNavigation = snapshot.footerNavigation.filter(
      (item) => item.targetType !== 'PAGE' || publishedSlugs.has(item.target),
    );

    const mediaRows = await this.prisma.$queryRaw<
      Array<{
        media_asset_id: string;
        usage_role: string;
      }>
    >`
      SELECT media_asset_id, usage_role
      FROM site_configuration_revision_media
      WHERE site_configuration_revision_id = ${current.revision_id}::uuid
        AND usage_role = 'BRAND_LOGO'
      ORDER BY id
    `;
    if (mediaRows.length > 1) {
      throw new InternalServerErrorException({
        code: 'CMS_SITE_CONFIGURATION_BRAND_LOGO_CARDINALITY_INVALID',
      });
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

    const headerCta =
      snapshot.headerCta?.targetType === 'PAGE' && !publishedSlugs.has(snapshot.headerCta.target)
        ? null
        : snapshot.headerCta;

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

  async saveDraft(
    expectedRevisionId: string,
    contentInput: Record<string, unknown>,
    mediaInput: SiteConfigurationMediaAssociationDto[] | undefined,
    actor: string,
    ctx: AuditRequestContext,
  ) {
    const editableKeys = ['header', 'footer', 'headerCta', 'seo', 'contact', 'social'];
    if (
      !contentInput ||
      typeof contentInput !== 'object' ||
      Array.isArray(contentInput) ||
      Object.keys(contentInput).some((key) => !editableKeys.includes(key))
    ) {
      throw new BadRequestException({ code: 'CMS_SITE_CONFIGURATION_EDITABLE_CONTENT_INVALID' });
    }
    if (
      mediaInput !== undefined &&
      (!Array.isArray(mediaInput) ||
        mediaInput.length > 1 ||
        mediaInput.some(
          (item) =>
            !item ||
            item.usageRole !== 'BRAND_LOGO' ||
            typeof item.altText !== 'string' ||
            !item.altText.trim(),
        ))
    ) {
      throw new BadRequestException({ code: 'CMS_SITE_CONFIGURATION_MEDIA_ASSOCIATION_INVALID' });
    }

    return this.prisma.$transaction(async (tx) => {
      const owners = await tx.$queryRaw<
        Array<{
          id: string;
          current_draft_revision_id: string | null;
          published_revision_id: string | null;
        }>
      >`
        SELECT id, current_draft_revision_id, published_revision_id
        FROM site_configurations WHERE code = 'PRIMARY' FOR UPDATE
      `;
      const owner = owners[0];
      if (!owner) throw new NotFoundException({ code: 'CMS_SITE_CONFIGURATION_NOT_PROVISIONED' });
      const sourceRevisionId = owner.current_draft_revision_id ?? owner.published_revision_id;
      if (!sourceRevisionId || sourceRevisionId !== expectedRevisionId) {
        throw new ConflictException({ code: 'CMS_SITE_CONFIGURATION_DRAFT_REVISION_STALE' });
      }

      const sourceRevisions = await tx.$queryRaw<Array<{ publication_state: string }>>`
        SELECT publication_state FROM site_configuration_revisions
        WHERE id = ${sourceRevisionId}::uuid AND site_configuration_id = ${owner.id}::uuid
        FOR UPDATE
      `;
      const sourceRevision = sourceRevisions[0];
      if (!sourceRevision || !['DRAFT', 'PUBLISHED'].includes(sourceRevision.publication_state)) {
        throw new ConflictException({ code: 'CMS_SITE_CONFIGURATION_SOURCE_REVISION_INVALID' });
      }

      const menus = await tx.$queryRaw<Array<{ id: string; code: string }>>`
        SELECT id, code FROM navigation_menus
        WHERE code IN ('HEADER_PRIMARY', 'FOOTER_PRIMARY')
        ORDER BY code FOR SHARE
      `;
      const menuByCode = new Map(menus.map((menu) => [menu.code, menu.id]));
      const headerMenuId = menuByCode.get('HEADER_PRIMARY');
      const footerMenuId = menuByCode.get('FOOTER_PRIMARY');
      if (!headerMenuId || !footerMenuId) {
        throw new ConflictException({
          code: 'CMS_SITE_CONFIGURATION_SOURCE_MENUS_NOT_PROVISIONED',
        });
      }
      // Use the same advisory locks as CMS source mutations so the snapshot cannot mix
      // navigation/FAQ states captured across concurrent edits.
      for (const menuId of [headerMenuId, footerMenuId]) {
        await tx.$queryRaw<Array<{ locked: number }>>`
          SELECT 1::int AS locked FROM (
            SELECT pg_advisory_xact_lock(hashtextextended(${'cms.navigation:' + menuId}, 0))
          ) AS lock_acquired
        `;
      }
      await tx.$queryRaw<Array<{ locked: number }>>`
        SELECT 1::int AS locked FROM (
          SELECT pg_advisory_xact_lock(hashtextextended('cms.faq.order', 0))
        ) AS lock_acquired
      `;
      const menuRows = await tx.$queryRaw<
        Array<{
          code: string;
          label: string | null;
          target_type: string | null;
          target_value: string | null;
          sort_order: number | null;
        }>
      >`
        SELECT menu.code, item.label, item.target_type, item.target_value, item.sort_order
        FROM navigation_menus menu
        LEFT JOIN navigation_items item ON item.menu_id = menu.id AND item.is_active = TRUE
        WHERE menu.id IN (${headerMenuId}::uuid, ${footerMenuId}::uuid)
        ORDER BY menu.code, item.sort_order, item.id
      `;
      const navigation = (code: string) =>
        menuRows
          .filter((item) => item.code === code && item.label !== null)
          .map((item) => ({
            label: item.label!,
            targetType: item.target_type!,
            target: item.target_value!,
          }));
      const faqRows = await tx.$queryRaw<
        Array<{
          question: string;
          answer: string;
          category: string | null;
        }>
      >`
        SELECT question, answer, category
        FROM faq_items WHERE is_published = TRUE
        ORDER BY sort_order, id
      `;
      const snapshotValue = {
        schemaVersion: 1,
        ...contentInput,
        headerNavigation: navigation('HEADER_PRIMARY'),
        footerNavigation: navigation('FOOTER_PRIMARY'),
        faqs: faqRows,
      };
      let snapshot: SiteConfigurationSnapshotV1;
      try {
        snapshot = this.registry.validate(snapshotValue);
      } catch {
        throw new BadRequestException({ code: 'CMS_SITE_CONFIGURATION_DRAFT_INVALID' });
      }

      const numbers = await tx.$queryRaw<Array<{ next_revision_number: number }>>`
        SELECT COALESCE(MAX(revision_number), 0) + 1 AS next_revision_number
        FROM site_configuration_revisions WHERE site_configuration_id = ${owner.id}::uuid
      `;
      const revisionId = randomUUID();
      const revisionNumber = Number(numbers[0]?.next_revision_number ?? 1);
      if (!Number.isSafeInteger(revisionNumber) || revisionNumber < 1) {
        throw new ConflictException({ code: 'CMS_SITE_CONFIGURATION_REVISION_NUMBER_INVALID' });
      }

      if (owner.current_draft_revision_id) {
        await tx.$executeRaw`
          UPDATE site_configuration_revisions SET publication_state = 'SUPERSEDED'
          WHERE id = ${sourceRevisionId}::uuid AND publication_state = 'DRAFT'
        `;
      }
      await tx.$executeRaw`
        INSERT INTO site_configuration_revisions (
          id, site_configuration_id, revision_number, content_snapshot,
          publication_state, edited_by_user_id
        ) VALUES (
          ${revisionId}::uuid, ${owner.id}::uuid, ${revisionNumber},
          ${JSON.stringify(snapshot)}::jsonb, 'DRAFT', ${actor}::uuid
        )
      `;

      if (mediaInput !== undefined) {
        for (const association of mediaInput) {
          await tx.$executeRaw`
            INSERT INTO site_configuration_revision_media (
              site_configuration_revision_id, media_asset_id, usage_role, sort_order, alt_text, caption
            ) VALUES (
              ${revisionId}::uuid, ${association.mediaAssetId}::uuid, 'BRAND_LOGO', 0,
              ${association.altText.trim()}, NULL
            )
          `;
        }
      } else {
        await tx.$executeRaw`
          INSERT INTO site_configuration_revision_media (
            site_configuration_revision_id, media_asset_id, usage_role, sort_order, alt_text, caption
          )
          SELECT ${revisionId}::uuid, media_asset_id, usage_role, sort_order, alt_text, caption
          FROM site_configuration_revision_media
          WHERE site_configuration_revision_id = ${sourceRevisionId}::uuid
        `;
      }

      await tx.$executeRaw`
        UPDATE site_configurations
        SET current_draft_revision_id = ${revisionId}::uuid, updated_at = clock_timestamp()
        WHERE id = ${owner.id}::uuid
      `;
      await this.audit.record(tx, {
        actorType: 'HUMAN',
        actorUserId: actor,
        action: 'CMS_SITE_CONFIGURATION_DRAFT_SAVED',
        entityType: 'SITE_CONFIGURATION',
        entityId: owner.id,
        outcome: 'SUCCESS',
        requestId: ctx.requestId,
        sourceIp: ctx.sourceIp,
        userAgent: ctx.userAgent,
        metadata: {
          revisionId,
          sourceRevisionId,
          revisionNumber,
          headerNavigationCount: snapshot.headerNavigation.length,
          footerNavigationCount: snapshot.footerNavigation.length,
          faqCount: snapshot.faqs.length,
          mediaAssociationCount: mediaInput?.length ?? null,
        },
      });
      return { revisionId, revisionNumber, publicationState: 'DRAFT' };
    });
  }

  async preview(revisionId: string, actor: string, ctx: AuditRequestContext) {
    const rows = await this.prisma.$queryRaw<
      Array<{
        owner_id: string;
        content_snapshot: unknown;
      }>
    >`
      SELECT owner.id AS owner_id, revision.content_snapshot
      FROM site_configurations owner
      INNER JOIN site_configuration_revisions revision
        ON revision.site_configuration_id = owner.id
        AND revision.id = ${revisionId}::uuid
        AND revision.publication_state = 'DRAFT'
      WHERE owner.code = 'PRIMARY' AND owner.current_draft_revision_id = revision.id
      LIMIT 1
    `;
    const current = rows[0];
    if (!current) throw new NotFoundException({ code: 'CMS_SITE_CONFIGURATION_DRAFT_NOT_FOUND' });

    let snapshot: SiteConfigurationSnapshotV1;
    try {
      snapshot = this.registry.validate(current.content_snapshot);
    } catch {
      throw new BadRequestException({ code: 'CMS_SITE_CONFIGURATION_DRAFT_INVALID' });
    }

    const pageSlugs = [
      ...new Set(
        [
          ...snapshot.headerNavigation,
          ...snapshot.footerNavigation,
          ...(snapshot.headerCta ? [snapshot.headerCta] : []),
        ]
          .filter((item) => item.targetType === 'PAGE')
          .map((item) => item.target),
      ),
    ];
    const publishedSlugs = new Set<string>();
    if (pageSlugs.length) {
      const pages = await this.prisma.$queryRaw<Array<{ slug: string }>>`
        SELECT page.slug FROM pages page
        INNER JOIN page_revisions revision
          ON revision.id = page.published_revision_id AND revision.page_id = page.id
          AND revision.publication_state = 'PUBLISHED'
        WHERE page.status = 'PUBLISHED' AND page.slug = ANY(${pageSlugs}::text[])
      `;
      for (const page of pages) publishedSlugs.add(page.slug);
    }

    const warnings: Array<{ code: string; target?: string }> = [
      ...pageSlugs
        .filter((slug) => !publishedSlugs.has(slug))
        .map((slug) => ({
          code: 'CMS_SITE_CONFIGURATION_PAGE_TARGET_UNAVAILABLE',
          target: slug,
        })),
    ];
    const mediaRows = await this.prisma.$queryRaw<
      Array<{
        media_asset_id: string;
        usage_role: string;
        alt_text: string | null;
        purpose: string;
        scan_status: string;
        visibility: string;
        public_delivery_blocked_at: Date | null;
        storage_object_version: string | null;
        storage_delete_reserved_at: Date | null;
        storage_delete_started_at: Date | null;
        storage_deleted_at: Date | null;
        thumbnail_ready: boolean;
        display_ready: boolean;
      }>
    >`
      SELECT asset.id AS media_asset_id, association.usage_role, association.alt_text,
             asset.purpose, asset.scan_status, asset.visibility, asset.public_delivery_blocked_at,
             asset.storage_object_version, asset.storage_delete_reserved_at,
             asset.storage_delete_started_at, asset.storage_deleted_at,
             EXISTS (SELECT 1 FROM media_asset_variants variant
               WHERE variant.media_asset_id = asset.id AND variant.profile = 'PUBLIC_THUMBNAIL'
                 AND variant.source_object_version = asset.storage_object_version
                 AND variant.source_checksum = asset.checksum) AS thumbnail_ready,
             EXISTS (SELECT 1 FROM media_asset_variants variant
               WHERE variant.media_asset_id = asset.id AND variant.profile = 'PUBLIC_DISPLAY'
                 AND variant.source_object_version = asset.storage_object_version
                 AND variant.source_checksum = asset.checksum) AS display_ready
      FROM site_configuration_revision_media association
      INNER JOIN media_assets asset ON asset.id = association.media_asset_id
      WHERE association.site_configuration_revision_id = ${revisionId}::uuid
      ORDER BY association.id
    `;
    if (
      mediaRows.length > 1 ||
      mediaRows.some(
        (item) =>
          item.usage_role !== 'BRAND_LOGO' ||
          !item.alt_text?.trim() ||
          item.purpose !== 'CMS_CONTENT' ||
          item.scan_status !== 'CLEAN' ||
          item.visibility !== 'PUBLIC' ||
          item.public_delivery_blocked_at ||
          !item.storage_object_version ||
          item.storage_delete_reserved_at ||
          item.storage_delete_started_at ||
          item.storage_deleted_at ||
          !item.thumbnail_ready ||
          !item.display_ready,
      )
    ) {
      warnings.push({ code: 'CMS_SITE_CONFIGURATION_BRAND_LOGO_NOT_READY' });
    }

    await this.audit.record(this.prisma, {
      actorType: 'HUMAN',
      actorUserId: actor,
      action: 'CMS_SITE_CONFIGURATION_PREVIEWED',
      entityType: 'SITE_CONFIGURATION',
      entityId: current.owner_id,
      outcome: 'SUCCESS',
      requestId: ctx.requestId,
      sourceIp: ctx.sourceIp,
      userAgent: ctx.userAgent,
      metadata: { revisionId, warningCount: warnings.length },
    });
    return { revisionId, snapshot, warnings };
  }

  async publish(expectedRevisionId: string, actor: string, ctx: AuditRequestContext) {
    return this.prisma.$transaction(async (tx) => {
      const owners = await tx.$queryRaw<
        Array<{
          id: string;
          current_draft_revision_id: string | null;
          published_revision_id: string | null;
        }>
      >`
        SELECT id, current_draft_revision_id, published_revision_id
        FROM site_configurations WHERE code = 'PRIMARY' FOR UPDATE
      `;
      const owner = owners[0];
      if (!owner) throw new NotFoundException({ code: 'CMS_SITE_CONFIGURATION_NOT_PROVISIONED' });
      if (owner.current_draft_revision_id !== expectedRevisionId) {
        throw new ConflictException({ code: 'CMS_SITE_CONFIGURATION_DRAFT_REVISION_STALE' });
      }
      const revisions = await tx.$queryRaw<Array<{ content_snapshot: unknown }>>`
        SELECT content_snapshot FROM site_configuration_revisions
        WHERE id = ${expectedRevisionId}::uuid AND site_configuration_id = ${owner.id}::uuid
          AND publication_state = 'DRAFT'
        FOR UPDATE
      `;
      if (!revisions[0])
        throw new ConflictException({ code: 'CMS_SITE_CONFIGURATION_DRAFT_REVISION_INVALID' });

      let snapshot: SiteConfigurationSnapshotV1;
      try {
        snapshot = this.registry.validate(revisions[0].content_snapshot);
      } catch {
        throw new BadRequestException({ code: 'CMS_SITE_CONFIGURATION_DRAFT_INVALID' });
      }

      const policySlugs = [
        snapshot.footer.policyLinks.privacy.pageSlug,
        snapshot.footer.policyLinks.terms.pageSlug,
        snapshot.footer.policyLinks.refund.pageSlug,
      ];
      const policyPages = await tx.$queryRaw<Array<{ slug: string }>>`
        SELECT page.slug FROM pages page
        INNER JOIN page_revisions revision
          ON revision.id = page.published_revision_id AND revision.page_id = page.id
          AND revision.publication_state = 'PUBLISHED'
        WHERE page.status = 'PUBLISHED' AND page.template_key = 'POLICY'
          AND page.slug = ANY(${policySlugs}::text[])
      `;
      if (new Set(policyPages.map((page) => page.slug)).size !== new Set(policySlugs).size) {
        throw new ConflictException({ code: 'CMS_SITE_CONFIGURATION_POLICY_PAGE_NOT_PUBLISHED' });
      }

      const mediaRows = await tx.$queryRaw<
        Array<{
          usage_role: string;
          alt_text: string | null;
          purpose: string;
          scan_status: string;
          visibility: string;
          public_delivery_blocked_at: Date | null;
          storage_object_version: string | null;
          storage_delete_reserved_at: Date | null;
          storage_delete_started_at: Date | null;
          storage_deleted_at: Date | null;
          thumbnail_ready: boolean;
          display_ready: boolean;
        }>
      >`
        SELECT association.usage_role, association.alt_text, asset.purpose, asset.scan_status, asset.visibility,
               asset.public_delivery_blocked_at, asset.storage_object_version,
               asset.storage_delete_reserved_at, asset.storage_delete_started_at, asset.storage_deleted_at,
               EXISTS (SELECT 1 FROM media_asset_variants variant
                 WHERE variant.media_asset_id = asset.id AND variant.profile = 'PUBLIC_THUMBNAIL'
                   AND variant.source_object_version = asset.storage_object_version
                   AND variant.source_checksum = asset.checksum) AS thumbnail_ready,
               EXISTS (SELECT 1 FROM media_asset_variants variant
                 WHERE variant.media_asset_id = asset.id AND variant.profile = 'PUBLIC_DISPLAY'
                   AND variant.source_object_version = asset.storage_object_version
                   AND variant.source_checksum = asset.checksum) AS display_ready
        FROM site_configuration_revision_media association
        INNER JOIN media_assets asset ON asset.id = association.media_asset_id
        WHERE association.site_configuration_revision_id = ${expectedRevisionId}::uuid
        ORDER BY asset.id FOR UPDATE OF asset
      `;
      if (
        mediaRows.length > 1 ||
        mediaRows.some(
          (item) =>
            item.usage_role !== 'BRAND_LOGO' ||
            !item.alt_text?.trim() ||
            item.purpose !== 'CMS_CONTENT' ||
            item.scan_status !== 'CLEAN' ||
            item.visibility !== 'PUBLIC' ||
            item.public_delivery_blocked_at ||
            !item.storage_object_version ||
            item.storage_delete_reserved_at ||
            item.storage_delete_started_at ||
            item.storage_deleted_at ||
            !item.thumbnail_ready ||
            !item.display_ready,
        )
      ) {
        throw new ConflictException({ code: 'CMS_SITE_CONFIGURATION_BRAND_LOGO_NOT_READY' });
      }

      if (owner.published_revision_id) {
        await tx.$executeRaw`
          UPDATE site_configuration_revisions SET publication_state = 'SUPERSEDED'
          WHERE id = ${owner.published_revision_id}::uuid AND publication_state = 'PUBLISHED'
        `;
      }
      await tx.$executeRaw`
        UPDATE site_configuration_revisions SET publication_state = 'PUBLISHED', published_at = clock_timestamp()
        WHERE id = ${expectedRevisionId}::uuid
      `;
      await tx.$executeRaw`
        UPDATE site_configurations
        SET status = 'PUBLISHED', published_revision_id = ${expectedRevisionId}::uuid,
            current_draft_revision_id = NULL, updated_at = clock_timestamp()
        WHERE id = ${owner.id}::uuid
      `;
      await this.audit.record(tx, {
        actorType: 'HUMAN',
        actorUserId: actor,
        action: 'CMS_SITE_CONFIGURATION_PUBLISHED',
        entityType: 'SITE_CONFIGURATION',
        entityId: owner.id,
        outcome: 'SUCCESS',
        requestId: ctx.requestId,
        sourceIp: ctx.sourceIp,
        userAgent: ctx.userAgent,
        metadata: { revisionId: expectedRevisionId },
      });
      return { revisionId: expectedRevisionId, status: 'PUBLISHED' };
    });
  }

  async unpublish(reason: string, actor: string, ctx: AuditRequestContext) {
    const normalizedReason = reason.trim();
    if (normalizedReason.length < 10 || normalizedReason.length > 240) {
      throw new BadRequestException({ code: 'CMS_SITE_CONFIGURATION_UNPUBLISH_REASON_INVALID' });
    }
    return this.prisma.$transaction(async (tx) => {
      const owners = await tx.$queryRaw<
        Array<{
          id: string;
          status: string;
          published_revision_id: string | null;
        }>
      >`
        SELECT id, status, published_revision_id
        FROM site_configurations WHERE code = 'PRIMARY' FOR UPDATE
      `;
      const owner = owners[0];
      if (!owner) throw new NotFoundException({ code: 'CMS_SITE_CONFIGURATION_NOT_PROVISIONED' });
      if (owner.status !== 'PUBLISHED' || !owner.published_revision_id) {
        throw new ConflictException({ code: 'CMS_SITE_CONFIGURATION_NOT_PUBLISHED' });
      }
      await tx.$executeRaw`
        UPDATE site_configurations SET status = 'UNPUBLISHED', updated_at = clock_timestamp()
        WHERE id = ${owner.id}::uuid
      `;
      await this.audit.record(tx, {
        actorType: 'HUMAN',
        actorUserId: actor,
        action: 'CMS_SITE_CONFIGURATION_UNPUBLISHED',
        entityType: 'SITE_CONFIGURATION',
        entityId: owner.id,
        outcome: 'SUCCESS',
        requestId: ctx.requestId,
        sourceIp: ctx.sourceIp,
        userAgent: ctx.userAgent,
        reason: normalizedReason,
        metadata: { revisionId: owner.published_revision_id },
      });
      return { revisionId: owner.published_revision_id, status: 'UNPUBLISHED' };
    });
  }
}
