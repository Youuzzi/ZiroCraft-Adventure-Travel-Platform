import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import { PrismaService } from '@zirocraft/database';
import type { AuditRequestContext } from '../../common/request-context.js';
import { AuditService } from '../identity-access/audit/audit.service.js';
import { TravelProductRevisionCoordinator } from './travel-product-revision.coordinator.js';
import type {
  CreateItineraryVariantDto,
  DeactivateItineraryVariantDto,
  UpdateItineraryVariantDto,
} from './dto/catalog-itinerary.dto.js';

type ItineraryExecutor = Pick<
  PrismaService,
  '$queryRawUnsafe' | '$executeRawUnsafe' | '$executeRaw'
>;
type ProductRow = { id: string; status: string };
type VariantRow = {
  id: string;
  travel_product_id: string;
  price_package_id: string;
  title: string;
  summary: string | null;
  duration_days: number;
  is_active: boolean;
  created_at: string;
  updated_at: string;
};
type DayRow = { id: string; day_number: number; title: string; description: string | null };
type ItemRow = {
  id: string;
  sort_order: number;
  time_label: string | null;
  title: string;
  description: string | null;
};
type NormalizedDay = {
  dayNumber: number;
  title: string;
  description: string | null;
  items: Array<{
    sortOrder: number;
    timeLabel: string | null;
    title: string;
    description: string | null;
  }>;
};

@Injectable()
export class CatalogItineraryService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
    private readonly revisions: TravelProductRevisionCoordinator,
  ) {}

  async list(productId: string, filters: { packageId?: string; isActive?: string }) {
    await this.requireProduct(this.prisma, productId);
    const packageId = filters.packageId?.trim() || null;
    if (
      packageId &&
      !/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(packageId)
    ) {
      throw new BadRequestException({ code: 'ITINERARY_PACKAGE_ID_INVALID' });
    }
    let isActive: boolean | null = null;
    if (filters.isActive !== undefined && filters.isActive !== '') {
      if (filters.isActive !== 'true' && filters.isActive !== 'false') {
        throw new BadRequestException({ code: 'ITINERARY_ACTIVE_FILTER_INVALID' });
      }
      isActive = filters.isActive === 'true';
    }
    const rows = await this.prisma.$queryRawUnsafe<VariantRow[]>(
      `SELECT id, travel_product_id, price_package_id, title, summary, duration_days, is_active,
              to_char(created_at AT TIME ZONE 'UTC','YYYY-MM-DD"T"HH24:MI:SS.US"Z"') AS created_at,
              to_char(updated_at AT TIME ZONE 'UTC','YYYY-MM-DD"T"HH24:MI:SS.US"Z"') AS updated_at
       FROM itinerary_variants
       WHERE travel_product_id = $1::uuid
         AND ($2::uuid IS NULL OR price_package_id = $2::uuid)
         AND ($3::boolean IS NULL OR is_active = $3)
       ORDER BY price_package_id, title, id`,
      productId,
      packageId,
      isActive,
    );
    return Promise.all(rows.map((row) => this.projectVariant(this.prisma, row)));
  }

  async create(
    productId: string,
    input: CreateItineraryVariantDto,
    actor: string,
    ctx: AuditRequestContext,
  ) {
    const data = this.normalize(input);
    return this.prisma.$transaction(async (tx) => {
      const executor = tx as unknown as ItineraryExecutor;
      await this.requireProduct(executor, productId, true);
      await this.requirePackage(executor, productId, input.packageId);
      const id = randomUUID();
      const rows = await tx.$queryRawUnsafe<VariantRow[]>(
        `INSERT INTO itinerary_variants
           (id, travel_product_id, price_package_id, title, summary, duration_days, is_active)
         VALUES ($1::uuid, $2::uuid, $3::uuid, $4, $5, $6, TRUE)
         RETURNING id, travel_product_id, price_package_id, title, summary, duration_days, is_active,
           to_char(created_at AT TIME ZONE 'UTC','YYYY-MM-DD"T"HH24:MI:SS.US"Z"') AS created_at,
           to_char(updated_at AT TIME ZONE 'UTC','YYYY-MM-DD"T"HH24:MI:SS.US"Z"') AS updated_at`,
        id,
        productId,
        input.packageId,
        data.title,
        data.summary,
        data.durationDays,
      );
      if (!rows[0]) throw new ConflictException({ code: 'ITINERARY_CREATE_FAILED' });
      const createdVariantId = rows[0].id;
      await this.insertDays(executor, createdVariantId, data.days);
      const revisionUpdates = await this.revisions.refreshDrafts(
        executor as never,
        [productId],
        actor,
        ctx,
      );
      await this.audit.record(tx, {
        actorType: 'HUMAN',
        actorUserId: actor,
        action: 'CATALOG_ITINERARY_CREATED',
        entityType: 'ITINERARY_VARIANT',
        entityId: createdVariantId,
        outcome: 'SUCCESS',
        requestId: ctx.requestId,
        sourceIp: ctx.sourceIp,
        userAgent: ctx.userAgent,
        metadata: { productId, packageId: input.packageId, durationDays: data.durationDays },
      });
      return { ...(await this.loadVariant(executor, createdVariantId)), revisionUpdates };
    });
  }

  async update(
    variantId: string,
    input: UpdateItineraryVariantDto,
    actor: string,
    ctx: AuditRequestContext,
  ) {
    if (!Number.isFinite(Date.parse(input.expectedUpdatedAt))) {
      throw new BadRequestException({ code: 'EXPECTED_UPDATED_AT_REQUIRED' });
    }
    const data = this.normalize(input);
    return this.prisma.$transaction(async (tx) => {
      const executor = tx as unknown as ItineraryExecutor;
      const owners = await tx.$queryRawUnsafe<Array<{ travel_product_id: string }>>(
        'SELECT travel_product_id FROM itinerary_variants WHERE id = $1::uuid',
        variantId,
      );
      if (!owners[0]) throw new NotFoundException({ code: 'ITINERARY_VARIANT_NOT_FOUND' });
      const productId = owners[0].travel_product_id;
      await this.requireProduct(executor, productId, true);
      const rows = await tx.$queryRawUnsafe<VariantRow[]>(
        `UPDATE itinerary_variants
         SET title = $3, summary = $4, duration_days = $5, updated_at = clock_timestamp()
         WHERE id = $1::uuid AND travel_product_id = $2::uuid AND updated_at = $6::timestamptz
         RETURNING id, travel_product_id, price_package_id, title, summary, duration_days, is_active,
           to_char(created_at AT TIME ZONE 'UTC','YYYY-MM-DD"T"HH24:MI:SS.US"Z"') AS created_at,
           to_char(updated_at AT TIME ZONE 'UTC','YYYY-MM-DD"T"HH24:MI:SS.US"Z"') AS updated_at`,
        variantId,
        productId,
        data.title,
        data.summary,
        data.durationDays,
        input.expectedUpdatedAt,
      );
      if (!rows[0]) throw new ConflictException({ code: 'REVISION_CONFLICT' });
      await this.replaceDays(executor, variantId, data.days);
      const revisionUpdates = await this.revisions.refreshDrafts(
        executor as never,
        [productId],
        actor,
        ctx,
      );
      await this.audit.record(tx, {
        actorType: 'HUMAN',
        actorUserId: actor,
        action: 'CATALOG_ITINERARY_UPDATED',
        entityType: 'ITINERARY_VARIANT',
        entityId: variantId,
        outcome: 'SUCCESS',
        requestId: ctx.requestId,
        sourceIp: ctx.sourceIp,
        userAgent: ctx.userAgent,
        metadata: { productId, durationDays: data.durationDays },
      });
      return { ...(await this.loadVariant(executor, variantId)), revisionUpdates };
    });
  }

  async deactivate(
    variantId: string,
    input: DeactivateItineraryVariantDto,
    actor: string,
    ctx: AuditRequestContext,
  ) {
    const reason = input.reason?.trim() ?? '';
    if (reason.length < 10 || reason.length > 500 || /[\u0000-\u001f\u007f]/.test(reason)) {
      throw new BadRequestException({ code: 'ITINERARY_DEACTIVATION_REASON_INVALID' });
    }
    return this.prisma.$transaction(async (tx) => {
      const executor = tx as unknown as ItineraryExecutor;
      const owners = await tx.$queryRawUnsafe<Array<{ travel_product_id: string }>>(
        'SELECT travel_product_id FROM itinerary_variants WHERE id = $1::uuid',
        variantId,
      );
      if (!owners[0]) throw new NotFoundException({ code: 'ITINERARY_VARIANT_NOT_FOUND' });
      const productId = owners[0].travel_product_id;
      await this.requireProduct(executor, productId, true);
      const lockedVariants = await tx.$queryRawUnsafe<Array<{ id: string; is_active: boolean }>>(
        'SELECT id, is_active FROM itinerary_variants WHERE id = $1::uuid AND travel_product_id = $2::uuid FOR UPDATE',
        variantId,
        productId,
      );
      if (!lockedVariants[0]) throw new NotFoundException({ code: 'ITINERARY_VARIANT_NOT_FOUND' });
      if (!lockedVariants[0].is_active)
        return { ...(await this.loadVariant(executor, variantId)), revisionUpdates: [] };
      const changed = await tx.$queryRawUnsafe<Array<{ id: string }>>(
        `UPDATE itinerary_variants SET is_active = FALSE, updated_at = clock_timestamp()
         WHERE id = $1::uuid AND travel_product_id = $2::uuid AND is_active = TRUE
         RETURNING id`,
        variantId,
        productId,
      );
      if (!changed[0]) throw new ConflictException({ code: 'REVISION_CONFLICT' });
      const revisionUpdates = await this.revisions.refreshDrafts(
        executor as never,
        [productId],
        actor,
        ctx,
      );
      await this.audit.record(tx, {
        actorType: 'HUMAN',
        actorUserId: actor,
        action: 'CATALOG_ITINERARY_DEACTIVATED',
        entityType: 'ITINERARY_VARIANT',
        entityId: variantId,
        outcome: 'SUCCESS',
        requestId: ctx.requestId,
        sourceIp: ctx.sourceIp,
        userAgent: ctx.userAgent,
        reason,
        metadata: { productId },
      });
      return { ...(await this.loadVariant(executor, variantId)), revisionUpdates };
    });
  }

  private async requireProduct(
    tx: ItineraryExecutor,
    productId: string,
    lock = false,
  ): Promise<ProductRow> {
    const rows = await tx.$queryRawUnsafe<ProductRow[]>(
      `SELECT id, status FROM travel_products WHERE id = $1::uuid ${lock ? 'FOR UPDATE' : ''}`,
      productId,
    );
    if (!rows[0]) throw new NotFoundException({ code: 'TRAVEL_PRODUCT_NOT_FOUND' });
    if (rows[0].status === 'ARCHIVED')
      throw new ConflictException({ code: 'TRAVEL_PRODUCT_ARCHIVED' });
    return rows[0];
  }

  private async requirePackage(tx: ItineraryExecutor, productId: string, packageId: string) {
    const rows = await tx.$queryRawUnsafe<Array<{ id: string }>>(
      'SELECT id FROM price_packages WHERE id = $1::uuid AND travel_product_id = $2::uuid',
      packageId,
      productId,
    );
    if (!rows[0]) throw new BadRequestException({ code: 'ITINERARY_INCOMPATIBLE' });
  }

  private normalize(input: CreateItineraryVariantDto | UpdateItineraryVariantDto) {
    const title = typeof input.title === 'string' ? input.title.trim() : '';
    if (
      !title ||
      title.length > 200 ||
      !Number.isSafeInteger(input.durationDays) ||
      input.durationDays < 1 ||
      !Array.isArray(input.days) ||
      input.days.length !== input.durationDays ||
      input.days.length > 100
    ) {
      throw new BadRequestException({ code: 'ITINERARY_CONTENT_INVALID' });
    }
    const days = input.days
      .map((day) => {
        const dayTitle = typeof day.title === 'string' ? day.title.trim() : '';
        if (
          !dayTitle ||
          dayTitle.length > 200 ||
          !Number.isSafeInteger(day.dayNumber) ||
          !Array.isArray(day.items) ||
          day.items.length > 100
        ) {
          throw new BadRequestException({ code: 'ITINERARY_DAY_INVALID' });
        }
        const items = day.items.map((item) => {
          const itemTitle = typeof item.title === 'string' ? item.title.trim() : '';
          const timeLabel = item.timeLabel == null ? null : item.timeLabel.trim();
          const description = item.description == null ? null : item.description.trim();
          if (
            !itemTitle ||
            itemTitle.length > 200 ||
            !Number.isSafeInteger(item.sortOrder) ||
            item.sortOrder < 0 ||
            item.sortOrder > 2147483647 ||
            (timeLabel !== null && timeLabel.length > 80)
          ) {
            throw new BadRequestException({ code: 'ITINERARY_ITEM_INVALID' });
          }
          return {
            sortOrder: item.sortOrder,
            timeLabel: timeLabel || null,
            title: itemTitle,
            description: description || null,
          };
        });
        const description = day.description == null ? null : day.description.trim();
        return {
          dayNumber: day.dayNumber,
          title: dayTitle,
          description: description || null,
          items,
        };
      })
      .sort((a, b) => a.dayNumber - b.dayNumber);
    if (days.some((day, index) => day.dayNumber !== index + 1)) {
      throw new BadRequestException({ code: 'ITINERARY_DAY_SEQUENCE_INVALID' });
    }
    const summary = input.summary == null ? null : input.summary.trim();
    return { title, summary: summary || null, durationDays: input.durationDays, days };
  }

  private async insertDays(tx: ItineraryExecutor, variantId: string, days: NormalizedDay[]) {
    for (const day of days) {
      const rows = await tx.$queryRawUnsafe<Array<{ id: string }>>(
        `INSERT INTO itinerary_days (id, itinerary_variant_id, day_number, title, description)
         VALUES ($1::uuid, $2::uuid, $3, $4, $5) RETURNING id`,
        randomUUID(),
        variantId,
        day.dayNumber,
        day.title,
        day.description,
      );
      if (!rows[0]) throw new ConflictException({ code: 'ITINERARY_DAY_SAVE_FAILED' });
      for (const item of day.items) {
        await tx.$executeRawUnsafe(
          `INSERT INTO itinerary_items (id, itinerary_day_id, sort_order, time_label, title, description)
           VALUES ($1::uuid, $2::uuid, $3, $4, $5, $6)`,
          randomUUID(),
          rows[0].id,
          item.sortOrder,
          item.timeLabel,
          item.title,
          item.description,
        );
      }
    }
  }

  private async replaceDays(tx: ItineraryExecutor, variantId: string, days: NormalizedDay[]) {
    await tx.$executeRawUnsafe(
      'DELETE FROM itinerary_items WHERE itinerary_day_id IN (SELECT id FROM itinerary_days WHERE itinerary_variant_id = $1::uuid)',
      variantId,
    );
    await tx.$executeRawUnsafe(
      'DELETE FROM itinerary_days WHERE itinerary_variant_id = $1::uuid',
      variantId,
    );
    await this.insertDays(tx, variantId, days);
  }

  private async loadVariant(tx: ItineraryExecutor, variantId: string) {
    const rows = await tx.$queryRawUnsafe<VariantRow[]>(
      `SELECT id, travel_product_id, price_package_id, title, summary, duration_days, is_active,
              to_char(created_at AT TIME ZONE 'UTC','YYYY-MM-DD"T"HH24:MI:SS.US"Z"') AS created_at,
              to_char(updated_at AT TIME ZONE 'UTC','YYYY-MM-DD"T"HH24:MI:SS.US"Z"') AS updated_at
       FROM itinerary_variants WHERE id = $1::uuid`,
      variantId,
    );
    if (!rows[0]) throw new NotFoundException({ code: 'ITINERARY_VARIANT_NOT_FOUND' });
    return this.projectVariant(tx, rows[0]);
  }

  private async projectVariant(tx: ItineraryExecutor, row: VariantRow) {
    const days = await tx.$queryRawUnsafe<DayRow[]>(
      `SELECT id, day_number, title, description FROM itinerary_days
       WHERE itinerary_variant_id = $1::uuid ORDER BY day_number, id`,
      row.id,
    );
    const projectedDays = await Promise.all(
      days.map(async (day) => {
        const items = await tx.$queryRawUnsafe<ItemRow[]>(
          `SELECT id, sort_order, time_label, title, description FROM itinerary_items
         WHERE itinerary_day_id = $1::uuid ORDER BY sort_order, id`,
          day.id,
        );
        return {
          id: day.id,
          dayNumber: day.day_number,
          title: day.title,
          description: day.description,
          items: items.map((item) => ({
            id: item.id,
            sortOrder: item.sort_order,
            timeLabel: item.time_label,
            title: item.title,
            description: item.description,
          })),
        };
      }),
    );
    return {
      id: row.id,
      travelProductId: row.travel_product_id,
      packageId: row.price_package_id,
      title: row.title,
      summary: row.summary,
      durationDays: row.duration_days,
      isActive: row.is_active,
      createdAt: row.created_at,
      updatedAt: row.updated_at,
      days: projectedDays,
    };
  }
}
