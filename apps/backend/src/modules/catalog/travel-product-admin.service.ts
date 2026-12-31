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
import { TravelProductSnapshotRegistry } from './travel-product-snapshot.registry.js';
import { TravelProductSnapshotBuilder } from './travel-product-snapshot.builder.js';
import { TravelProductRevisionCoordinator } from './travel-product-revision.coordinator.js';
import type {
  CreateTravelProductDto,
  UpdateTravelProductDraftDto,
  ReplaceProductDestinationsDto,
  ReplaceProductExperienceCategoriesDto,
  ReplaceProductFacilitiesDto,
  ReplaceProductRequirementsDto,
  ReplaceProductSafetyNoticesDto,
  ReplaceTravelProductMediaDto,
  PreviewTravelProductRevisionDto,
  PublishTravelProductRevisionDto,
  UnpublishTravelProductDto,
  SetTravelProductAvailabilityDto,
} from './dto/travel-product-admin.dto.js';

type CatalogExecutor = Pick<PrismaService, '$queryRawUnsafe' | '$executeRawUnsafe'>;
type ProductRow = {
  id: string;
  slug: string;
  participation_type: string;
  status: string;
  current_draft_revision_id: string | null;
  published_revision_id: string | null;
  created_at: string;
  updated_at: string;
};
type RevisionRow = {
  id: string;
  travel_product_id: string;
  revision_number: number;
  content_snapshot: unknown;
  publication_state: string;
  edited_by_user_id: string | null;
  created_at: string;
  published_at: string | null;
};

@Injectable()
export class TravelProductAdminService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
    private readonly snapshots: TravelProductSnapshotRegistry,
    private readonly snapshotBuilder: TravelProductSnapshotBuilder,
    private readonly revisions?: TravelProductRevisionCoordinator,
  ) {}

  async list(query: {
    participationType?: string;
    status?: string;
    search?: string;
    page?: string;
    pageSize?: string;
  }) {
    const page = this.integer(query.page, 1, 1, 100000);
    const pageSize = this.integer(query.pageSize, 20, 1, 100);
    const participationType = query.participationType ?? null;
    const status = query.status ?? null;
    const search = query.search?.trim() || null;
    if (participationType !== null && !['OPEN_TRIP', 'PRIVATE_TRIP'].includes(participationType)) {
      throw new BadRequestException({ code: 'TRAVEL_PRODUCT_PARTICIPATION_TYPE_INVALID' });
    }
    if (status !== null && !['DRAFT', 'PUBLISHED', 'UNPUBLISHED'].includes(status)) {
      throw new BadRequestException({ code: 'TRAVEL_PRODUCT_STATUS_INVALID' });
    }
    if (search !== null && (search.length > 180 || /[\u0000-\u001f\u007f]/.test(search))) {
      throw new BadRequestException({ code: 'TRAVEL_PRODUCT_SEARCH_INVALID' });
    }
    const where = `($1::text IS NULL OR p.participation_type = $1)
      AND ($2::text IS NULL OR p.status = $2)
      AND ($3::text IS NULL OR p.slug ILIKE '%' || $3 || '%'
        OR rd.content_snapshot #>> '{content,title}' ILIKE '%' || $3 || '%'
        OR rp.content_snapshot #>> '{content,title}' ILIKE '%' || $3 || '%')`;
    const count = await this.prisma.$queryRawUnsafe<Array<{ total: string }>>(
      `SELECT COUNT(*)::text AS total
       FROM travel_products p
       LEFT JOIN travel_product_revisions rd ON rd.id = p.current_draft_revision_id
       LEFT JOIN travel_product_revisions rp ON rp.id = p.published_revision_id
       WHERE ${where}`,
      participationType,
      status,
      search,
    );
    const rows = await this.prisma.$queryRawUnsafe<
      Array<
        ProductRow & {
          current_draft_revision_number: number | null;
          published_revision_number: number | null;
        }
      >
    >(
      `SELECT p.id, p.slug, p.participation_type, p.status, p.current_draft_revision_id,
              p.published_revision_id,
              rd.revision_number AS current_draft_revision_number,
              rp.revision_number AS published_revision_number,
              to_char(p.created_at AT TIME ZONE 'UTC','YYYY-MM-DD"T"HH24:MI:SS.US"Z"') AS created_at,
              to_char(p.updated_at AT TIME ZONE 'UTC','YYYY-MM-DD"T"HH24:MI:SS.US"Z"') AS updated_at
       FROM travel_products p
       LEFT JOIN travel_product_revisions rd ON rd.id = p.current_draft_revision_id
       LEFT JOIN travel_product_revisions rp ON rp.id = p.published_revision_id
       WHERE ${where}
       ORDER BY p.updated_at DESC, p.id
       LIMIT $4 OFFSET $5`,
      participationType,
      status,
      search,
      pageSize,
      (page - 1) * pageSize,
    );
    return {
      items: rows.map((row) => this.summaryProjection(row)),
      page,
      pageSize,
      total: Number(count[0]?.total ?? 0),
    };
  }

  async listAvailability() {
    const rows = await this.prisma.$queryRawUnsafe<
      Array<{
        id: string;
        slug: string;
        title: string;
        participation_type: string;
        publication_status: string;
        availability_status: string;
        availability_reason: string | null;
        availability_changed_at: Date | null;
        availability_changed_by_user_id: string | null;
        changed_by_name: string | null;
        current_draft_revision_id: string | null;
        published_revision_id: string | null;
      }>
    >(
      "SELECT p.id, p.slug, COALESCE(revision.content_snapshot #>> '{content,title}', p.slug) AS title, " +
        'p.participation_type, p.status AS publication_status, p.availability_status, p.availability_reason, ' +
        'p.availability_changed_at, p.availability_changed_by_user_id, actor.display_name AS changed_by_name, ' +
        'p.current_draft_revision_id, p.published_revision_id ' +
        'FROM travel_products p ' +
        'LEFT JOIN travel_product_revisions revision ON revision.id = COALESCE(p.current_draft_revision_id, p.published_revision_id) ' +
        'LEFT JOIN users actor ON actor.id = p.availability_changed_by_user_id ' +
        "WHERE p.status <> 'ARCHIVED' " +
        "ORDER BY CASE p.availability_status WHEN 'OFF' THEN 0 ELSE 1 END, title ASC, p.id",
    );
    return {
      items: rows.map((row) => ({
        id: row.id,
        slug: row.slug,
        title: row.title,
        participationType: row.participation_type,
        publicationStatus: row.publication_status,
        availabilityStatus: row.availability_status,
        availabilityReason: row.availability_reason,
        availabilityChangedAt: row.availability_changed_at,
        availabilityChangedByUserId: row.availability_changed_by_user_id,
        availabilityChangedByName: row.changed_by_name,
        currentDraftRevisionId: row.current_draft_revision_id,
        publishedRevisionId: row.published_revision_id,
      })),
    };
  }

  async setAvailability(
    productId: string,
    input: SetTravelProductAvailabilityDto,
    actor: string,
    key: string,
    ctx: AuditRequestContext,
  ) {
    const status = input.status;
    const reason = input.reason.trim();
    if (!['ON', 'OFF'].includes(status) || reason.length < 8 || reason.length > 240) {
      throw new BadRequestException({ code: 'TRAVEL_PRODUCT_AVAILABILITY_INVALID' });
    }
    this.assertKey(key);
    const scope = 'catalog.travel_product.availability:' + productId + ':' + actor;
    const requestHash = this.hash({ status, reason });
    const operationId = randomUUID();
    return this.prisma.$transaction(async (tx) => {
      const executor = tx as unknown as CatalogExecutor;
      if (await this.consumeIdempotency(executor, scope, key, requestHash, operationId)) {
        return this.loadSnapshot(executor, scope, key);
      }
      const products = await tx.$queryRawUnsafe<
        Array<{
          id: string;
          status: string;
          availability_status: string;
          availability_reason: string | null;
          published_revision_id: string | null;
        }>
      >(
        'SELECT id, status, availability_status, availability_reason, published_revision_id FROM travel_products WHERE id = $1::uuid FOR UPDATE',
        productId,
      );
      const product = products[0];
      if (!product) throw new NotFoundException({ code: 'TRAVEL_PRODUCT_NOT_FOUND' });
      if (product.status === 'ARCHIVED')
        throw new ConflictException({ code: 'TRAVEL_PRODUCT_ARCHIVED' });
      if (product.availability_status === status) {
        return this.saveSnapshot(executor, scope, key, {
          productId,
          publicationStatus: product.status,
          availabilityStatus: status,
          reason: product.availability_reason,
          alreadySet: true,
        });
      }
      const updated = await tx.$queryRawUnsafe<
        Array<{
          availability_status: string;
          availability_reason: string | null;
          availability_changed_at: Date;
          availability_changed_by_user_id: string;
        }>
      >(
        'UPDATE travel_products SET availability_status = $2, availability_reason = $3, availability_changed_at = clock_timestamp(), availability_changed_by_user_id = $4::uuid, updated_at = clock_timestamp() WHERE id = $1::uuid RETURNING availability_status, availability_reason, availability_changed_at, availability_changed_by_user_id',
        productId,
        status,
        reason,
        actor,
      );
      if (!updated[0])
        throw new ConflictException({ code: 'TRAVEL_PRODUCT_AVAILABILITY_UPDATE_FAILED' });
      await this.audit.record(tx, {
        actorType: 'HUMAN',
        actorUserId: actor,
        action: 'TRAVEL_PRODUCT_AVAILABILITY_CHANGED',
        entityType: 'TRAVEL_PRODUCT',
        entityId: productId,
        outcome: 'SUCCESS',
        requestId: ctx.requestId,
        sourceIp: ctx.sourceIp,
        userAgent: ctx.userAgent,
        reason,
        beforeData: {
          publicationStatus: product.status,
          availabilityStatus: product.availability_status,
          publishedRevisionId: product.published_revision_id,
        },
        afterData: {
          publicationStatus: product.status,
          availabilityStatus: updated[0].availability_status,
          publishedRevisionId: product.published_revision_id,
        },
        metadata: { fromStatus: product.availability_status, toStatus: status },
      });
      return this.saveSnapshot(executor, scope, key, {
        productId,
        publicationStatus: product.status,
        availabilityStatus: updated[0].availability_status,
        reason: updated[0].availability_reason,
        changedAt: updated[0].availability_changed_at,
        changedByUserId: updated[0].availability_changed_by_user_id,
      });
    });
  }

  async create(
    input: CreateTravelProductDto,
    actor: string,
    key: string,
    ctx: AuditRequestContext,
  ) {
    const slug = this.normalizeSlug(input.slug);
    if (!['OPEN_TRIP', 'PRIVATE_TRIP'].includes(input.participationType)) {
      throw new BadRequestException({ code: 'TRAVEL_PRODUCT_PARTICIPATION_TYPE_INVALID' });
    }
    const contentSnapshot = this.validateDraft(input.contentSnapshot);
    this.assertKey(key);
    const productId = randomUUID();
    const revisionId = randomUUID();
    const scope = `catalog.travel_product.create:${actor}`;
    const requestHash = this.hash({
      slug,
      participationType: input.participationType,
      contentSnapshot,
    });
    return this.prisma.$transaction(async (tx) => {
      const executor = tx as unknown as CatalogExecutor;
      if (await this.consumeIdempotency(executor, scope, key, requestHash, productId)) {
        return this.loadSnapshot(executor, scope, key);
      }
      const products = await tx.$queryRawUnsafe<ProductRow[]>(
        `INSERT INTO travel_products (id, slug, participation_type, status)
         VALUES ($1::uuid, $2, $3, 'DRAFT')
         ON CONFLICT DO NOTHING
         RETURNING id, slug, participation_type, status, current_draft_revision_id, published_revision_id,
           to_char(created_at AT TIME ZONE 'UTC','YYYY-MM-DD"T"HH24:MI:SS.US"Z"') AS created_at,
           to_char(updated_at AT TIME ZONE 'UTC','YYYY-MM-DD"T"HH24:MI:SS.US"Z"') AS updated_at`,
        productId,
        slug,
        input.participationType,
      );
      if (!products[0]) throw new ConflictException({ code: 'TRAVEL_PRODUCT_SLUG_CONFLICT' });
      const revisions = await tx.$queryRawUnsafe<RevisionRow[]>(
        `INSERT INTO travel_product_revisions
           (id, travel_product_id, revision_number, content_snapshot, publication_state, edited_by_user_id)
         VALUES ($1::uuid, $2::uuid, 1, $3::jsonb, 'DRAFT', $4::uuid)
         RETURNING id, travel_product_id, revision_number, content_snapshot, publication_state,
           edited_by_user_id,
           to_char(created_at AT TIME ZONE 'UTC','YYYY-MM-DD"T"HH24:MI:SS.US"Z"') AS created_at,
           published_at`,
        revisionId,
        productId,
        JSON.stringify(contentSnapshot),
        actor,
      );
      if (!revisions[0])
        throw new ConflictException({ code: 'TRAVEL_PRODUCT_DRAFT_CREATE_FAILED' });
      const completeSnapshot = await this.snapshotBuilder.build(
        executor,
        productId,
        revisionId,
        contentSnapshot,
      );
      const completedRevision = await tx.$queryRawUnsafe<RevisionRow[]>(
        `UPDATE travel_product_revisions SET content_snapshot = $2::jsonb
         WHERE id = $1::uuid AND travel_product_id = $3::uuid AND publication_state = 'DRAFT'
         RETURNING id, travel_product_id, revision_number, content_snapshot, publication_state,
           edited_by_user_id,
           to_char(created_at AT TIME ZONE 'UTC','YYYY-MM-DD"T"HH24:MI:SS.US"Z"') AS created_at,
           published_at`,
        revisionId,
        JSON.stringify(completeSnapshot),
        productId,
      );
      if (!completedRevision[0])
        throw new ConflictException({ code: 'TRAVEL_PRODUCT_DRAFT_SNAPSHOT_UPDATE_FAILED' });
      const updated = await tx.$queryRawUnsafe<ProductRow[]>(
        `UPDATE travel_products SET current_draft_revision_id = $2::uuid, updated_at = clock_timestamp()
         WHERE id = $1::uuid
         RETURNING id, slug, participation_type, status, current_draft_revision_id, published_revision_id,
           to_char(created_at AT TIME ZONE 'UTC','YYYY-MM-DD"T"HH24:MI:SS.US"Z"') AS created_at,
           to_char(updated_at AT TIME ZONE 'UTC','YYYY-MM-DD"T"HH24:MI:SS.US"Z"') AS updated_at`,
        productId,
        revisionId,
      );
      if (!updated[0])
        throw new ConflictException({ code: 'TRAVEL_PRODUCT_DRAFT_POINTER_UPDATE_FAILED' });
      const result = {
        ...this.productProjection(updated[0]),
        currentDraftRevision: this.revisionProjection(completedRevision[0]),
        publishedRevision: null,
      };
      await this.audit.record(tx, {
        actorType: 'HUMAN',
        actorUserId: actor,
        action: 'TRAVEL_PRODUCT_CREATED',
        entityType: 'TRAVEL_PRODUCT',
        entityId: products[0].id,
        outcome: 'SUCCESS',
        requestId: ctx.requestId,
        sourceIp: ctx.sourceIp,
        userAgent: ctx.userAgent,
        metadata: { slug, participationType: input.participationType, revisionId: revisions[0].id },
      });
      return this.saveSnapshot(executor, scope, key, result);
    });
  }

  async listMediaAssociations(productId: string) {
    const products = await this.prisma.$queryRawUnsafe<Array<{ id: string }>>(
      'SELECT id FROM travel_products WHERE id = $1::uuid',
      productId,
    );
    if (!products[0]) throw new NotFoundException({ code: 'TRAVEL_PRODUCT_NOT_FOUND' });
    const rows = await this.prisma.$queryRawUnsafe<
      Array<{
        media_asset_id: string;
        usage_role: string;
        sort_order: number;
        alt_text: string | null;
        caption: string | null;
        original_filename: string;
        visibility: string;
        scan_status: string;
        public_delivery_blocked_at: Date | null;
        storage_deleted_at: Date | null;
      }>
    >(
      `SELECT association.media_asset_id, association.usage_role, association.sort_order,
              association.alt_text, association.caption, asset.original_filename, asset.visibility,
              asset.scan_status, asset.public_delivery_blocked_at, asset.storage_deleted_at
       FROM product_media association
       INNER JOIN media_assets asset ON asset.id = association.media_asset_id
       WHERE association.travel_product_id = $1::uuid
       ORDER BY association.usage_role, association.sort_order, association.media_asset_id`,
      productId,
    );
    return {
      productId,
      mediaAssociations: rows.map((row) => ({
        mediaAssetId: row.media_asset_id,
        usageRole: row.usage_role,
        sortOrder: row.sort_order,
        altText: row.alt_text,
        caption: row.caption,
        originalFilename: row.original_filename,
        visibility: row.visibility,
        scanStatus: row.scan_status,
        publicDeliveryBlocked: row.public_delivery_blocked_at !== null,
        deleted: row.storage_deleted_at !== null,
      })),
    };
  }

  async get(productId: string) {
    const products = await this.prisma.$queryRawUnsafe<ProductRow[]>(
      `SELECT id, slug, participation_type, status, current_draft_revision_id, published_revision_id,
        to_char(created_at AT TIME ZONE 'UTC','YYYY-MM-DD"T"HH24:MI:SS.US"Z"') AS created_at,
        to_char(updated_at AT TIME ZONE 'UTC','YYYY-MM-DD"T"HH24:MI:SS.US"Z"') AS updated_at
       FROM travel_products WHERE id = $1::uuid`,
      productId,
    );
    const product = products[0];
    if (!product) throw new NotFoundException({ code: 'TRAVEL_PRODUCT_NOT_FOUND' });
    const revisions = await this.prisma.$queryRawUnsafe<RevisionRow[]>(
      `SELECT id, travel_product_id, revision_number, content_snapshot, publication_state, edited_by_user_id,
        to_char(created_at AT TIME ZONE 'UTC','YYYY-MM-DD"T"HH24:MI:SS.US"Z"') AS created_at,
        CASE WHEN published_at IS NULL THEN NULL
          ELSE to_char(published_at AT TIME ZONE 'UTC','YYYY-MM-DD"T"HH24:MI:SS.US"Z"') END AS published_at
       FROM travel_product_revisions
       WHERE travel_product_id = $1::uuid
       ORDER BY revision_number DESC`,
      productId,
    );
    const [destinations, categories, packages] = await Promise.all([
      this.prisma.$queryRawUnsafe<Array<{ destination_id: string }>>(
        'SELECT destination_id FROM product_destinations WHERE travel_product_id = $1::uuid ORDER BY destination_id',
        productId,
      ),
      this.prisma.$queryRawUnsafe<Array<{ experience_category_id: string }>>(
        'SELECT experience_category_id FROM product_experiences WHERE travel_product_id = $1::uuid ORDER BY experience_category_id',
        productId,
      ),
      this.prisma.$queryRawUnsafe<
        Array<{ id: string; code: string; name: string; is_active: boolean }>
      >(
        'SELECT id, code, name, is_active FROM price_packages WHERE travel_product_id = $1::uuid ORDER BY code, id',
        productId,
      ),
    ]);
    const currentDraft = product.current_draft_revision_id
      ? (revisions.find((row) => row.id === product.current_draft_revision_id) ?? null)
      : null;
    const published = product.published_revision_id
      ? (revisions.find((row) => row.id === product.published_revision_id) ?? null)
      : null;
    const currentDraftReviews = product.current_draft_revision_id
      ? await this.prisma.$queryRawUnsafe<
          Array<{ id: string; reviewed_by_user_id: string; reviewed_at: string }>
        >(
          `SELECT id, reviewed_by_user_id,
          to_char(reviewed_at AT TIME ZONE 'UTC','YYYY-MM-DD"T"HH24:MI:SS.US"Z"') AS reviewed_at
         FROM travel_product_revision_reviews
         WHERE travel_product_revision_id = $1::uuid
         ORDER BY reviewed_at DESC, id DESC`,
          product.current_draft_revision_id,
        )
      : [];
    return {
      ...this.productProjection(product),
      relations: {
        destinationIds: destinations.map((row) => row.destination_id),
        experienceCategoryIds: categories.map((row) => row.experience_category_id),
        packages: packages.map((row) => ({
          id: row.id,
          code: row.code,
          name: row.name,
          isActive: row.is_active,
        })),
      },
      currentDraftRevision: currentDraft ? this.revisionProjection(currentDraft) : null,
      currentDraftReviews: currentDraftReviews.map((row) => ({
        id: row.id,
        reviewedByUserId: row.reviewed_by_user_id,
        reviewedAt: row.reviewed_at,
      })),
      publishedRevision: published ? this.revisionProjection(published) : null,
      revisions: revisions.map((row) => this.revisionMetadataProjection(row)),
    };
  }

  async review(
    productId: string,
    revisionId: string,
    actor: string,
    key: string,
    ctx: AuditRequestContext,
  ) {
    this.assertKey(key);
    const scope = `catalog.travel_product.review:${productId}:${actor}`;
    const requestHash = this.hash({ productId, revisionId });
    const reviewId = randomUUID();
    return this.prisma.$transaction(async (tx) => {
      const executor = tx as unknown as CatalogExecutor;
      if (await this.consumeIdempotency(executor, scope, key, requestHash, reviewId)) {
        return this.loadSnapshot(executor, scope, key);
      }
      const products = await tx.$queryRawUnsafe<
        Array<Pick<ProductRow, 'id' | 'current_draft_revision_id'>>
      >(
        `SELECT id, current_draft_revision_id
         FROM travel_products WHERE id = $1::uuid FOR UPDATE`,
        productId,
      );
      const product = products[0];
      if (!product) throw new NotFoundException({ code: 'TRAVEL_PRODUCT_NOT_FOUND' });
      if (product.current_draft_revision_id !== revisionId) {
        throw new ConflictException({ code: 'TRAVEL_PRODUCT_REVIEW_REVISION_NOT_CURRENT' });
      }
      const revisions = await tx.$queryRawUnsafe<Array<{ id: string }>>(
        `SELECT id FROM travel_product_revisions
         WHERE id = $1::uuid AND travel_product_id = $2::uuid AND publication_state = 'DRAFT'`,
        revisionId,
        productId,
      );
      if (!revisions[0])
        throw new ConflictException({ code: 'TRAVEL_PRODUCT_REVIEW_REVISION_NOT_DRAFT' });
      const reviews = await tx.$queryRawUnsafe<Array<{ id: string; reviewed_at: string }>>(
        `INSERT INTO travel_product_revision_reviews
           (id, travel_product_revision_id, travel_product_id, reviewed_by_user_id)
         VALUES ($1::uuid, $2::uuid, $3::uuid, $4::uuid)
         RETURNING id, to_char(reviewed_at AT TIME ZONE 'UTC','YYYY-MM-DD"T"HH24:MI:SS.US"Z"') AS reviewed_at`,
        reviewId,
        revisionId,
        productId,
        actor,
      );
      if (!reviews[0]) throw new ConflictException({ code: 'TRAVEL_PRODUCT_REVIEW_RECORD_FAILED' });
      const result = {
        productId,
        revisionId,
        reviewId: reviews[0].id,
        reviewedByUserId: actor,
        reviewedAt: reviews[0].reviewed_at,
        reviewStatus: 'REVIEWED' as const,
      };
      await this.audit.record(tx, {
        actorType: 'HUMAN',
        actorUserId: actor,
        action: 'TRAVEL_PRODUCT_REVISION_REVIEWED',
        entityType: 'TRAVEL_PRODUCT_REVISION',
        entityId: revisionId,
        outcome: 'SUCCESS',
        requestId: ctx.requestId,
        sourceIp: ctx.sourceIp,
        userAgent: ctx.userAgent,
        metadata: { productId, revisionId, reviewId: reviews[0].id },
      });
      return this.saveSnapshot(executor, scope, key, result);
    });
  }

  async updateDraft(
    productId: string,
    input: UpdateTravelProductDraftDto,
    actor: string,
    key: string,
    ctx: AuditRequestContext,
  ) {
    this.assertKey(key);
    const scope = `catalog.travel_product.draft.update:${productId}:${actor}`;
    const requestHash = this.hash({
      expectedRevisionId: input.expectedRevisionId,
      contentSnapshot: input.contentSnapshot,
    });
    const newRevisionId = randomUUID();
    return this.prisma.$transaction(async (tx) => {
      const executor = tx as unknown as CatalogExecutor;
      if (await this.consumeIdempotency(executor, scope, key, requestHash, newRevisionId)) {
        return this.loadSnapshot(executor, scope, key);
      }
      const products = await tx.$queryRawUnsafe<ProductRow[]>(
        `SELECT id, slug, participation_type, status, current_draft_revision_id, published_revision_id,
          to_char(created_at AT TIME ZONE 'UTC','YYYY-MM-DD"T"HH24:MI:SS.US"Z"') AS created_at,
          to_char(updated_at AT TIME ZONE 'UTC','YYYY-MM-DD"T"HH24:MI:SS.US"Z"') AS updated_at
         FROM travel_products WHERE id = $1::uuid FOR UPDATE`,
        productId,
      );
      const product = products[0];
      if (!product) throw new NotFoundException({ code: 'TRAVEL_PRODUCT_NOT_FOUND' });
      const expectedBase = product.current_draft_revision_id ?? product.published_revision_id;
      if (!expectedBase || expectedBase !== input.expectedRevisionId) {
        throw new ConflictException({ code: 'REVISION_CONFLICT' });
      }
      const baseRevisions = await tx.$queryRawUnsafe<Array<{ content_snapshot: unknown }>>(
        'SELECT content_snapshot FROM travel_product_revisions WHERE id = $1::uuid AND travel_product_id = $2::uuid FOR UPDATE',
        expectedBase,
        productId,
      );
      if (!baseRevisions[0]) throw new ConflictException({ code: 'REVISION_CONFLICT' });
      const baseDraft = this.extractDraftSnapshot(baseRevisions[0].content_snapshot);
      const contentSnapshot = this.mergeDraftSnapshot(baseDraft, input.contentSnapshot);
      if (product.current_draft_revision_id) {
        const discarded = await tx.$queryRawUnsafe<Array<{ id: string }>>(
          `UPDATE travel_product_revisions SET publication_state = 'DISCARDED'
           WHERE id = $1::uuid AND travel_product_id = $2::uuid AND publication_state = 'DRAFT'
           RETURNING id`,
          product.current_draft_revision_id,
          productId,
        );
        if (!discarded[0]) throw new ConflictException({ code: 'REVISION_CONFLICT' });
      }
      const next = await tx.$queryRawUnsafe<Array<{ revision_number: number }>>(
        'SELECT COALESCE(MAX(revision_number), 0) + 1 AS revision_number FROM travel_product_revisions WHERE travel_product_id = $1::uuid',
        productId,
      );
      const revisionNumber = next[0]?.revision_number;
      if (!revisionNumber)
        throw new ConflictException({ code: 'TRAVEL_PRODUCT_REVISION_NUMBER_FAILED' });
      const revisions = await tx.$queryRawUnsafe<RevisionRow[]>(
        `INSERT INTO travel_product_revisions
           (id, travel_product_id, revision_number, content_snapshot, publication_state, edited_by_user_id)
         VALUES ($1::uuid, $2::uuid, $3, $4::jsonb, 'DRAFT', $5::uuid)
         RETURNING id, travel_product_id, revision_number, content_snapshot, publication_state,
           edited_by_user_id,
           to_char(created_at AT TIME ZONE 'UTC','YYYY-MM-DD"T"HH24:MI:SS.US"Z"') AS created_at,
           published_at`,
        newRevisionId,
        productId,
        revisionNumber,
        JSON.stringify(contentSnapshot),
        actor,
      );
      if (!revisions[0])
        throw new ConflictException({ code: 'TRAVEL_PRODUCT_DRAFT_CREATE_FAILED' });
      const completeSnapshot = await this.snapshotBuilder.build(
        executor,
        productId,
        newRevisionId,
        contentSnapshot,
      );
      const completedRevision = await tx.$queryRawUnsafe<RevisionRow[]>(
        `UPDATE travel_product_revisions SET content_snapshot = $2::jsonb
         WHERE id = $1::uuid AND travel_product_id = $3::uuid AND publication_state = 'DRAFT'
         RETURNING id, travel_product_id, revision_number, content_snapshot, publication_state,
           edited_by_user_id,
           to_char(created_at AT TIME ZONE 'UTC','YYYY-MM-DD"T"HH24:MI:SS.US"Z"') AS created_at,
           published_at`,
        newRevisionId,
        JSON.stringify(completeSnapshot),
        productId,
      );
      if (!completedRevision[0])
        throw new ConflictException({ code: 'TRAVEL_PRODUCT_DRAFT_SNAPSHOT_UPDATE_FAILED' });
      const updated = await tx.$queryRawUnsafe<ProductRow[]>(
        `UPDATE travel_products SET current_draft_revision_id = $2::uuid, updated_at = clock_timestamp()
         WHERE id = $1::uuid
         RETURNING id, slug, participation_type, status, current_draft_revision_id, published_revision_id,
           to_char(created_at AT TIME ZONE 'UTC','YYYY-MM-DD"T"HH24:MI:SS.US"Z"') AS created_at,
           to_char(updated_at AT TIME ZONE 'UTC','YYYY-MM-DD"T"HH24:MI:SS.US"Z"') AS updated_at`,
        productId,
        newRevisionId,
      );
      if (!updated[0])
        throw new ConflictException({ code: 'TRAVEL_PRODUCT_DRAFT_POINTER_UPDATE_FAILED' });
      const result = {
        ...this.productProjection(updated[0]),
        currentDraftRevision: this.revisionProjection(completedRevision[0]),
      };
      await this.audit.record(tx, {
        actorType: 'HUMAN',
        actorUserId: actor,
        action: 'TRAVEL_PRODUCT_DRAFT_UPDATED',
        entityType: 'TRAVEL_PRODUCT',
        entityId: productId,
        outcome: 'SUCCESS',
        requestId: ctx.requestId,
        sourceIp: ctx.sourceIp,
        userAgent: ctx.userAgent,
        beforeData: baseDraft,
        afterData: contentSnapshot,
        metadata: {
          expectedRevisionId: input.expectedRevisionId,
          revisionId: newRevisionId,
          revisionNumber,
        },
      });
      return this.saveSnapshot(executor, scope, key, result);
    });
  }

  async preview(productId: string, input: PreviewTravelProductRevisionDto) {
    const revisions = await this.prisma.$queryRawUnsafe<
      Array<{
        id: string;
        revision_number: number;
        publication_state: string;
        content_snapshot: unknown;
      }>
    >(
      `SELECT revision.id, revision.revision_number, revision.publication_state, revision.content_snapshot
       FROM travel_product_revisions revision
       INNER JOIN travel_products product ON product.id = revision.travel_product_id
       WHERE revision.id = $1::uuid AND revision.travel_product_id = $2::uuid
         AND product.current_draft_revision_id = revision.id
         AND product.status <> 'ARCHIVED' AND revision.publication_state = 'DRAFT'`,
      input.revisionId,
      productId,
    );
    const revision = revisions[0];
    if (!revision) throw new NotFoundException({ code: 'TRAVEL_PRODUCT_DRAFT_REVISION_NOT_FOUND' });
    try {
      this.snapshots.validateDraft(this.extractDraftSnapshot(revision.content_snapshot));
    } catch {
      throw new ConflictException({ code: 'INVALID_CONTENT_SCHEMA' });
    }
    const media = await this.prisma.$queryRawUnsafe<
      Array<{
        media_asset_id: string;
        usage_role: string;
        sort_order: number;
        alt_text: string | null;
        caption: string | null;
        visibility: string;
        scan_status: string;
        safe_variant_ready: boolean;
      }>
    >(
      `SELECT association.media_asset_id, association.usage_role, association.sort_order,
              association.alt_text, association.caption, asset.visibility, asset.scan_status,
              EXISTS (
                SELECT 1 FROM media_asset_variants variant
                WHERE variant.media_asset_id = asset.id AND variant.profile = 'PUBLIC_DISPLAY'
                  AND variant.source_object_version = asset.storage_object_version
                  AND variant.source_checksum = asset.checksum
                  AND variant.mime_type IN ('image/jpeg', 'image/png')
                  AND asset.purpose = 'CATALOG_CONTENT' AND asset.scan_status = 'CLEAN'
                  AND asset.storage_object_version IS NOT NULL AND asset.public_delivery_blocked_at IS NULL
                  AND asset.storage_delete_reserved_at IS NULL
                  AND asset.storage_delete_started_at IS NULL AND asset.storage_deleted_at IS NULL
              ) AS safe_variant_ready
       FROM travel_product_revision_media association
       INNER JOIN media_assets asset ON asset.id = association.media_asset_id
       WHERE association.travel_product_revision_id = $1::uuid
       ORDER BY association.usage_role, association.sort_order, association.media_asset_id`,
      input.revisionId,
    );
    return {
      productId,
      revisionId: revision.id,
      revisionNumber: revision.revision_number,
      publicationState: revision.publication_state,
      contentSnapshot: revision.content_snapshot,
      mediaAssociations: media.map((item) => ({
        mediaAssetId: item.media_asset_id,
        usageRole: item.usage_role,
        sortOrder: item.sort_order,
        altText: item.alt_text,
        caption: item.caption,
        visibility: item.visibility,
        scanStatus: item.scan_status,
        safeVariantReady: item.safe_variant_ready,
      })),
    };
  }

  async publish(
    productId: string,
    input: PublishTravelProductRevisionDto,
    actor: string,
    ctx: AuditRequestContext,
  ) {
    return this.prisma.$transaction(async (tx) => {
      const products = await tx.$queryRawUnsafe<
        Array<{
          status: string;
          current_draft_revision_id: string | null;
          published_revision_id: string | null;
        }>
      >(
        'SELECT status, current_draft_revision_id, published_revision_id FROM travel_products WHERE id = $1::uuid FOR UPDATE',
        productId,
      );
      const product = products[0];
      if (!product) throw new NotFoundException({ code: 'TRAVEL_PRODUCT_NOT_FOUND' });
      const alreadyPublished =
        product.status === 'PUBLISHED' &&
        product.published_revision_id === input.expectedRevisionId &&
        product.current_draft_revision_id === null;
      if (alreadyPublished) {
        return {
          productId,
          revisionId: input.expectedRevisionId,
          status: 'PUBLISHED',
          alreadyPublished: true,
        };
      }
      const republishing =
        product.status === 'UNPUBLISHED' &&
        product.current_draft_revision_id === null &&
        product.published_revision_id === input.expectedRevisionId;
      const isCurrentDraft = product.current_draft_revision_id === input.expectedRevisionId;
      if (!republishing && !isCurrentDraft)
        throw new ConflictException({ code: 'REVISION_CONFLICT' });

      const revisions = await tx.$queryRawUnsafe<
        Array<{
          id: string;
          publication_state: string;
          content_snapshot: unknown;
          published_at: string | null;
        }>
      >(
        `SELECT id, publication_state, content_snapshot,
                CASE WHEN published_at IS NULL THEN NULL
                     ELSE to_char(published_at AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.US"Z"') END AS published_at
         FROM travel_product_revisions
         WHERE id = $1::uuid AND travel_product_id = $2::uuid
         FOR UPDATE`,
        input.expectedRevisionId,
        productId,
      );
      const revision = revisions[0];
      if (!revision) throw new NotFoundException({ code: 'TRAVEL_PRODUCT_REVISION_NOT_FOUND' });
      if (revision.publication_state !== (republishing ? 'PUBLISHED' : 'DRAFT')) {
        throw new ConflictException({ code: 'REVISION_CONFLICT' });
      }
      const reviews = await tx.$queryRawUnsafe<Array<{ id: string }>>(
        `SELECT id FROM travel_product_revision_reviews
         WHERE travel_product_revision_id = $1::uuid AND travel_product_id = $2::uuid
         ORDER BY reviewed_at DESC, id LIMIT 1`,
        input.expectedRevisionId,
        productId,
      );
      if (!reviews[0]) throw new ConflictException({ code: 'REVISION_CONFLICT' });

      try {
        this.snapshots.validatePublished(revision.content_snapshot);
      } catch {
        throw new ConflictException({ code: 'INVALID_CONTENT_SCHEMA' });
      }

      const media = await tx.$queryRawUnsafe<
        Array<{
          id: string;
          purpose: string;
          visibility: string;
          scan_status: string;
          public_delivery_blocked_at: Date | null;
          storage_object_version: string | null;
          storage_delete_reserved_at: Date | null;
          storage_delete_started_at: Date | null;
          storage_deleted_at: Date | null;
          safe_variant_count: number;
        }>
      >(
        `SELECT asset.id, asset.purpose, asset.visibility, asset.scan_status,
                asset.public_delivery_blocked_at, asset.storage_object_version,
                asset.storage_delete_reserved_at, asset.storage_delete_started_at, asset.storage_deleted_at,
                (SELECT COUNT(DISTINCT variant.profile)::int
                 FROM media_asset_variants variant
                 WHERE variant.media_asset_id = asset.id
                   AND variant.profile IN ('PUBLIC_THUMBNAIL', 'PUBLIC_DISPLAY')
                   AND variant.source_object_version = asset.storage_object_version
                   AND variant.source_checksum = asset.checksum
                   AND variant.storage_object_version IS NOT NULL
                   AND variant.storage_key LIKE 'private/derived/%') AS safe_variant_count
         FROM travel_product_revision_media association
         INNER JOIN media_assets asset ON asset.id = association.media_asset_id
         WHERE association.travel_product_revision_id = $1::uuid
         ORDER BY asset.id
         FOR UPDATE OF asset`,
        input.expectedRevisionId,
      );
      if (
        media.some(
          (asset) =>
            asset.purpose !== 'CATALOG_CONTENT' ||
            asset.visibility !== 'PUBLIC' ||
            asset.scan_status !== 'CLEAN' ||
            asset.public_delivery_blocked_at !== null ||
            !asset.storage_object_version ||
            asset.storage_delete_reserved_at !== null ||
            asset.storage_delete_started_at !== null ||
            asset.storage_deleted_at !== null ||
            Number(asset.safe_variant_count) !== 2,
        )
      ) {
        throw new ConflictException({ code: 'MEDIA_NOT_PUBLISHABLE' });
      }

      let publishedAt = revision.published_at;
      if (!republishing) {
        if (
          product.published_revision_id &&
          product.published_revision_id !== input.expectedRevisionId
        ) {
          const superseded = await tx.$executeRawUnsafe(
            `UPDATE travel_product_revisions SET publication_state = 'SUPERSEDED'
             WHERE id = $1::uuid AND travel_product_id = $2::uuid AND publication_state = 'PUBLISHED'`,
            product.published_revision_id,
            productId,
          );
          if (superseded !== 1) throw new ConflictException({ code: 'REVISION_CONFLICT' });
        }
        const published = await tx.$queryRawUnsafe<Array<{ published_at: string }>>(
          `UPDATE travel_product_revisions
           SET publication_state = 'PUBLISHED', published_at = clock_timestamp()
           WHERE id = $1::uuid AND travel_product_id = $2::uuid AND publication_state = 'DRAFT'
           RETURNING to_char(published_at AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.US"Z"') AS published_at`,
          input.expectedRevisionId,
          productId,
        );
        if (!published[0]) throw new ConflictException({ code: 'REVISION_CONFLICT' });
        publishedAt = published[0].published_at;
      }
      const updated = await tx.$queryRawUnsafe<Array<{ id: string }>>(
        `UPDATE travel_products
         SET status = 'PUBLISHED', published_revision_id = $2::uuid,
             current_draft_revision_id = NULL, updated_at = clock_timestamp()
         WHERE id = $1::uuid
         RETURNING id`,
        productId,
        input.expectedRevisionId,
      );
      if (!updated[0]) throw new ConflictException({ code: 'REVISION_CONFLICT' });
      await this.audit.record(tx, {
        actorType: 'HUMAN',
        actorUserId: actor,
        action: 'TRAVEL_PRODUCT_PUBLISHED',
        entityType: 'TRAVEL_PRODUCT',
        entityId: productId,
        outcome: 'SUCCESS',
        requestId: ctx.requestId,
        sourceIp: ctx.sourceIp,
        userAgent: ctx.userAgent,
        metadata: { revisionId: input.expectedRevisionId, republishing },
      });
      return {
        productId,
        revisionId: input.expectedRevisionId,
        status: 'PUBLISHED',
        publishedAt,
        republished: republishing,
        alreadyPublished: false,
      };
    });
  }

  async unpublish(
    productId: string,
    input: UnpublishTravelProductDto,
    actor: string,
    ctx: AuditRequestContext,
  ) {
    const reason = input.reason?.trim() ?? '';
    if (reason.length < 10 || reason.length > 500 || /[\u0000-\u001f\u007f]/.test(reason)) {
      throw new BadRequestException({ code: 'INVALID_CONTENT_SCHEMA' });
    }
    return this.prisma.$transaction(async (tx) => {
      const products = await tx.$queryRawUnsafe<
        Array<{ status: string; published_revision_id: string | null }>
      >(
        'SELECT status, published_revision_id FROM travel_products WHERE id = $1::uuid FOR UPDATE',
        productId,
      );
      const product = products[0];
      if (!product) throw new NotFoundException({ code: 'TRAVEL_PRODUCT_NOT_FOUND' });
      if (product.status === 'UNPUBLISHED' && product.published_revision_id) {
        return {
          productId,
          status: 'UNPUBLISHED',
          publishedRevisionId: product.published_revision_id,
          alreadyUnpublished: true,
        };
      }
      if (product.status !== 'PUBLISHED' || !product.published_revision_id) {
        throw new ConflictException({ code: 'REVISION_CONFLICT' });
      }
      const updated = await tx.$queryRawUnsafe<Array<{ id: string }>>(
        `UPDATE travel_products SET status = 'UNPUBLISHED', updated_at = clock_timestamp()
         WHERE id = $1::uuid AND status = 'PUBLISHED' RETURNING id`,
        productId,
      );
      if (!updated[0]) throw new ConflictException({ code: 'REVISION_CONFLICT' });
      await this.audit.record(tx, {
        actorType: 'HUMAN',
        actorUserId: actor,
        action: 'TRAVEL_PRODUCT_UNPUBLISHED',
        entityType: 'TRAVEL_PRODUCT',
        entityId: productId,
        outcome: 'SUCCESS',
        requestId: ctx.requestId,
        sourceIp: ctx.sourceIp,
        userAgent: ctx.userAgent,
        metadata: { publishedRevisionId: product.published_revision_id, reason },
      });
      return {
        productId,
        status: 'UNPUBLISHED',
        publishedRevisionId: product.published_revision_id,
        alreadyUnpublished: false,
      };
    });
  }

  private extractDraftSnapshot(snapshot: unknown) {
    if (!snapshot || typeof snapshot !== 'object' || Array.isArray(snapshot)) {
      throw new Error('TRAVEL_PRODUCT_SNAPSHOT_INVALID');
    }
    const value = snapshot as Record<string, unknown>;
    return {
      schemaVersion: value.schemaVersion,
      templateVersion: value.templateVersion,
      content: value.content,
      ...(value.seo !== undefined ? { seo: value.seo } : {}),
    };
  }

  async replaceDestinations(
    productId: string,
    input: ReplaceProductDestinationsDto,
    actor: string,
    ctx: AuditRequestContext,
  ) {
    const ids = this.normalizeRelationIds(input.destinationIds);
    return this.replaceProductLinks(
      productId,
      ids,
      {
        sourceTable: 'destinations',
        relationTable: 'product_destinations',
        relationColumn: 'destination_id',
        responseField: 'destinationIds',
        action: 'TRAVEL_PRODUCT_DESTINATIONS_REPLACED',
      },
      actor,
      ctx,
    );
  }

  async replaceExperienceCategories(
    productId: string,
    input: ReplaceProductExperienceCategoriesDto,
    actor: string,
    ctx: AuditRequestContext,
  ) {
    const ids = this.normalizeRelationIds(input.experienceCategoryIds);
    return this.replaceProductLinks(
      productId,
      ids,
      {
        sourceTable: 'experience_categories',
        relationTable: 'product_experiences',
        relationColumn: 'experience_category_id',
        responseField: 'experienceCategoryIds',
        action: 'TRAVEL_PRODUCT_EXPERIENCE_CATEGORIES_REPLACED',
      },
      actor,
      ctx,
    );
  }

  async replaceFacilities(
    productId: string,
    input: ReplaceProductFacilitiesDto,
    actor: string,
    ctx: AuditRequestContext,
  ) {
    const items = this.normalizeFacilities(input.items);
    return this.prisma.$transaction(async (tx) => {
      await this.lockProductForRelation(tx as unknown as CatalogExecutor, productId);
      await tx.$executeRawUnsafe(
        'DELETE FROM product_facilities WHERE travel_product_id = $1::uuid',
        productId,
      );
      for (const item of items) {
        await tx.$executeRawUnsafe(
          'INSERT INTO product_facilities (id, travel_product_id, name, description, is_included, sort_order) VALUES ($1::uuid, $2::uuid, $3, $4, $5, $6)',
          randomUUID(),
          productId,
          item.name,
          item.description,
          item.isIncluded,
          item.sortOrder,
        );
      }
      const revisionUpdates =
        (await this.revisions?.refreshDrafts(tx as never, [productId], actor, ctx)) ?? [];
      await this.audit.record(tx, {
        actorType: 'HUMAN',
        actorUserId: actor,
        action: 'TRAVEL_PRODUCT_FACILITIES_REPLACED',
        entityType: 'TRAVEL_PRODUCT',
        entityId: productId,
        outcome: 'SUCCESS',
        requestId: ctx.requestId,
        sourceIp: ctx.sourceIp,
        userAgent: ctx.userAgent,
        metadata: { itemCount: items.length },
      });
      return { productId, items, revisionUpdates };
    });
  }

  async replaceRequirements(
    productId: string,
    input: ReplaceProductRequirementsDto,
    actor: string,
    ctx: AuditRequestContext,
  ) {
    const items = this.normalizeRequirements(input.items);
    return this.prisma.$transaction(async (tx) => {
      await this.lockProductForRelation(tx as unknown as CatalogExecutor, productId);
      await tx.$executeRawUnsafe(
        'DELETE FROM product_requirements WHERE travel_product_id = $1::uuid',
        productId,
      );
      for (const item of items) {
        await tx.$executeRawUnsafe(
          'INSERT INTO product_requirements (id, travel_product_id, title, description, is_mandatory, sort_order) VALUES ($1::uuid, $2::uuid, $3, $4, $5, $6)',
          randomUUID(),
          productId,
          item.title,
          item.description,
          item.isMandatory,
          item.sortOrder,
        );
      }
      const revisionUpdates =
        (await this.revisions?.refreshDrafts(tx as never, [productId], actor, ctx)) ?? [];
      await this.audit.record(tx, {
        actorType: 'HUMAN',
        actorUserId: actor,
        action: 'TRAVEL_PRODUCT_REQUIREMENTS_REPLACED',
        entityType: 'TRAVEL_PRODUCT',
        entityId: productId,
        outcome: 'SUCCESS',
        requestId: ctx.requestId,
        sourceIp: ctx.sourceIp,
        userAgent: ctx.userAgent,
        metadata: { itemCount: items.length },
      });
      return { productId, items, revisionUpdates };
    });
  }

  async replaceSafetyNotices(
    productId: string,
    input: ReplaceProductSafetyNoticesDto,
    actor: string,
    ctx: AuditRequestContext,
  ) {
    const items = this.normalizeSafetyNotices(input.items);
    return this.prisma.$transaction(async (tx) => {
      await this.lockProductForRelation(tx as unknown as CatalogExecutor, productId);
      await tx.$executeRawUnsafe(
        'DELETE FROM product_safety_notices WHERE travel_product_id = $1::uuid',
        productId,
      );
      for (const item of items) {
        await tx.$executeRawUnsafe(
          'INSERT INTO product_safety_notices (id, travel_product_id, title, content, severity, sort_order) VALUES ($1::uuid, $2::uuid, $3, $4, $5, $6)',
          randomUUID(),
          productId,
          item.title,
          item.content,
          item.severity,
          item.sortOrder,
        );
      }
      const revisionUpdates =
        (await this.revisions?.refreshDrafts(tx as never, [productId], actor, ctx)) ?? [];
      await this.audit.record(tx, {
        actorType: 'HUMAN',
        actorUserId: actor,
        action: 'TRAVEL_PRODUCT_SAFETY_NOTICES_REPLACED',
        entityType: 'TRAVEL_PRODUCT',
        entityId: productId,
        outcome: 'SUCCESS',
        requestId: ctx.requestId,
        sourceIp: ctx.sourceIp,
        userAgent: ctx.userAgent,
        metadata: { itemCount: items.length },
      });
      return { productId, items, revisionUpdates };
    });
  }

  private async replaceProductLinks(
    productId: string,
    ids: string[],
    config: {
      sourceTable: 'destinations' | 'experience_categories';
      relationTable: 'product_destinations' | 'product_experiences';
      relationColumn: 'destination_id' | 'experience_category_id';
      responseField: 'destinationIds' | 'experienceCategoryIds';
      action: string;
    },
    actor: string,
    ctx: AuditRequestContext,
  ) {
    return this.prisma.$transaction(async (tx) => {
      await this.lockProductForRelation(tx as unknown as CatalogExecutor, productId);
      if (ids.length) {
        const activeRows = await tx.$queryRawUnsafe<Array<{ id: string }>>(
          `SELECT id FROM ${config.sourceTable}
           WHERE id = ANY($1::uuid[]) AND status = 'ACTIVE' ORDER BY id`,
          ids,
        );
        if (activeRows.length !== ids.length)
          throw new BadRequestException({ code: 'INVALID_CONTENT_SCHEMA' });
      }
      await tx.$executeRawUnsafe(
        `DELETE FROM ${config.relationTable} WHERE travel_product_id = $1::uuid`,
        productId,
      );
      for (const id of ids) {
        await tx.$executeRawUnsafe(
          `INSERT INTO ${config.relationTable} (travel_product_id, ${config.relationColumn}) VALUES ($1::uuid, $2::uuid)`,
          productId,
          id,
        );
      }
      const revisionUpdates =
        (await this.revisions?.refreshDrafts(tx as never, [productId], actor, ctx)) ?? [];
      await this.audit.record(tx, {
        actorType: 'HUMAN',
        actorUserId: actor,
        action: config.action,
        entityType: 'TRAVEL_PRODUCT',
        entityId: productId,
        outcome: 'SUCCESS',
        requestId: ctx.requestId,
        sourceIp: ctx.sourceIp,
        userAgent: ctx.userAgent,
        metadata: { [config.responseField]: ids },
      });
      return { productId, [config.responseField]: ids, revisionUpdates };
    });
  }

  private async lockProductForRelation(tx: CatalogExecutor, productId: string) {
    const rows = await tx.$queryRawUnsafe<Array<{ id: string; status: string }>>(
      'SELECT id, status FROM travel_products WHERE id = $1::uuid FOR UPDATE',
      productId,
    );
    if (!rows[0]) throw new NotFoundException({ code: 'TRAVEL_PRODUCT_NOT_FOUND' });
    if (rows[0].status === 'ARCHIVED')
      throw new ConflictException({ code: 'TRAVEL_PRODUCT_ARCHIVED' });
  }

  private normalizeRelationIds(ids: string[]) {
    if (!Array.isArray(ids) || ids.length > 100)
      throw new BadRequestException({ code: 'INVALID_CONTENT_SCHEMA' });
    const seen = new Set<string>();
    for (const id of ids) {
      if (
        !/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(id) ||
        seen.has(id)
      ) {
        throw new BadRequestException({ code: 'INVALID_CONTENT_SCHEMA' });
      }
      seen.add(id);
    }
    return ids;
  }

  private normalizeFacilities(items: ReplaceProductFacilitiesDto['items']) {
    if (!Array.isArray(items) || items.length > 100)
      throw new BadRequestException({ code: 'INVALID_CONTENT_SCHEMA' });
    return items.map((item) => {
      const name = item.name?.trim() ?? '';
      const description = item.description == null ? null : item.description.trim();
      if (
        !name ||
        name.length > 180 ||
        (description !== null && description.length > 2000) ||
        typeof item.isIncluded !== 'boolean' ||
        !Number.isSafeInteger(item.sortOrder) ||
        item.sortOrder < 0 ||
        item.sortOrder > 2147483647
      ) {
        throw new BadRequestException({ code: 'INVALID_CONTENT_SCHEMA' });
      }
      return {
        name,
        description: description || null,
        isIncluded: item.isIncluded,
        sortOrder: item.sortOrder,
      };
    });
  }

  private normalizeRequirements(items: ReplaceProductRequirementsDto['items']) {
    if (!Array.isArray(items) || items.length > 100)
      throw new BadRequestException({ code: 'INVALID_CONTENT_SCHEMA' });
    return items.map((item) => {
      const title = item.title?.trim() ?? '';
      const description = item.description == null ? null : item.description.trim();
      if (
        !title ||
        title.length > 180 ||
        (description !== null && description.length > 2000) ||
        typeof item.isMandatory !== 'boolean' ||
        !Number.isSafeInteger(item.sortOrder) ||
        item.sortOrder < 0 ||
        item.sortOrder > 2147483647
      ) {
        throw new BadRequestException({ code: 'INVALID_CONTENT_SCHEMA' });
      }
      return {
        title,
        description: description || null,
        isMandatory: item.isMandatory,
        sortOrder: item.sortOrder,
      };
    });
  }

  private normalizeSafetyNotices(items: ReplaceProductSafetyNoticesDto['items']) {
    if (!Array.isArray(items) || items.length > 50)
      throw new BadRequestException({ code: 'INVALID_CONTENT_SCHEMA' });
    return items.map((item) => {
      const title = item.title?.trim() ?? '';
      const content = item.content?.trim() ?? '';
      if (
        !title ||
        title.length > 180 ||
        !content ||
        content.length > 5000 ||
        !['INFO', 'WARNING', 'CRITICAL'].includes(item.severity) ||
        !Number.isSafeInteger(item.sortOrder) ||
        item.sortOrder < 0 ||
        item.sortOrder > 2147483647
      ) {
        throw new BadRequestException({ code: 'INVALID_CONTENT_SCHEMA' });
      }
      return { title, content, severity: item.severity, sortOrder: item.sortOrder };
    });
  }

  async replaceMedia(
    productId: string,
    input: ReplaceTravelProductMediaDto,
    actor: string,
    ctx: AuditRequestContext,
  ) {
    const items = this.normalizeMediaAssociations(input.mediaAssociations);
    return this.prisma.$transaction(async (tx) => {
      const products = await tx.$queryRawUnsafe<
        Array<{
          id: string;
          status: string;
          current_draft_revision_id: string | null;
          published_revision_id: string | null;
        }>
      >(
        'SELECT id, status, current_draft_revision_id, published_revision_id FROM travel_products WHERE id = $1::uuid FOR UPDATE',
        productId,
      );
      if (!products[0]) throw new NotFoundException({ code: 'TRAVEL_PRODUCT_NOT_FOUND' });
      if (products[0].status === 'ARCHIVED')
        throw new ConflictException({ code: 'TRAVEL_PRODUCT_ARCHIVED' });
      const expectedCurrentRevisionId =
        products[0].current_draft_revision_id ?? products[0].published_revision_id;
      if (!expectedCurrentRevisionId || expectedCurrentRevisionId !== input.expectedRevisionId) {
        throw new ConflictException({ code: 'TRAVEL_PRODUCT_MEDIA_REVISION_STALE' });
      }

      const assets = items.length
        ? await tx.$queryRawUnsafe<Array<{ id: string }>>(
            "SELECT id FROM media_assets WHERE id = ANY($1::uuid[]) AND purpose = 'CATALOG_CONTENT' AND storage_deleted_at IS NULL AND storage_delete_reserved_at IS NULL AND storage_delete_started_at IS NULL ORDER BY id FOR UPDATE",
            items.map((item) => item.mediaAssetId),
          )
        : [];
      if (assets.length !== items.length) {
        throw new BadRequestException({ code: 'CATALOG_MEDIA_ASSET_INVALID' });
      }

      await tx.$executeRawUnsafe(
        'DELETE FROM product_media WHERE travel_product_id = $1::uuid',
        productId,
      );
      for (const item of items) {
        await tx.$executeRawUnsafe(
          'INSERT INTO product_media (id, travel_product_id, media_asset_id, usage_role, sort_order, alt_text, caption) VALUES ($1::uuid, $2::uuid, $3::uuid, $4, $5, $6, $7)',
          randomUUID(),
          productId,
          item.mediaAssetId,
          item.usageRole,
          item.sortOrder,
          item.altText,
          item.caption,
        );
      }
      const revisionUpdates =
        (await this.revisions?.refreshDrafts(tx as never, [productId], actor, ctx)) ?? [];
      await this.audit.record(tx, {
        actorType: 'HUMAN',
        actorUserId: actor,
        action: 'TRAVEL_PRODUCT_MEDIA_REPLACED',
        entityType: 'TRAVEL_PRODUCT',
        entityId: productId,
        outcome: 'SUCCESS',
        requestId: ctx.requestId,
        sourceIp: ctx.sourceIp,
        userAgent: ctx.userAgent,
        metadata: { mediaCount: items.length, expectedRevisionId: input.expectedRevisionId },
      });
      return { productId, mediaAssociations: items, revisionUpdates };
    });
  }

  private normalizeMediaAssociations(items: ReplaceTravelProductMediaDto['mediaAssociations']) {
    if (!Array.isArray(items) || items.length > 100) {
      throw new BadRequestException({ code: 'TRAVEL_PRODUCT_MEDIA_INVALID' });
    }
    const mediaIds = new Set<string>();
    let coverCount = 0;
    return items.map((item) => {
      const altText = item.altText == null ? null : item.altText.trim();
      const caption = item.caption == null ? null : item.caption.trim();
      if (
        !item.mediaAssetId ||
        !['COVER', 'GALLERY'].includes(item.usageRole) ||
        !Number.isSafeInteger(item.sortOrder) ||
        item.sortOrder < 0 ||
        mediaIds.has(item.mediaAssetId) ||
        (altText !== null && altText.length > 500) ||
        (caption !== null && caption.length > 500)
      ) {
        throw new BadRequestException({ code: 'TRAVEL_PRODUCT_MEDIA_INVALID' });
      }
      if (item.usageRole === 'COVER') coverCount += 1;
      if (coverCount > 1)
        throw new BadRequestException({ code: 'TRAVEL_PRODUCT_MEDIA_COVER_DUPLICATE' });
      mediaIds.add(item.mediaAssetId);
      return {
        mediaAssetId: item.mediaAssetId,
        usageRole: item.usageRole,
        sortOrder: item.sortOrder,
        altText: altText || null,
        caption: caption || null,
      };
    });
  }

  private mergeDraftSnapshot(base: unknown, patch: unknown) {
    try {
      return this.snapshots.mergeDraft(base, patch);
    } catch (error) {
      throw new BadRequestException({
        code: error instanceof Error ? error.message : 'TRAVEL_PRODUCT_SNAPSHOT_INVALID',
      });
    }
  }

  private validateDraft(value: unknown) {
    try {
      return this.snapshots.validateDraft(value);
    } catch (error) {
      throw new BadRequestException({
        code: error instanceof Error ? error.message : 'TRAVEL_PRODUCT_SNAPSHOT_INVALID',
      });
    }
  }

  private normalizeSlug(value: string) {
    const slug = value.trim().toLowerCase();
    if (!slug || slug.length > 180 || !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug)) {
      throw new BadRequestException({ code: 'TRAVEL_PRODUCT_SLUG_INVALID' });
    }
    return slug;
  }

  private productProjection(row: ProductRow) {
    return {
      id: row.id,
      slug: row.slug,
      participationType: row.participation_type,
      status: row.status,
      currentDraftRevisionId: row.current_draft_revision_id,
      publishedRevisionId: row.published_revision_id,
      createdAt: row.created_at,
      updatedAt: row.updated_at,
    };
  }

  private summaryProjection(
    row: ProductRow & {
      current_draft_revision_number: number | null;
      published_revision_number: number | null;
    },
  ) {
    return {
      ...this.productProjection(row),
      currentDraftRevisionNumber: row.current_draft_revision_number,
      publishedRevisionNumber: row.published_revision_number,
    };
  }

  private revisionProjection(row: RevisionRow) {
    return {
      id: row.id,
      revisionNumber: row.revision_number,
      publicationState: row.publication_state,
      contentSnapshot: row.content_snapshot,
      editedByUserId: row.edited_by_user_id,
      createdAt: row.created_at,
      publishedAt: row.published_at,
    };
  }

  private revisionMetadataProjection(row: RevisionRow) {
    return {
      id: row.id,
      revisionNumber: row.revision_number,
      publicationState: row.publication_state,
      editedByUserId: row.edited_by_user_id,
      createdAt: row.created_at,
      publishedAt: row.published_at,
    };
  }

  private integer(raw: string | undefined, fallback: number, min: number, max: number) {
    if (raw === undefined) return fallback;
    if (!/^(0|[1-9][0-9]*)$/.test(raw))
      throw new BadRequestException({ code: 'PAGINATION_INVALID' });
    const value = Number(raw);
    if (!Number.isSafeInteger(value) || value < min || value > max)
      throw new BadRequestException({ code: 'PAGINATION_INVALID' });
    return value;
  }

  private assertKey(rawKey: string) {
    const key = rawKey?.trim() ?? '';
    if (key !== rawKey || key.length < 8 || key.length > 200 || /[\u0000-\u001f\u007f]/.test(key)) {
      throw new BadRequestException({ code: 'IDEMPOTENCY_KEY_REQUIRED' });
    }
  }

  private hash(value: unknown) {
    return createHash('sha256').update(JSON.stringify(value)).digest('hex');
  }

  private async consumeIdempotency(
    tx: CatalogExecutor,
    scope: string,
    key: string,
    hash: string,
    reference: string,
  ) {
    await tx.$queryRawUnsafe<Array<{ acquired: number }>>(
      'WITH lock_result AS MATERIALIZED (SELECT pg_advisory_xact_lock(hashtextextended($1,0))) SELECT 1 AS acquired FROM lock_result',
      scope + ':' + key,
    );
    const inserted = await tx.$queryRawUnsafe<Array<{ id: string }>>(
      `INSERT INTO idempotency_records(scope,idempotency_key,request_hash,response_reference,expires_at)
       VALUES($1,$2,$3,$4::uuid,clock_timestamp()+INTERVAL '24 hours')
       ON CONFLICT(scope,idempotency_key) DO NOTHING RETURNING id`,
      scope,
      key,
      hash,
      reference,
    );
    if (inserted[0]) return false;
    const old = await tx.$queryRawUnsafe<Array<{ request_hash: string; expired: boolean }>>(
      'SELECT request_hash, expires_at <= clock_timestamp() AS expired FROM idempotency_records WHERE scope=$1 AND idempotency_key=$2',
      scope,
      key,
    );
    if (!old[0] || old[0].expired) throw new ConflictException({ code: 'IDEMPOTENCY_KEY_EXPIRED' });
    if (old[0].request_hash !== hash) throw new ConflictException({ code: 'IDEMPOTENCY_CONFLICT' });
    return true;
  }

  private async loadSnapshot<T>(tx: CatalogExecutor, scope: string, key: string): Promise<T> {
    const rows = await tx.$queryRawUnsafe<Array<{ response_snapshot: unknown | null }>>(
      'SELECT response_snapshot FROM idempotency_records WHERE scope=$1 AND idempotency_key=$2',
      scope,
      key,
    );
    if (!rows[0] || rows[0].response_snapshot === null)
      throw new ConflictException({ code: 'IDEMPOTENCY_RESULT_UNAVAILABLE' });
    return rows[0].response_snapshot as T;
  }

  private async saveSnapshot<T>(
    tx: CatalogExecutor,
    scope: string,
    key: string,
    value: T,
  ): Promise<T> {
    const snapshot = JSON.parse(JSON.stringify(value)) as T;
    const changed = await tx.$executeRawUnsafe(
      'UPDATE idempotency_records SET response_snapshot=$1::jsonb WHERE scope=$2 AND idempotency_key=$3 AND response_snapshot IS NULL',
      JSON.stringify(snapshot),
      scope,
      key,
    );
    if (changed !== 1) throw new ConflictException({ code: 'IDEMPOTENCY_RESULT_UNAVAILABLE' });
    return snapshot;
  }
}
