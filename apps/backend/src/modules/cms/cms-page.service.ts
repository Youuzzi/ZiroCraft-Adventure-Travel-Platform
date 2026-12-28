import {
  BadRequestException,
  ConflictException,
  Injectable,
  InternalServerErrorException,
  NotFoundException,
  Optional,
} from '@nestjs/common';
import { createHash, randomUUID } from 'node:crypto';
import { PrismaService } from '@zirocraft/database';
import type { AuditRequestContext } from '../../common/request-context.js';
import { AuditService } from '../identity-access/audit/audit.service.js';
import { CmsTemplateRegistry } from './cms-template.registry.js';
import { MediaDeliveryService } from '../media/media-delivery.service.js';
import type { CmsPageMediaAssociationDto } from './dto/cms-page.dto.js';

type PageRow = {
  id: string;
  slug: string;
  template_key: string;
  status: string;
  current_draft_revision_id: string | null;
  published_revision_id: string | null;
};

@Injectable()
export class CmsPageService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly templates: CmsTemplateRegistry,
    private readonly audit: AuditService,
    @Optional() private readonly mediaDelivery?: MediaDeliveryService,
  ) {}

  async getPublicPage(slug: string) {
    this.validateSlug(slug);
    const rows = await this.prisma.$queryRaw<
      Array<{ slug: string; template_key: string; revision_id: string; content_snapshot: unknown }>
    >`
      SELECT page.slug, page.template_key, revision.id AS revision_id, revision.content_snapshot
      FROM pages page INNER JOIN page_revisions revision
        ON revision.id = page.published_revision_id AND revision.page_id = page.id
      WHERE page.slug = ${slug} AND page.status = 'PUBLISHED' AND revision.publication_state = 'PUBLISHED' LIMIT 1
    `;
    const page = rows[0];
    if (!page) {
      const redirects = await this.prisma.$queryRaw<Array<{ target_path: string }>>`
        SELECT target_path FROM slug_redirects
        WHERE entity_type='PAGE' AND lower(old_slug)=lower(${slug}) LIMIT 1
      `;
      if (redirects[0]) {
        if (!/^\/public\/pages\/[a-z0-9]+(?:-[a-z0-9]+)*$/.test(redirects[0].target_path)) {
          throw new InternalServerErrorException({ code: 'CMS_PAGE_REDIRECT_INVALID' });
        }
        return { redirectTo: redirects[0].target_path };
      }
      throw new NotFoundException({ code: 'CMS_PAGE_NOT_FOUND' });
    }
    let snapshot: ReturnType<CmsTemplateRegistry['validate']>;
    try {
      snapshot = this.templates.validate(page.template_key, page.content_snapshot);
    } catch {
      throw new InternalServerErrorException({ code: 'CMS_PAGE_PUBLISHED_SNAPSHOT_INVALID' });
    }
    const associations = await this.prisma.$queryRaw<
      Array<{
        media_asset_id: string;
        usage_role: string;
        sort_order: number;
        alt_text: string | null;
        caption: string | null;
      }>
    >`
      SELECT association.media_asset_id, association.usage_role, association.sort_order,
             association.alt_text, association.caption
      FROM page_revision_media association
      WHERE association.page_revision_id = ${page.revision_id}::uuid
      ORDER BY association.usage_role, association.sort_order, association.media_asset_id
    `;
    const mediaResults = await Promise.all(
      associations.map(async (item) => {
        if (!this.mediaDelivery)
          throw new InternalServerErrorException({ code: 'CMS_PAGE_MEDIA_DELIVERY_UNAVAILABLE' });
        const resolved = await this.resolvePublicPageMedia({
          pageRevisionId: page.revision_id,
          mediaAssetId: item.media_asset_id,
          usageRole: item.usage_role,
        });
        return resolved ? { ...resolved, sortOrder: item.sort_order } : null;
      }),
    );
    const media = mediaResults.filter((item): item is NonNullable<typeof item> => item !== null);
    return {
      slug: page.slug,
      templateKey: page.template_key,
      templateVersion: snapshot.templateVersion,
      schemaVersion: snapshot.schemaVersion,
      revisionId: page.revision_id,
      content: snapshot.content,
      media,
      seo: snapshot.seo ?? null,
    };
  }

  private async resolvePublicPageMedia(input: {
    pageRevisionId: string;
    mediaAssetId: string;
    usageRole: string;
  }) {
    try {
      return await this.mediaDelivery!.resolveCmsPageMedia(input);
    } catch (error) {
      // A revoked or unsafe image must disappear without taking down the published page.
      // Database and delivery infrastructure failures still propagate.
      if (error instanceof NotFoundException) return null;
      throw error;
    }
  }

  async listAdmin() {
    return this.prisma.$queryRaw<Array<Record<string, unknown>>>`
      SELECT id, slug, template_key AS "templateKey", status,
        current_draft_revision_id AS "currentDraftRevisionId",
        published_revision_id AS "publishedRevisionId", updated_at AS "updatedAt"
      FROM pages ORDER BY slug
    `;
  }

  async getAdmin(pageId: string) {
    const rows = await this.prisma.$queryRaw<
      Array<{
        id: string;
        slug: string;
        template_key: string;
        status: string;
        current_draft_revision_id: string | null;
        published_revision_id: string | null;
        current_draft_snapshot: unknown | null;
        published_snapshot: unknown | null;
      }>
    >`
      SELECT page.id,page.slug,page.template_key,page.status,
        page.current_draft_revision_id,page.published_revision_id,
        draft.content_snapshot AS current_draft_snapshot,
        published.content_snapshot AS published_snapshot
      FROM pages page
      LEFT JOIN page_revisions draft
        ON draft.id=page.current_draft_revision_id AND draft.page_id=page.id
      LEFT JOIN page_revisions published
        ON published.id=page.published_revision_id AND published.page_id=page.id
      WHERE page.id=${pageId}::uuid
    `;
    const page = rows[0];
    if (!page) throw new NotFoundException({ code: 'CMS_PAGE_NOT_FOUND' });
    const revisionIds = [page.current_draft_revision_id, page.published_revision_id].filter(
      (id): id is string => !!id,
    );
    const associations = revisionIds.length
      ? await this.prisma.$queryRawUnsafe<
          Array<{
            page_revision_id: string;
            media_asset_id: string;
            usage_role: string;
            sort_order: number;
            alt_text: string | null;
            caption: string | null;
          }>
        >(
          `SELECT page_revision_id, media_asset_id, usage_role, sort_order, alt_text, caption
       FROM page_revision_media WHERE page_revision_id = ANY($1::uuid[])
       ORDER BY page_revision_id, usage_role, sort_order, media_asset_id`,
          revisionIds,
        )
      : [];
    const byRevision = new Map<string, typeof associations>();
    for (const item of associations)
      byRevision.set(item.page_revision_id, [
        ...(byRevision.get(item.page_revision_id) ?? []),
        item,
      ]);
    const toRevision = (revisionId: string | null, snapshot: unknown | null) =>
      snapshot
        ? {
            ...this.templates.validate(page.template_key, snapshot),
            mediaAssociations: (byRevision.get(revisionId!) ?? []).map((item) => ({
              mediaAssetId: item.media_asset_id,
              usageRole: item.usage_role,
              sortOrder: item.sort_order,
              altText: item.alt_text,
              caption: item.caption,
            })),
          }
        : null;
    return {
      pageId: page.id,
      slug: page.slug,
      templateKey: page.template_key,
      status: page.status,
      currentDraftRevisionId: page.current_draft_revision_id,
      publishedRevisionId: page.published_revision_id,
      draft: toRevision(page.current_draft_revision_id, page.current_draft_snapshot),
      published: toRevision(page.published_revision_id, page.published_snapshot),
    };
  }

  async create(
    input: { slug: string; templateKey: string; contentSnapshot: unknown },
    actor: string,
    key: string,
    ctx: AuditRequestContext,
  ) {
    this.validateSlug(input.slug);
    const snapshot = this.templates.validate(input.templateKey, input.contentSnapshot);
    if (!key || key.length > 200)
      throw new BadRequestException({ code: 'CMS_PAGE_IDEMPOTENCY_KEY_REQUIRED' });
    const scope = `cms.page.create:${actor}`;
    const hash = createHash('sha256')
      .update(JSON.stringify({ ...input, contentSnapshot: snapshot }))
      .digest('hex');
    const pageId = randomUUID(),
      revisionId = randomUUID();
    return this.prisma.$transaction(async (tx) => {
      await tx.$queryRaw<
        Array<{ locked: number }>
      >`SELECT 1::int AS locked FROM (SELECT pg_advisory_xact_lock(hashtextextended(${scope + ':' + key}, 0))) AS lock_acquired`;
      const inserted = await tx.$queryRaw<Array<{ id: string }>>`
        INSERT INTO idempotency_records (scope,idempotency_key,request_hash,response_reference,expires_at)
        VALUES (${scope},${key},${hash},${pageId}::uuid,clock_timestamp()+INTERVAL '24 hours')
        ON CONFLICT (scope,idempotency_key) DO NOTHING RETURNING id
      `;
      if (!inserted[0]) {
        const existing = await tx.$queryRaw<
          Array<{ request_hash: string; response_snapshot: unknown | null; expired: boolean }>
        >`
          SELECT request_hash,response_snapshot,expires_at<=clock_timestamp() AS expired
          FROM idempotency_records WHERE scope=${scope} AND idempotency_key=${key}
        `;
        if (!existing[0] || existing[0].expired)
          throw new ConflictException({ code: 'IDEMPOTENCY_KEY_EXPIRED' });
        if (existing[0].request_hash !== hash)
          throw new ConflictException({ code: 'IDEMPOTENCY_CONFLICT' });
        if (existing[0].response_snapshot === null)
          throw new ConflictException({ code: 'IDEMPOTENCY_RESULT_UNAVAILABLE' });
        const snapshot = existing[0].response_snapshot as {
          pageId: string;
          revisionId: string;
          slug: string;
          status: string;
          replayed: boolean;
        };
        return { ...snapshot, replayed: true };
      }
      const redirectCollision = await tx.$queryRaw<Array<{ id: string }>>`
        SELECT id FROM slug_redirects WHERE entity_type='PAGE' AND lower(old_slug)=lower(${input.slug}) LIMIT 1
      `;
      if (redirectCollision[0])
        throw new ConflictException({ code: 'CMS_PAGE_SLUG_REDIRECT_COLLISION' });
      const created = await tx.$queryRaw<Array<{ id: string }>>`
        INSERT INTO pages (id,slug,template_key,status) VALUES (${pageId}::uuid,${input.slug},${input.templateKey},'DRAFT')
        ON CONFLICT DO NOTHING RETURNING id
      `;
      if (!created[0]) throw new ConflictException({ code: 'CMS_PAGE_SLUG_ALREADY_EXISTS' });
      await tx.$executeRaw`
        INSERT INTO page_revisions (id,page_id,revision_number,content_snapshot,publication_state,edited_by_user_id)
        VALUES (${revisionId}::uuid,${pageId}::uuid,1,${JSON.stringify(snapshot)}::jsonb,'DRAFT',${actor}::uuid)
      `;
      await tx.$executeRaw`UPDATE pages SET current_draft_revision_id=${revisionId}::uuid,updated_at=clock_timestamp() WHERE id=${pageId}::uuid`;
      await this.audit.record(tx, {
        actorType: 'HUMAN',
        actorUserId: actor,
        action: 'CMS_PAGE_CREATED',
        entityType: 'PAGE',
        entityId: pageId,
        outcome: 'SUCCESS',
        requestId: ctx.requestId,
        sourceIp: ctx.sourceIp,
        userAgent: ctx.userAgent,
        metadata: { slug: input.slug, templateKey: input.templateKey, revisionId },
      });
      const result = { pageId, revisionId, slug: input.slug, status: 'DRAFT', replayed: false };
      const responseSnapshot = JSON.parse(JSON.stringify(result)) as typeof result;
      const stored =
        await tx.$executeRaw`UPDATE idempotency_records SET response_snapshot=${JSON.stringify(responseSnapshot)}::jsonb WHERE scope=${scope} AND idempotency_key=${key} AND response_snapshot IS NULL`;
      if (stored !== 1) throw new ConflictException({ code: 'IDEMPOTENCY_RESULT_UNAVAILABLE' });
      return responseSnapshot;
    });
  }

  async updateDraft(
    pageId: string,
    expectedRevisionId: string,
    contentSnapshot: unknown,
    mediaInput: CmsPageMediaAssociationDto[] | undefined,
    actor: string,
    ctx: AuditRequestContext,
  ) {
    return this.prisma.$transaction(async (tx) => {
      const pages = await tx.$queryRaw<
        PageRow[]
      >`SELECT * FROM pages WHERE id=${pageId}::uuid FOR UPDATE`;
      const page = pages[0];
      if (!page || !this.templates.supports(page.template_key))
        throw new NotFoundException({ code: 'CMS_PAGE_NOT_FOUND' });
      const snapshot = this.templates.validate(page.template_key, contentSnapshot);
      const sourceRevisionId = page.current_draft_revision_id ?? page.published_revision_id;
      let associations: CmsPageMediaAssociationDto[];
      if (mediaInput !== undefined) {
        associations = this.normalizeMediaAssociations(mediaInput);
      } else if (sourceRevisionId) {
        const previousAssociations = await tx.$queryRaw<
          Array<{
            media_asset_id: string;
            usage_role: CmsPageMediaAssociationDto['usageRole'];
            sort_order: number;
            alt_text: string | null;
            caption: string | null;
          }>
        >`
          SELECT media_asset_id, usage_role, sort_order, alt_text, caption
          FROM page_revision_media WHERE page_revision_id = ${sourceRevisionId}::uuid
        `;
        associations = this.normalizeMediaAssociations(
          previousAssociations.map((item) => ({
            mediaAssetId: item.media_asset_id,
            usageRole: item.usage_role,
            sortOrder: item.sort_order,
            altText: item.alt_text,
            caption: item.caption,
          })),
        );
      } else {
        associations = [];
      }
      this.assertMediaSlotsMatch(snapshot.mediaSlots, associations);
      if (associations.length) await this.lockDraftMedia(tx, associations);
      let nextNumber = 1;
      if (page.current_draft_revision_id) {
        if (page.current_draft_revision_id !== expectedRevisionId) {
          throw new ConflictException({ code: 'CMS_PAGE_DRAFT_REVISION_STALE' });
        }
        const previous = await tx.$queryRaw<Array<{ revision_number: number }>>`
          SELECT revision_number FROM page_revisions
          WHERE id=${expectedRevisionId}::uuid AND page_id=${pageId}::uuid AND publication_state='DRAFT' FOR UPDATE
        `;
        if (!previous[0]) throw new ConflictException({ code: 'CMS_PAGE_DRAFT_REVISION_INVALID' });
        nextNumber = previous[0].revision_number + 1;
        await tx.$executeRaw`UPDATE page_revisions SET publication_state='DISCARDED' WHERE id=${expectedRevisionId}::uuid`;
      } else {
        if (!page.published_revision_id || page.published_revision_id !== expectedRevisionId) {
          throw new ConflictException({ code: 'CMS_PAGE_PUBLISHED_REVISION_STALE' });
        }
        const latest = await tx.$queryRaw<Array<{ next_number: number }>>`
          SELECT COALESCE(MAX(revision_number),0)+1 AS next_number FROM page_revisions WHERE page_id=${pageId}::uuid
        `;
        nextNumber = latest[0]?.next_number ?? 1;
      }
      const revisionId = randomUUID();
      await tx.$executeRaw`
        INSERT INTO page_revisions(id,page_id,revision_number,content_snapshot,publication_state,edited_by_user_id)
        VALUES(${revisionId}::uuid,${pageId}::uuid,${nextNumber},${JSON.stringify(snapshot)}::jsonb,'DRAFT',${actor}::uuid)
      `;
      await tx.$executeRaw`UPDATE pages SET current_draft_revision_id=${revisionId}::uuid,updated_at=clock_timestamp() WHERE id=${pageId}::uuid`;
      for (const association of associations) {
        await tx.$executeRaw`
          INSERT INTO page_revision_media(page_revision_id,media_asset_id,usage_role,sort_order,alt_text,caption)
          VALUES(${revisionId}::uuid,${association.mediaAssetId}::uuid,${association.usageRole},
            ${association.sortOrder},${association.altText},${association.caption})
        `;
      }
      await this.audit.record(tx, {
        actorType: 'HUMAN',
        actorUserId: actor,
        action: 'CMS_PAGE_DRAFT_SAVED',
        entityType: 'PAGE',
        entityId: pageId,
        outcome: 'SUCCESS',
        requestId: ctx.requestId,
        sourceIp: ctx.sourceIp,
        userAgent: ctx.userAgent,
        metadata: { revisionId, revisionNumber: nextNumber, mediaCount: associations.length },
      });
      return { pageId, revisionId, revisionNumber: nextNumber };
    });
  }

  async renameSlug(
    pageId: string,
    newSlug: string,
    expectedRevisionId: string,
    actor: string,
    ctx: AuditRequestContext,
  ) {
    this.validateSlug(newSlug);
    return this.prisma.$transaction(async (tx) => {
      const pages = await tx.$queryRaw<
        PageRow[]
      >`SELECT * FROM pages WHERE id=${pageId}::uuid FOR UPDATE`;
      const page = pages[0];
      if (!page || !this.templates.supports(page.template_key))
        throw new NotFoundException({ code: 'CMS_PAGE_NOT_FOUND' });
      const currentRevisionId = page.current_draft_revision_id ?? page.published_revision_id;
      if (!currentRevisionId || currentRevisionId !== expectedRevisionId) {
        throw new ConflictException({ code: 'CMS_PAGE_REVISION_STALE' });
      }
      if (page.slug === newSlug) return { pageId, slug: page.slug, unchanged: true };
      const collisions = await tx.$queryRaw<Array<{ id: string }>>`
        SELECT id FROM pages WHERE lower(slug)=lower(${newSlug}) AND id<>${pageId}::uuid LIMIT 1
      `;
      if (collisions[0]) throw new ConflictException({ code: 'CMS_PAGE_SLUG_ALREADY_EXISTS' });
      const redirectCollisions = await tx.$queryRaw<Array<{ id: string }>>`
        SELECT id FROM slug_redirects WHERE entity_type='PAGE' AND lower(old_slug)=lower(${newSlug}) LIMIT 1
      `;
      if (redirectCollisions[0])
        throw new ConflictException({ code: 'CMS_PAGE_SLUG_REDIRECT_COLLISION' });
      const oldSlug = page.slug;
      const targetPath = `/public/pages/${newSlug}`;
      await tx.$executeRaw`
        UPDATE slug_redirects SET target_path=${targetPath}
        WHERE entity_type='PAGE' AND target_path=${`/public/pages/${oldSlug}`}
      `;
      await tx.$executeRaw`
        INSERT INTO slug_redirects(entity_type,old_slug,target_path)
        VALUES('PAGE',${oldSlug},${targetPath})
      `;
      await tx.$executeRaw`UPDATE pages SET slug=${newSlug},updated_at=clock_timestamp() WHERE id=${pageId}::uuid`;
      await tx.$executeRaw`
        INSERT INTO outbox_messages(deduplication_key,event_type,event_version,aggregate_type,aggregate_id,payload,status)
        VALUES(${'cms.content.slug_renamed.v1:' + pageId + ':' + oldSlug},'cms.content.slug_renamed.v1',1,'PAGE',${pageId}::uuid,
          ${JSON.stringify({ pageId, oldSlug, newSlug, revisionId: currentRevisionId })}::jsonb,'PENDING')
        ON CONFLICT(deduplication_key) DO NOTHING
      `;
      await this.audit.record(tx, {
        actorType: 'HUMAN',
        actorUserId: actor,
        action: 'CMS_PAGE_SLUG_RENAMED',
        entityType: 'PAGE',
        entityId: pageId,
        outcome: 'SUCCESS',
        requestId: ctx.requestId,
        sourceIp: ctx.sourceIp,
        userAgent: ctx.userAgent,
        metadata: { oldSlug, newSlug, revisionId: currentRevisionId },
      });
      return { pageId, oldSlug, slug: newSlug, redirectTo: targetPath };
    });
  }

  async preview(pageId: string, revisionId: string, actor: string, ctx: AuditRequestContext) {
    const rows = await this.prisma.$queryRaw<
      Array<{ template_key: string; slug: string; content_snapshot: unknown }>
    >`
      SELECT page.template_key,page.slug,revision.content_snapshot FROM pages page
      INNER JOIN page_revisions revision ON revision.page_id=page.id
      WHERE page.id=${pageId}::uuid AND revision.id=${revisionId}::uuid AND revision.publication_state='DRAFT'
    `;
    if (!rows[0]) throw new NotFoundException({ code: 'CMS_PAGE_REVISION_NOT_FOUND' });
    const snapshot = this.templates.validate(rows[0].template_key, rows[0].content_snapshot);
    await this.audit.record(this.prisma, {
      actorType: 'HUMAN',
      actorUserId: actor,
      action: 'CMS_PAGE_PREVIEWED',
      entityType: 'PAGE',
      entityId: pageId,
      outcome: 'SUCCESS',
      requestId: ctx.requestId,
      sourceIp: ctx.sourceIp,
      userAgent: ctx.userAgent,
      metadata: { revisionId },
    });
    return {
      slug: rows[0].slug,
      templateKey: rows[0].template_key,
      revisionId,
      templateVersion: snapshot.templateVersion,
      schemaVersion: snapshot.schemaVersion,
      content: snapshot.content,
      seo: snapshot.seo ?? null,
    };
  }

  async publish(
    pageId: string,
    expectedRevisionId: string,
    actor: string,
    ctx: AuditRequestContext,
  ) {
    return this.prisma.$transaction(async (tx) => {
      const pages = await tx.$queryRaw<
        PageRow[]
      >`SELECT * FROM pages WHERE id=${pageId}::uuid FOR UPDATE`;
      const page = pages[0];
      if (!page || !this.templates.supports(page.template_key))
        throw new NotFoundException({ code: 'CMS_PAGE_NOT_FOUND' });
      if (page.current_draft_revision_id !== expectedRevisionId)
        throw new ConflictException({ code: 'CMS_PAGE_DRAFT_REVISION_STALE' });
      const revisions = await tx.$queryRaw<Array<{ content_snapshot: unknown }>>`
        SELECT content_snapshot FROM page_revisions WHERE id=${expectedRevisionId}::uuid AND page_id=${pageId}::uuid AND publication_state='DRAFT' FOR UPDATE
      `;
      if (!revisions[0]) throw new ConflictException({ code: 'CMS_PAGE_DRAFT_REVISION_INVALID' });
      const snapshot = this.templates.validate(page.template_key, revisions[0].content_snapshot);
      await this.lockPublishMedia(tx, expectedRevisionId, snapshot.mediaSlots);
      if (page.published_revision_id)
        await tx.$executeRaw`
        UPDATE page_revisions SET publication_state='SUPERSEDED' WHERE id=${page.published_revision_id}::uuid AND publication_state='PUBLISHED'
      `;
      await tx.$executeRaw`UPDATE page_revisions SET publication_state='PUBLISHED',published_at=clock_timestamp() WHERE id=${expectedRevisionId}::uuid`;
      await tx.$executeRaw`
        UPDATE pages SET status='PUBLISHED',published_revision_id=${expectedRevisionId}::uuid,current_draft_revision_id=NULL,updated_at=clock_timestamp()
        WHERE id=${pageId}::uuid
      `;
      await this.enqueue(tx, 'cms.content.published.v1', pageId, expectedRevisionId, page.slug);
      await this.audit.record(tx, {
        actorType: 'HUMAN',
        actorUserId: actor,
        action: 'CMS_PAGE_PUBLISHED',
        entityType: 'PAGE',
        entityId: pageId,
        outcome: 'SUCCESS',
        requestId: ctx.requestId,
        sourceIp: ctx.sourceIp,
        userAgent: ctx.userAgent,
        metadata: { revisionId: expectedRevisionId, templateKey: page.template_key },
      });
      return { pageId, revisionId: expectedRevisionId, slug: page.slug, status: 'PUBLISHED' };
    });
  }

  async unpublish(
    pageId: string,
    expectedPublishedRevisionId: string,
    actor: string,
    ctx: AuditRequestContext,
  ) {
    return this.prisma.$transaction(async (tx) => {
      const pages = await tx.$queryRaw<
        PageRow[]
      >`SELECT * FROM pages WHERE id=${pageId}::uuid FOR UPDATE`;
      const page = pages[0];
      if (!page) throw new NotFoundException({ code: 'CMS_PAGE_NOT_FOUND' });
      if (page.status !== 'PUBLISHED' || page.published_revision_id !== expectedPublishedRevisionId)
        throw new ConflictException({ code: 'CMS_PAGE_PUBLISHED_REVISION_STALE' });
      await tx.$executeRaw`UPDATE pages SET status='UNPUBLISHED',updated_at=clock_timestamp() WHERE id=${pageId}::uuid`;
      await this.enqueue(
        tx,
        'cms.content.unpublished.v1',
        pageId,
        expectedPublishedRevisionId,
        page.slug,
      );
      await this.audit.record(tx, {
        actorType: 'HUMAN',
        actorUserId: actor,
        action: 'CMS_PAGE_UNPUBLISHED',
        entityType: 'PAGE',
        entityId: pageId,
        outcome: 'SUCCESS',
        requestId: ctx.requestId,
        sourceIp: ctx.sourceIp,
        userAgent: ctx.userAgent,
        metadata: { revisionId: expectedPublishedRevisionId },
      });
      return { pageId, revisionId: expectedPublishedRevisionId, status: 'UNPUBLISHED' };
    });
  }

  private normalizeMediaAssociations(
    input: CmsPageMediaAssociationDto[],
  ): CmsPageMediaAssociationDto[] {
    const normalized = (input ?? []).map((item) => {
      const altText = item.altText?.trim() || null;
      const caption = item.caption?.trim() || null;
      for (const value of [altText, caption]) {
        if (value && /<\/?[a-z][^>]*>/i.test(value))
          throw new BadRequestException({ code: 'CMS_PAGE_MEDIA_TEXT_INVALID' });
      }
      return { ...item, altText, caption };
    });
    if (new Set(normalized.map((item) => item.mediaAssetId)).size !== normalized.length) {
      throw new BadRequestException({ code: 'CMS_PAGE_MEDIA_DUPLICATE' });
    }
    if (normalized.some((item) => !Number.isSafeInteger(item.sortOrder) || item.sortOrder < 0)) {
      throw new BadRequestException({ code: 'CMS_PAGE_MEDIA_SORT_ORDER_INVALID' });
    }
    for (const role of ['HERO', 'SECTION_IMAGE', 'OG_IMAGE']) {
      if (normalized.filter((item) => item.usageRole === role).length > 1) {
        throw new BadRequestException({ code: 'CMS_PAGE_MEDIA_ROLE_CARDINALITY_INVALID' });
      }
    }
    return normalized.sort((a, b) => a.mediaAssetId.localeCompare(b.mediaAssetId));
  }

  private assertMediaSlotsMatch(
    slots: Record<string, string>,
    associations: CmsPageMediaAssociationDto[],
  ): void {
    const roles = Object.values(slots);
    if (
      associations.some((item) => !roles.includes(item.usageRole)) ||
      roles.some((role) => !associations.some((item) => item.usageRole === role))
    ) {
      throw new BadRequestException({ code: 'CMS_PAGE_MEDIA_SLOT_ASSOCIATION_MISMATCH' });
    }
  }

  private async lockDraftMedia(
    tx: Parameters<Parameters<PrismaService['$transaction']>[0]>[0],
    associations: CmsPageMediaAssociationDto[],
  ) {
    const ids = associations.map((item) => item.mediaAssetId).sort();
    const rows = await tx.$queryRawUnsafe<
      Array<{
        id: string;
        purpose: string;
        scan_status: string;
        visibility: string;
        storage_object_version: string | null;
        storage_delete_reserved_at: Date | null;
        storage_delete_started_at: Date | null;
        storage_deleted_at: Date | null;
      }>
    >(
      `SELECT id,purpose,scan_status,visibility,storage_object_version,storage_delete_reserved_at,
              storage_delete_started_at,storage_deleted_at
       FROM media_assets WHERE id = ANY($1::uuid[]) ORDER BY id FOR UPDATE`,
      ids,
    );
    if (rows.length !== ids.length)
      throw new NotFoundException({ code: 'CMS_PAGE_MEDIA_NOT_FOUND' });
    for (const asset of rows) {
      if (
        asset.purpose !== 'CMS_CONTENT' ||
        asset.scan_status !== 'CLEAN' ||
        !asset.storage_object_version ||
        !['PRIVATE', 'PUBLIC'].includes(asset.visibility) ||
        asset.storage_delete_reserved_at ||
        asset.storage_delete_started_at ||
        asset.storage_deleted_at
      ) {
        throw new ConflictException({ code: 'CMS_PAGE_MEDIA_NOT_ELIGIBLE' });
      }
    }
  }

  private async lockPublishMedia(
    tx: Parameters<Parameters<PrismaService['$transaction']>[0]>[0],
    revisionId: string,
    slots: Record<string, string>,
  ) {
    const rows = await tx.$queryRaw<
      Array<{
        id: string;
        usage_role: string;
        purpose: string;
        scan_status: string;
        visibility: string;
        storage_object_version: string | null;
        public_delivery_blocked_at: Date | null;
        storage_delete_reserved_at: Date | null;
        storage_delete_started_at: Date | null;
        storage_deleted_at: Date | null;
        thumbnail_ready: boolean;
        display_ready: boolean;
      }>
    >`
      SELECT asset.id, association.usage_role, asset.purpose, asset.scan_status, asset.visibility,
             asset.storage_object_version, asset.public_delivery_blocked_at,
             asset.storage_delete_reserved_at, asset.storage_delete_started_at, asset.storage_deleted_at,
             EXISTS (SELECT 1 FROM media_asset_variants v WHERE v.media_asset_id=asset.id
               AND v.profile='PUBLIC_THUMBNAIL' AND v.source_object_version=asset.storage_object_version
               AND v.source_checksum=asset.checksum) AS thumbnail_ready,
             EXISTS (SELECT 1 FROM media_asset_variants v WHERE v.media_asset_id=asset.id
               AND v.profile='PUBLIC_DISPLAY' AND v.source_object_version=asset.storage_object_version
               AND v.source_checksum=asset.checksum) AS display_ready
      FROM page_revision_media association
      INNER JOIN media_assets asset ON asset.id=association.media_asset_id
      WHERE association.page_revision_id=${revisionId}::uuid
      ORDER BY asset.id FOR UPDATE OF asset
    `;
    const roles = new Set(rows.map((row) => row.usage_role));
    if (
      rows.some((row) => !Object.values(slots).includes(row.usage_role)) ||
      Object.values(slots).some((role) => !roles.has(role))
    ) {
      throw new ConflictException({ code: 'CMS_PAGE_MEDIA_SLOT_ASSOCIATION_MISMATCH' });
    }
    for (const asset of rows) {
      if (
        asset.purpose !== 'CMS_CONTENT' ||
        asset.scan_status !== 'CLEAN' ||
        asset.visibility !== 'PUBLIC' ||
        asset.public_delivery_blocked_at ||
        asset.storage_delete_reserved_at ||
        asset.storage_delete_started_at ||
        asset.storage_deleted_at ||
        !asset.storage_object_version ||
        !asset.thumbnail_ready ||
        !asset.display_ready
      ) {
        throw new ConflictException({ code: 'CMS_PAGE_PUBLISH_MEDIA_NOT_READY' });
      }
    }
  }

  private async enqueue(
    tx: Parameters<Parameters<PrismaService['$transaction']>[0]>[0],
    eventType: string,
    pageId: string,
    revisionId: string,
    slug: string,
  ) {
    await tx.$executeRaw`
      INSERT INTO outbox_messages(deduplication_key,event_type,event_version,aggregate_type,aggregate_id,payload,status)
      VALUES(${eventType + ':' + pageId + ':' + revisionId},${eventType},1,'PAGE',${pageId}::uuid,${JSON.stringify({ pageId, revisionId, slug })}::jsonb,'PENDING')
      ON CONFLICT(deduplication_key) DO NOTHING
    `;
  }
  private validateSlug(slug: string) {
    if (!slug || slug.length > 180 || !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug))
      throw new BadRequestException({ code: 'CMS_PAGE_SLUG_INVALID' });
  }
}
