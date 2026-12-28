import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { createHash, randomUUID } from 'node:crypto';
import { PrismaService } from '@zirocraft/database';
import type { AuditRequestContext } from '../../common/request-context.js';
import { AuditService } from '../identity-access/audit/audit.service.js';
import type {
  CreateFaqDto,
  CreateGalleryDto,
  GalleryItemInputDto,
  NavigationItemInputDto,
  UpdateFaqDto,
} from './dto/cms-source.dto.js';

@Injectable()
export class CmsSourceService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
  ) {}

  async listNavigation() {
    const menus = await this.prisma.$queryRaw<Array<{ id: string; code: string; name: string }>>`
      SELECT id,code,name FROM navigation_menus ORDER BY code,id`;
    const items = await this.prisma.$queryRaw<Array<Record<string, unknown> & { menu_id: string }>>`
      SELECT id,menu_id,label,target_type,target_value,sort_order,is_active,created_at,updated_at
      FROM navigation_items ORDER BY menu_id,sort_order,id`;
    return menus.map((menu) => ({
      ...menu,
      items: items
        .filter((item) => item.menu_id === menu.id)
        .map((item) => this.navigationProjection(item)),
    }));
  }

  async replaceNavigation(
    menuId: string,
    inputs: NavigationItemInputDto[],
    actor: string,
    key: string,
    ctx: AuditRequestContext,
  ) {
    this.assertKey(key);
    if (inputs.some((item) => Object.hasOwn(item, 'parentId')))
      throw new BadRequestException({ code: 'CMS_NAVIGATION_ITEM_INVALID' });
    if (
      inputs.length > 200 ||
      new Set(inputs.map((x) => x.id).filter(Boolean)).size !== inputs.filter((x) => x.id).length ||
      new Set(inputs.map((x) => x.sortOrder)).size !== inputs.length
    )
      throw new BadRequestException({ code: 'CMS_NAVIGATION_ORDER_INVALID' });
    const normalized = inputs.map((x) => ({
      ...x,
      label: x.label.trim(),
      targetValue: x.targetValue.trim(),
    }));
    if (normalized.some((x) => !x.label || /<\/?[a-z][^>]*>/i.test(x.label)))
      throw new BadRequestException({ code: 'CMS_NAVIGATION_ITEM_INVALID' });
    for (const item of normalized) this.validateNavigationTarget(item.targetType, item.targetValue);
    // Keep the pre-flat canonical hash for parentless requests so existing idempotency keys remain replayable.
    const requestHash = this.hash(normalized.map((item) => ({ ...item, parentId: null })));
    return this.prisma.$transaction(async (tx) => {
      await tx.$queryRaw<
        Array<{ locked: number }>
      >`SELECT 1::int AS locked FROM (SELECT pg_advisory_xact_lock(hashtextextended(${'cms.navigation:' + menuId},0))) AS lock_acquired`;
      const menu = await tx.$queryRaw<
        Array<{ id: string }>
      >`SELECT id FROM navigation_menus WHERE id=${menuId}::uuid FOR UPDATE`;
      if (!menu[0]) throw new NotFoundException({ code: 'CMS_NAVIGATION_MENU_NOT_FOUND' });
      if (
        await this.consumeIdempotency(
          tx,
          `cms.navigation.replace:${actor}:${menuId}`,
          key,
          requestHash,
          menuId,
        )
      ) {
        const snapshot = await this.loadResponseSnapshot<Array<Record<string, unknown>>>(
          tx,
          `cms.navigation.replace:${actor}:${menuId}`,
          key,
        );
        return snapshot.map((item) =>
          Object.fromEntries(Object.entries(item).filter(([field]) => field !== 'parentId')),
        );
      }
      const idsToKeep = normalized.flatMap((x) => (x.id ? [x.id] : []));
      if (idsToKeep.length) {
        const foreign = await tx.$queryRaw<
          Array<{ id: string }>
        >`SELECT id FROM navigation_items WHERE id=ANY(${idsToKeep}::uuid[]) AND menu_id<>${menuId}::uuid`;
        if (foreign.length)
          throw new BadRequestException({ code: 'CMS_NAVIGATION_ITEM_SCOPE_INVALID' });
      }
      const ids = normalized.map((x) => x.id ?? randomUUID());
      if (ids.length)
        await tx.$executeRaw`DELETE FROM navigation_items WHERE menu_id=${menuId}::uuid AND NOT (id=ANY(${ids}::uuid[]))`;
      else await tx.$executeRaw`DELETE FROM navigation_items WHERE menu_id=${menuId}::uuid`;
      for (let i = 0; i < normalized.length; i++) {
        const item = normalized[i]!;
        const id = ids[i]!;
        if (item.targetType === 'PAGE') {
          const page = await tx.$queryRaw<Array<{ id: string }>>`SELECT page.id FROM pages page
            INNER JOIN page_revisions revision ON revision.id=page.published_revision_id AND revision.page_id=page.id
            WHERE page.slug=${item.targetValue} AND page.status='PUBLISHED' AND revision.publication_state='PUBLISHED' LIMIT 1`;
          if (!page[0])
            throw new BadRequestException({ code: 'CMS_NAVIGATION_PAGE_TARGET_INVALID' });
        }
        await tx.$executeRaw`INSERT INTO navigation_items(id,menu_id,label,target_type,target_value,sort_order,is_active)
          VALUES(${id}::uuid,${menuId}::uuid,${item.label},${item.targetType},${item.targetValue},${item.sortOrder},${item.isActive})
          ON CONFLICT (id) DO UPDATE SET label=EXCLUDED.label,target_type=EXCLUDED.target_type,target_value=EXCLUDED.target_value,
            sort_order=EXCLUDED.sort_order,is_active=EXCLUDED.is_active,updated_at=clock_timestamp()
          WHERE navigation_items.menu_id=EXCLUDED.menu_id`;
      }
      const result = await tx.$queryRawUnsafe<Array<Record<string, unknown>>>(
        `SELECT id,menu_id,label,target_type,target_value,sort_order,is_active,created_at,updated_at FROM navigation_items WHERE menu_id=$1::uuid ORDER BY sort_order,id`,
        menuId,
      );
      await this.audit.record(tx, {
        actorType: 'HUMAN',
        actorUserId: actor,
        action: 'CMS_NAVIGATION_REPLACED',
        entityType: 'NAVIGATION_MENU',
        entityId: menuId,
        outcome: 'SUCCESS',
        requestId: ctx.requestId,
        sourceIp: ctx.sourceIp,
        userAgent: ctx.userAgent,
        metadata: { itemCount: normalized.length },
      });
      return this.saveResponseSnapshot(
        tx,
        `cms.navigation.replace:${actor}:${menuId}`,
        key,
        result.map((row) => this.navigationProjection(row)),
      );
    });
  }

  async listFaqs(query: { category?: string; isPublished?: string }) {
    if (query.isPublished !== undefined && !['true', 'false'].includes(query.isPublished))
      throw new BadRequestException({ code: 'CMS_FAQ_FILTER_INVALID' });
    const rows = await this.prisma.$queryRawUnsafe<Array<Record<string, unknown>>>(
      `SELECT id,question,answer,category,sort_order,is_published,created_at,updated_at FROM faq_items
       WHERE ($1::text IS NULL OR category=$1) AND ($2::boolean IS NULL OR is_published=$2)
       ORDER BY sort_order,id`,
      query.category?.trim() || null,
      query.isPublished === undefined ? null : query.isPublished === 'true',
    );
    return rows.map((row) => this.faqProjection(row));
  }

  async createFaq(input: CreateFaqDto, actor: string, key: string, ctx: AuditRequestContext) {
    this.assertKey(key);
    const id = randomUUID();
    const data = {
      question: input.question.trim(),
      answer: input.answer.trim(),
      category: input.category?.trim() || null,
      sortOrder: input.sortOrder,
      isPublished: input.isPublished,
    };
    if (!data.question || !data.answer)
      throw new BadRequestException({ code: 'CMS_FAQ_CONTENT_INVALID' });
    return this.prisma.$transaction(async (tx) => {
      await tx.$queryRaw<
        Array<{ locked: number }>
      >`SELECT 1::int AS locked FROM (SELECT pg_advisory_xact_lock(hashtextextended('cms.faq.order',0))) AS lock_acquired`;
      const replay = await this.consumeIdempotency(
        tx,
        `cms.faq.create:${actor}`,
        key,
        this.hash(data),
        id,
      );
      if (replay) {
        return this.loadResponseSnapshot<Record<string, unknown>>(
          tx,
          `cms.faq.create:${actor}`,
          key,
        );
      }
      const orderConflict = await tx.$queryRaw<
        Array<{ id: string }>
      >`SELECT id FROM faq_items WHERE sort_order=${data.sortOrder} LIMIT 1`;
      if (orderConflict[0]) throw new ConflictException({ code: 'CMS_FAQ_SORT_ORDER_CONFLICT' });
      const rows = await tx.$queryRaw<
        Array<Record<string, unknown>>
      >`INSERT INTO faq_items(id,question,answer,category,sort_order,is_published)
        VALUES(${id}::uuid,${data.question},${data.answer},${data.category},${data.sortOrder},${data.isPublished}) RETURNING id,question,answer,category,sort_order,is_published,created_at,updated_at`;
      await this.audit.record(tx, {
        actorType: 'HUMAN',
        actorUserId: actor,
        action: 'CMS_FAQ_CREATED',
        entityType: 'FAQ_ITEM',
        entityId: id,
        outcome: 'SUCCESS',
        requestId: ctx.requestId,
        sourceIp: ctx.sourceIp,
        userAgent: ctx.userAgent,
        metadata: { category: data.category, isPublished: data.isPublished },
      });
      return this.saveResponseSnapshot(
        tx,
        `cms.faq.create:${actor}`,
        key,
        this.faqProjection(rows[0]!),
      );
    });
  }

  async updateFaq(
    id: string,
    input: UpdateFaqDto,
    actor: string,
    key: string,
    ctx: AuditRequestContext,
  ) {
    this.assertKey(key);
    const fields: Array<[keyof UpdateFaqDto, string]> = [
      ['question', 'question'],
      ['answer', 'answer'],
      ['category', 'category'],
      ['sortOrder', 'sort_order'],
      ['isPublished', 'is_published'],
    ];
    const updates = fields.filter(([key]) => Object.hasOwn(input, key));
    if (!updates.length) throw new BadRequestException({ code: 'CMS_FAQ_UPDATE_EMPTY' });
    return this.prisma.$transaction(async (tx) => {
      await tx.$queryRaw<
        Array<{ locked: number }>
      >`SELECT 1::int AS locked FROM (SELECT pg_advisory_xact_lock(hashtextextended('cms.faq.order',0))) AS lock_acquired`;
      const replay = await this.consumeIdempotency(
        tx,
        `cms.faq.update:${actor}:${id}`,
        key,
        this.hash(input),
        id,
      );
      if (replay)
        return this.loadResponseSnapshot<Record<string, unknown>>(
          tx,
          `cms.faq.update:${actor}:${id}`,
          key,
        );
      const before = await tx.$queryRaw<
        Array<Record<string, unknown>>
      >`SELECT id,question,answer,category,sort_order,is_published FROM faq_items WHERE id=${id}::uuid FOR UPDATE`;
      if (!before[0]) throw new NotFoundException({ code: 'CMS_FAQ_NOT_FOUND' });
      const value = (key: keyof UpdateFaqDto) =>
        key === 'category'
          ? (input[key] as string | null | undefined)?.trim() || null
          : key === 'question' || key === 'answer'
            ? (input[key] as string | undefined)?.trim()
            : input[key];
      if (updates.some(([key]) => (key === 'question' || key === 'answer') && !value(key))) {
        throw new BadRequestException({ code: 'CMS_FAQ_CONTENT_INVALID' });
      }
      if (updates.some(([key]) => key === 'sortOrder')) {
        const orderConflict = await tx.$queryRaw<
          Array<{ id: string }>
        >`SELECT id FROM faq_items WHERE sort_order=${input.sortOrder!} AND id<>${id}::uuid LIMIT 1`;
        if (orderConflict[0]) throw new ConflictException({ code: 'CMS_FAQ_SORT_ORDER_CONFLICT' });
      }
      const vals: unknown[] = [id];
      const sets = updates.map(([key, column]) => {
        vals.push(value(key));
        return `${column}=$${vals.length}`;
      });
      const rows = await tx.$queryRawUnsafe<Array<Record<string, unknown>>>(
        `UPDATE faq_items SET ${sets.join(',')},updated_at=clock_timestamp() WHERE id=$1::uuid RETURNING id,question,answer,category,sort_order,is_published,created_at,updated_at`,
        ...vals,
      );
      await this.audit.record(tx, {
        actorType: 'HUMAN',
        actorUserId: actor,
        action: 'CMS_FAQ_UPDATED',
        entityType: 'FAQ_ITEM',
        entityId: id,
        outcome: 'SUCCESS',
        requestId: ctx.requestId,
        sourceIp: ctx.sourceIp,
        userAgent: ctx.userAgent,
        metadata: { changedFields: updates.map(([key]) => key) },
      });
      return this.saveResponseSnapshot(
        tx,
        `cms.faq.update:${actor}:${id}`,
        key,
        this.faqProjection(rows[0]!),
      );
    });
  }

  async reorderFaq(ids: string[], actor: string, key: string, ctx: AuditRequestContext) {
    this.assertKey(key);
    if (ids.length > 500 || new Set(ids).size !== ids.length)
      throw new BadRequestException({ code: 'CMS_FAQ_REORDER_INVALID' });
    return this.prisma.$transaction(async (tx) => {
      await tx.$queryRaw<
        Array<{ locked: number }>
      >`SELECT 1::int AS locked FROM (SELECT pg_advisory_xact_lock(hashtextextended('cms.faq.order',0))) AS lock_acquired`;
      if (
        await this.consumeIdempotency(
          tx,
          `cms.faq.reorder:${actor}`,
          key,
          this.hash(ids),
          ids[0] ?? randomUUID(),
        )
      )
        return { faqIds: ids };
      const existing = await tx.$queryRaw<
        Array<{ id: string }>
      >`SELECT id FROM faq_items ORDER BY id FOR UPDATE`;
      if (existing.length !== ids.length || existing.some((row) => !ids.includes(row.id)))
        throw new ConflictException({ code: 'CMS_FAQ_REORDER_SET_STALE' });
      for (let i = 0; i < ids.length; i++)
        await tx.$executeRaw`UPDATE faq_items SET sort_order=${i},updated_at=clock_timestamp() WHERE id=${ids[i]!}::uuid`;
      await this.audit.record(tx, {
        actorType: 'HUMAN',
        actorUserId: actor,
        action: 'CMS_FAQ_REORDERED',
        entityType: 'FAQ_ITEM',
        entityId: ids[0] ?? randomUUID(),
        outcome: 'SUCCESS',
        requestId: ctx.requestId,
        sourceIp: ctx.sourceIp,
        userAgent: ctx.userAgent,
        metadata: { itemCount: ids.length },
      });
      return { faqIds: ids };
    });
  }

  async listGalleries(page = 1, pageSize = 20, status?: string) {
    if (status && !['DRAFT', 'PUBLISHED', 'UNPUBLISHED'].includes(status))
      throw new BadRequestException({ code: 'CMS_GALLERY_STATUS_FILTER_INVALID' });
    const where = status ? `WHERE album.status=$1` : '';
    const values = status ? [status] : [];
    const count = await this.prisma.$queryRawUnsafe<Array<{ total: bigint }>>(
      `SELECT COUNT(*)::bigint total FROM gallery_albums album ${where}`,
      ...values,
    );
    const total = Number(count[0]?.total ?? 0n);
    const rows = await this.prisma.$queryRawUnsafe<Array<Record<string, unknown>>>(
      `SELECT album.id,album.slug,album.title,album.description,album.status,album.created_at,album.updated_at,
        COALESCE(jsonb_agg(jsonb_build_object('mediaAssetId',item.media_asset_id,'sortOrder',item.sort_order,'caption',item.caption)
          ORDER BY item.sort_order,item.media_asset_id) FILTER (WHERE item.id IS NOT NULL),'[]'::jsonb) items
       FROM gallery_albums album LEFT JOIN gallery_items item ON item.album_id=album.id ${where}
       GROUP BY album.id ORDER BY album.created_at DESC,album.id LIMIT $${values.length + 1} OFFSET $${values.length + 2}`,
      ...values,
      pageSize,
      (page - 1) * pageSize,
    );
    return { page, pageSize, total, items: rows.map((row) => this.galleryProjection(row)) };
  }

  async createGallery(
    input: CreateGalleryDto,
    actor: string,
    key: string,
    ctx: AuditRequestContext,
  ) {
    this.assertKey(key);
    const id = randomUUID();
    const data = {
      slug: input.slug,
      title: input.title.trim(),
      description: input.description?.trim() || null,
    };
    if (!data.title) throw new BadRequestException({ code: 'CMS_GALLERY_TITLE_INVALID' });
    return this.prisma.$transaction(async (tx) => {
      const replay = await this.consumeIdempotency(
        tx,
        `cms.gallery.create:${actor}`,
        key,
        this.hash(data),
        id,
      );
      if (replay) {
        return this.loadResponseSnapshot<Record<string, unknown>>(
          tx,
          `cms.gallery.create:${actor}`,
          key,
        );
      }
      const rows = await tx.$queryRaw<
        Array<Record<string, unknown>>
      >`INSERT INTO gallery_albums(id,slug,title,description,status)
        VALUES(${id}::uuid,${data.slug},${data.title},${data.description},'DRAFT') ON CONFLICT DO NOTHING
        RETURNING id,slug,title,description,status,created_at,updated_at`;
      if (!rows[0]) throw new ConflictException({ code: 'CMS_GALLERY_SLUG_ALREADY_EXISTS' });
      await this.audit.record(tx, {
        actorType: 'HUMAN',
        actorUserId: actor,
        action: 'CMS_GALLERY_CREATED',
        entityType: 'GALLERY_ALBUM',
        entityId: id,
        outcome: 'SUCCESS',
        requestId: ctx.requestId,
        sourceIp: ctx.sourceIp,
        userAgent: ctx.userAgent,
        metadata: { slug: data.slug },
      });
      return this.saveResponseSnapshot(
        tx,
        `cms.gallery.create:${actor}`,
        key,
        this.galleryProjection(rows[0]!),
      );
    });
  }

  async replaceGalleryItems(
    albumId: string,
    items: GalleryItemInputDto[],
    actor: string,
    key: string,
    ctx: AuditRequestContext,
  ) {
    this.assertKey(key);
    if (
      items.length > 500 ||
      new Set(items.map((x) => x.mediaAssetId)).size !== items.length ||
      new Set(items.map((x) => x.sortOrder)).size !== items.length
    )
      throw new BadRequestException({ code: 'CMS_GALLERY_ITEMS_INVALID' });
    const normalized = items.map((x) => ({ ...x, caption: x.caption?.trim() || null }));
    const hash = this.hash(normalized);
    return this.prisma.$transaction(async (tx) => {
      const albums = await tx.$queryRaw<
        Array<{ id: string }>
      >`SELECT id FROM gallery_albums WHERE id=${albumId}::uuid FOR UPDATE`;
      if (!albums[0]) throw new NotFoundException({ code: 'CMS_GALLERY_NOT_FOUND' });
      if (
        await this.consumeIdempotency(
          tx,
          `cms.gallery.items:${actor}:${albumId}`,
          key,
          hash,
          albumId,
        )
      )
        return normalized.map((item) => ({
          mediaAssetId: item.mediaAssetId,
          sortOrder: item.sortOrder,
          caption: item.caption,
        }));
      const mediaIds = normalized.map((x) => x.mediaAssetId).sort();
      if (mediaIds.length) {
        const assets = await tx.$queryRawUnsafe<
          Array<{
            id: string;
            purpose: string;
            scan_status: string;
            storage_delete_reserved_at: Date | null;
            storage_delete_started_at: Date | null;
            storage_deleted_at: Date | null;
          }>
        >(
          `SELECT id,purpose,scan_status,storage_delete_reserved_at,storage_delete_started_at,storage_deleted_at FROM media_assets WHERE id=ANY($1::uuid[]) ORDER BY id FOR UPDATE`,
          mediaIds,
        );
        if (assets.length !== mediaIds.length)
          throw new NotFoundException({ code: 'CMS_GALLERY_MEDIA_NOT_FOUND' });
        if (
          assets.some(
            (a) =>
              a.purpose !== 'CMS_CONTENT' ||
              a.scan_status !== 'CLEAN' ||
              a.storage_delete_reserved_at ||
              a.storage_delete_started_at ||
              a.storage_deleted_at,
          )
        )
          throw new ConflictException({ code: 'CMS_GALLERY_MEDIA_NOT_ELIGIBLE' });
      }
      await tx.$executeRaw`DELETE FROM gallery_items WHERE album_id=${albumId}::uuid`;
      for (const item of normalized)
        await tx.$executeRaw`INSERT INTO gallery_items(album_id,media_asset_id,caption,sort_order)
        VALUES(${albumId}::uuid,${item.mediaAssetId}::uuid,${item.caption},${item.sortOrder})`;
      await this.audit.record(tx, {
        actorType: 'HUMAN',
        actorUserId: actor,
        action: 'CMS_GALLERY_ITEMS_REPLACED',
        entityType: 'GALLERY_ALBUM',
        entityId: albumId,
        outcome: 'SUCCESS',
        requestId: ctx.requestId,
        sourceIp: ctx.sourceIp,
        userAgent: ctx.userAgent,
        metadata: { itemCount: items.length },
      });
      return normalized.map((item) => ({
        mediaAssetId: item.mediaAssetId,
        sortOrder: item.sortOrder,
        caption: item.caption,
      }));
    });
  }

  private validateNavigationTarget(type: string, value: string) {
    if (type === 'PAGE') {
      if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(value))
        throw new BadRequestException({ code: 'CMS_NAVIGATION_TARGET_INVALID' });
      return;
    }
    if (type === 'SYSTEM_ROUTE') {
      if (value !== 'TRIP_CATALOG')
        throw new BadRequestException({ code: 'CMS_NAVIGATION_TARGET_INVALID' });
      return;
    }
    if (type !== 'URL') throw new BadRequestException({ code: 'CMS_NAVIGATION_TARGET_INVALID' });
    try {
      const url = new URL(value);
      if (!['http:', 'https:'].includes(url.protocol) || url.username || url.password)
        throw new Error();
    } catch {
      throw new BadRequestException({ code: 'CMS_NAVIGATION_TARGET_INVALID' });
    }
  }
  private navigationProjection(x: Record<string, unknown>) {
    return {
      id: x.id,
      menuId: x.menu_id,
      label: x.label,
      targetType: x.target_type,
      targetValue: x.target_value,
      sortOrder: x.sort_order,
      isActive: x.is_active,
      createdAt: x.created_at,
      updatedAt: x.updated_at,
    };
  }
  private faqProjection(x: Record<string, unknown>) {
    return {
      id: x.id,
      question: x.question,
      answer: x.answer,
      category: x.category,
      sortOrder: x.sort_order,
      isPublished: x.is_published,
      createdAt: x.created_at,
      updatedAt: x.updated_at,
    };
  }
  private galleryProjection(x: Record<string, unknown>) {
    return {
      id: x.id,
      slug: x.slug,
      title: x.title,
      description: x.description,
      status: x.status,
      createdAt: x.created_at,
      updatedAt: x.updated_at,
      ...('items' in x ? { items: x.items } : {}),
    };
  }
  private assertKey(rawKey: string) {
    const key = rawKey?.trim() ?? '';
    if (key !== rawKey || key.length < 8 || key.length > 200 || /[\u0000-\u001f\u007f]/.test(key))
      throw new BadRequestException({ code: 'IDEMPOTENCY_KEY_REQUIRED' });
  }
  private jsonSnapshot<T>(value: T): T {
    return JSON.parse(JSON.stringify(value)) as T;
  }
  private async loadResponseSnapshot<T>(
    tx: Pick<PrismaService, '$queryRaw'>,
    scope: string,
    key: string,
  ): Promise<T> {
    const rows = await tx.$queryRaw<
      Array<{ response_snapshot: unknown | null }>
    >`SELECT response_snapshot FROM idempotency_records WHERE scope=${scope} AND idempotency_key=${key}`;
    if (!rows[0] || rows[0].response_snapshot === null)
      throw new ConflictException({ code: 'IDEMPOTENCY_RESULT_UNAVAILABLE' });
    return rows[0].response_snapshot as T;
  }
  private async saveResponseSnapshot<T>(
    tx: Pick<PrismaService, '$queryRaw' | '$executeRaw'>,
    scope: string,
    key: string,
    value: T,
  ): Promise<T> {
    const snapshot = this.jsonSnapshot(value);
    const changed =
      await tx.$executeRaw`UPDATE idempotency_records SET response_snapshot=${JSON.stringify(snapshot)}::jsonb WHERE scope=${scope} AND idempotency_key=${key} AND response_snapshot IS NULL`;
    if (changed !== 1) throw new ConflictException({ code: 'IDEMPOTENCY_RESULT_UNAVAILABLE' });
    return snapshot;
  }
  private hash(value: unknown) {
    return createHash('sha256').update(JSON.stringify(value)).digest('hex');
  }
  private async consumeIdempotency(
    tx: Pick<PrismaService, '$queryRaw' | '$executeRaw'>,
    scope: string,
    key: string,
    hash: string,
    reference: string,
  ): Promise<boolean> {
    await tx.$queryRaw<
      Array<{ locked: number }>
    >`SELECT 1::int AS locked FROM (SELECT pg_advisory_xact_lock(hashtextextended(${scope + ':' + key},0))) AS lock_acquired`;
    const inserted = await tx.$queryRaw<
      Array<{ id: string }>
    >`INSERT INTO idempotency_records(scope,idempotency_key,request_hash,response_reference,expires_at)
      VALUES(${scope},${key},${hash},${reference}::uuid,clock_timestamp()+INTERVAL '24 hours') ON CONFLICT(scope,idempotency_key) DO NOTHING RETURNING id`;
    if (inserted[0]) return false;
    const old = await tx.$queryRaw<
      Array<{ request_hash: string; expired: boolean }>
    >`SELECT request_hash,expires_at<=clock_timestamp() expired FROM idempotency_records WHERE scope=${scope} AND idempotency_key=${key}`;
    if (!old[0] || old[0].expired) throw new ConflictException({ code: 'IDEMPOTENCY_KEY_EXPIRED' });
    if (old[0].request_hash !== hash) throw new ConflictException({ code: 'IDEMPOTENCY_CONFLICT' });
    return true;
  }
}
