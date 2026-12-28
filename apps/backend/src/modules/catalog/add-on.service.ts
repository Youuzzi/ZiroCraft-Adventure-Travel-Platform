import {
  Injectable,
  BadRequestException,
  ConflictException,
  NotFoundException,
} from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import { PrismaService } from '@zirocraft/database';
import type { AuditRequestContext } from '../../common/request-context.js';
import { AuditService } from '../identity-access/audit/audit.service.js';
import { TravelProductRevisionCoordinator } from './travel-product-revision.coordinator.js';
import { CatalogPricingBase } from './pricing.base.js';
import type { PricingExecutor, EligibilityRow, AddOnRow, ProductAddOnRow } from './pricing.base.js';
import type {
  CreateAddOnDto,
  ReplaceProductAddOnsDto,
  ReplaceProductAddOnEligibilityDto,
  UpdateAddOnDto,
} from './dto/pricing.dto.js';

@Injectable()
export class AddOnPricingService extends CatalogPricingBase {
  constructor(
    prisma: PrismaService,
    audit: AuditService,
    revisions?: TravelProductRevisionCoordinator,
  ) {
    super(prisma, audit, revisions);
  }

  async listAddOns(filters: { isActive?: boolean; search?: string }) {
    const rows = await this.prisma.$queryRawUnsafe<AddOnRow[]>(
      `SELECT id, code, name, description, pricing_unit, base_amount::text AS base_amount,
              trim(currency) AS currency, is_active,
              to_char(created_at AT TIME ZONE 'UTC','YYYY-MM-DD"T"HH24:MI:SS.US"Z"') AS created_at,
              to_char(updated_at AT TIME ZONE 'UTC','YYYY-MM-DD"T"HH24:MI:SS.US"Z"') AS updated_at
       FROM add_ons
       WHERE ($1::boolean IS NULL OR is_active = $1)
         AND ($2::text IS NULL OR code ILIKE '%' || $2 || '%' OR name ILIKE '%' || $2 || '%')
       ORDER BY name, id`,
      filters.isActive ?? null,
      filters.search?.trim() || null,
    );
    return rows.map((row) => this.addOnProjection(row));
  }

  async createAddOn(input: CreateAddOnDto, actor: string, key: string, ctx: AuditRequestContext) {
    this.assertIdempotencyKey(key);
    const data = this.normalizeAddOnInput(input);
    const id = randomUUID();
    const scope = `pricing.add_on.create:${actor}`;
    const requestHash = this.hash(data);
    try {
      return await this.prisma.$transaction(async (tx) => {
        const executor = tx as unknown as PricingExecutor;
        if (await this.consumeIdempotency(executor, scope, key, requestHash, id)) {
          return this.loadSnapshot(executor, scope, key);
        }
        const rows = await tx.$queryRawUnsafe<AddOnRow[]>(
          `INSERT INTO add_ons (id, code, name, description, pricing_unit, base_amount, currency, is_active)
           VALUES ($1::uuid, $2, $3, $4, $5, $6::numeric, $7, TRUE)
           RETURNING id, code, name, description, pricing_unit, base_amount::text AS base_amount,
             trim(currency) AS currency, is_active,
             to_char(created_at AT TIME ZONE 'UTC','YYYY-MM-DD"T"HH24:MI:SS.US"Z"') AS created_at,
             to_char(updated_at AT TIME ZONE 'UTC','YYYY-MM-DD"T"HH24:MI:SS.US"Z"') AS updated_at`,
          id,
          data.code,
          data.name,
          data.description,
          data.pricingUnit,
          data.baseAmount,
          data.currency,
        );
        if (!rows[0]) throw new ConflictException({ code: 'ADD_ON_CREATE_FAILED' });
        const result = this.addOnProjection(rows[0]);

        await this.audit.record(tx, {
          actorType: 'HUMAN',
          actorUserId: actor,
          action: 'PRICING_ADD_ON_CREATED',
          entityType: 'ADD_ON',
          entityId: id,
          outcome: 'SUCCESS',
          requestId: ctx.requestId,
          sourceIp: ctx.sourceIp,
          userAgent: ctx.userAgent,
          metadata: { code: data.code, pricingUnit: data.pricingUnit },
        });
        return this.saveSnapshot(executor, scope, key, result);
      });
    } catch (error) {
      this.mapCatalogWriteError(error, 'ADD_ON');
    }
  }

  async updateAddOn(id: string, input: UpdateAddOnDto, actor: string, ctx: AuditRequestContext) {
    if (!Number.isFinite(Date.parse(input.expectedUpdatedAt))) {
      throw new BadRequestException({ code: 'EXPECTED_UPDATED_AT_REQUIRED' });
    }
    const data = this.normalizeAddOnInput(input);
    try {
      return await this.prisma.$transaction(async (tx) => {
        const rows = await tx.$queryRawUnsafe<AddOnRow[]>(
          `UPDATE add_ons
           SET name = $2, description = $3, pricing_unit = $4, base_amount = $5::numeric,
               currency = $6, is_active = $7, updated_at = clock_timestamp()
           WHERE id = $1::uuid AND updated_at = $8::timestamptz
           RETURNING id, code, name, description, pricing_unit, base_amount::text AS base_amount,
             trim(currency) AS currency, is_active,
             to_char(created_at AT TIME ZONE 'UTC','YYYY-MM-DD"T"HH24:MI:SS.US"Z"') AS created_at,
             to_char(updated_at AT TIME ZONE 'UTC','YYYY-MM-DD"T"HH24:MI:SS.US"Z"') AS updated_at`,
          id,
          data.name,
          data.description,
          data.pricingUnit,
          data.baseAmount,
          data.currency,
          input.isActive,
          input.expectedUpdatedAt,
        );
        if (!rows[0]) {
          const exists = await tx.$queryRawUnsafe<Array<{ id: string }>>(
            'SELECT id FROM add_ons WHERE id = $1::uuid',
            id,
          );
          if (!exists[0]) throw new NotFoundException({ code: 'ADD_ON_NOT_FOUND' });
          throw new ConflictException({ code: 'REVISION_CONFLICT' });
        }
        const result = this.addOnProjection(rows[0]);
        const revisionUpdates = await this.refreshAddOnDrafts(
          tx as unknown as PricingExecutor,
          id,
          actor,
          ctx,
        );
        await this.audit.record(tx, {
          actorType: 'HUMAN',
          actorUserId: actor,
          action: 'PRICING_ADD_ON_UPDATED',
          entityType: 'ADD_ON',
          entityId: id,
          outcome: 'SUCCESS',
          requestId: ctx.requestId,
          sourceIp: ctx.sourceIp,
          userAgent: ctx.userAgent,
          metadata: { pricingUnit: result.pricingUnit, isActive: result.isActive },
        });
        return { ...result, revisionUpdates };
      });
    } catch (error) {
      this.mapCatalogWriteError(error, 'ADD_ON');
    }
  }

  async listProductAddOns(productId: string) {
    await this.requireProduct(this.prisma, productId);
    const rows = await this.prisma.$queryRawUnsafe<ProductAddOnRow[]>(
      `SELECT pa.id, pa.travel_product_id, pa.add_on_id, a.code, a.name, a.pricing_unit,
              a.base_amount::text AS base_amount, trim(a.currency) AS currency, a.is_active,
              pa.is_available, pa.min_quantity, pa.max_quantity, (pa.price_override IS NOT NULL) AS has_legacy_price_override
       FROM product_add_ons pa JOIN add_ons a ON a.id = pa.add_on_id
       WHERE pa.travel_product_id = $1::uuid ORDER BY a.name, a.id`,
      productId,
    );
    return rows.map((row) => this.productAddOnProjection(row));
  }

  async replaceProductAddOns(
    productId: string,
    input: ReplaceProductAddOnsDto,
    actor: string,
    ctx: AuditRequestContext,
  ) {
    const items = this.normalizeProductAddOnItems(input.items);
    try {
      return await this.prisma.$transaction(async (tx) => {
        await this.requireProduct(tx as unknown as PricingExecutor, productId, true);
        await tx.$executeRawUnsafe(
          'UPDATE product_add_ons SET is_available = FALSE WHERE travel_product_id = $1::uuid',
          productId,
        );
        for (const item of items) {
          const addOn = await tx.$queryRawUnsafe<Array<{ id: string }>>(
            'SELECT id FROM add_ons WHERE id = $1::uuid',
            item.addOnId,
          );
          if (!addOn[0]) throw new BadRequestException({ code: 'ADD_ON_NOT_FOUND' });
          await tx.$executeRawUnsafe(
            `INSERT INTO product_add_ons
             (id, travel_product_id, add_on_id, price_override, is_available, min_quantity, max_quantity)
           VALUES ($1::uuid, $2::uuid, $3::uuid, NULL, $4, $5, $6)
           ON CONFLICT (travel_product_id, add_on_id)
           DO UPDATE SET is_available = EXCLUDED.is_available,
                         min_quantity = EXCLUDED.min_quantity,
                         max_quantity = EXCLUDED.max_quantity`,
            randomUUID(),
            productId,
            item.addOnId,
            item.isAvailable,
            item.minQuantity,
            item.maxQuantity ?? null,
          );
        }
        const rows = await tx.$queryRawUnsafe<ProductAddOnRow[]>(
          `SELECT pa.id, pa.travel_product_id, pa.add_on_id, a.code, a.name, a.pricing_unit,
                a.base_amount::text AS base_amount, trim(a.currency) AS currency, a.is_active,
                pa.is_available, pa.min_quantity, pa.max_quantity, (pa.price_override IS NOT NULL) AS has_legacy_price_override
         FROM product_add_ons pa JOIN add_ons a ON a.id = pa.add_on_id
         WHERE pa.travel_product_id = $1::uuid ORDER BY a.name, a.id`,
          productId,
        );
        const revisionUpdates = await this.refreshProductDraft(
          tx as unknown as PricingExecutor,
          productId,
          actor,
          ctx,
        );
        await this.audit.record(tx, {
          actorType: 'HUMAN',
          actorUserId: actor,
          action: 'CATALOG_PRODUCT_ADD_ONS_REPLACED',
          entityType: 'TRAVEL_PRODUCT',
          entityId: productId,
          outcome: 'SUCCESS',
          requestId: ctx.requestId,
          sourceIp: ctx.sourceIp,
          userAgent: ctx.userAgent,
          metadata: { addOnCount: items.length },
        });
        return { items: rows.map((row) => this.productAddOnProjection(row)), revisionUpdates };
      });
    } catch (error) {
      this.mapCatalogWriteError(error, 'ADD_ON');
    }
  }

  async listProductAddOnEligibility(productId: string, productAddOnId: string) {
    await this.requireProductAddOn(this.prisma, productId, productAddOnId);
    const rows = await this.prisma.$queryRawUnsafe<EligibilityRow[]>(
      `SELECT e.id, e.product_add_on_id, e.travel_product_id, e.price_package_id,
              p.code AS package_code, e.departure_id, d.departure_reference, e.is_available,
              to_char(e.created_at AT TIME ZONE 'UTC','YYYY-MM-DD"T"HH24:MI:SS.US"Z"') AS created_at,
              to_char(e.updated_at AT TIME ZONE 'UTC','YYYY-MM-DD"T"HH24:MI:SS.US"Z"') AS updated_at
       FROM product_add_on_eligibilities e
       JOIN price_packages p ON p.id = e.price_package_id
       JOIN departures d ON d.id = e.departure_id
       WHERE e.travel_product_id = $1::uuid AND e.product_add_on_id = $2::uuid
       ORDER BY p.code, d.starts_at, e.id`,
      productId,
      productAddOnId,
    );
    return rows.map((row) => this.eligibilityProjection(row));
  }

  async replaceProductAddOnEligibility(
    productId: string,
    productAddOnId: string,
    input: ReplaceProductAddOnEligibilityDto,
    actor: string,
    ctx: AuditRequestContext,
  ) {
    const items = this.normalizeEligibilityItems(input.items);
    try {
      return await this.prisma.$transaction(async (tx) => {
        await this.requireProductAddOn(
          tx as unknown as PricingExecutor,
          productId,
          productAddOnId,
          true,
        );
        await tx.$executeRawUnsafe(
          `UPDATE product_add_on_eligibilities
         SET is_available = FALSE, updated_at = clock_timestamp()
         WHERE travel_product_id = $1::uuid AND product_add_on_id = $2::uuid`,
          productId,
          productAddOnId,
        );
        for (const item of items) {
          const compatible = await tx.$queryRawUnsafe<Array<{ id: string }>>(
            `SELECT p.id
           FROM price_packages p
           JOIN departures d ON d.travel_product_id = p.travel_product_id
           WHERE p.id = $1::uuid AND d.id = $2::uuid AND p.travel_product_id = $3::uuid`,
            item.pricePackageId,
            item.departureId,
            productId,
          );
          if (!compatible[0])
            throw new BadRequestException({ code: 'ADD_ON_ELIGIBILITY_PRODUCT_MISMATCH' });
          await tx.$executeRawUnsafe(
            `INSERT INTO product_add_on_eligibilities
             (id, product_add_on_id, travel_product_id, price_package_id, departure_id, is_available)
           VALUES ($1::uuid, $2::uuid, $3::uuid, $4::uuid, $5::uuid, $6)
           ON CONFLICT (product_add_on_id, price_package_id, departure_id)
           DO UPDATE SET is_available = EXCLUDED.is_available, updated_at = clock_timestamp()`,
            randomUUID(),
            productAddOnId,
            productId,
            item.pricePackageId,
            item.departureId,
            item.isAvailable,
          );
        }
        const rows = await tx.$queryRawUnsafe<EligibilityRow[]>(
          `SELECT e.id, e.product_add_on_id, e.travel_product_id, e.price_package_id,
                p.code AS package_code, e.departure_id, d.departure_reference, e.is_available,
                to_char(e.created_at AT TIME ZONE 'UTC','YYYY-MM-DD"T"HH24:MI:SS.US"Z"') AS created_at,
                to_char(e.updated_at AT TIME ZONE 'UTC','YYYY-MM-DD"T"HH24:MI:SS.US"Z"') AS updated_at
         FROM product_add_on_eligibilities e
         JOIN price_packages p ON p.id = e.price_package_id
         JOIN departures d ON d.id = e.departure_id
         WHERE e.travel_product_id = $1::uuid AND e.product_add_on_id = $2::uuid
         ORDER BY p.code, d.starts_at, e.id`,
          productId,
          productAddOnId,
        );
        const revisionUpdates = await this.refreshProductDraft(
          tx as unknown as PricingExecutor,
          productId,
          actor,
          ctx,
        );
        await this.audit.record(tx, {
          actorType: 'HUMAN',
          actorUserId: actor,
          action: 'CATALOG_PRODUCT_ADD_ON_ELIGIBILITY_REPLACED',
          entityType: 'PRODUCT_ADD_ON',
          entityId: productAddOnId,
          outcome: 'SUCCESS',
          requestId: ctx.requestId,
          sourceIp: ctx.sourceIp,
          userAgent: ctx.userAgent,
          metadata: { productId, eligiblePairCount: items.length },
        });
        return { items: rows.map((row) => this.eligibilityProjection(row)), revisionUpdates };
      });
    } catch (error) {
      this.mapCatalogWriteError(error, 'ADD_ON');
    }
  }

  private normalizeAddOnInput(input: CreateAddOnDto | UpdateAddOnDto) {
    if (
      !/^(0|[1-9][0-9]{0,11})$/.test(input.baseAmount) ||
      input.currency !== 'IDR' ||
      !['PER_PARTICIPANT', 'PER_BOOKING', 'PER_UNIT', 'PER_GUIDE'].includes(input.pricingUnit)
    ) {
      throw new BadRequestException({ code: 'ADD_ON_CONFIGURATION_INVALID' });
    }
    return {
      code: 'code' in input ? input.code : undefined,
      name: input.name,
      description: input.description ?? null,
      pricingUnit: input.pricingUnit,
      baseAmount: input.baseAmount,
      currency: input.currency,
    };
  }

  private normalizeProductAddOnItems(items: ReplaceProductAddOnsDto['items']) {
    if (!Array.isArray(items) || items.length > 100)
      throw new BadRequestException({ code: 'PRODUCT_ADD_ON_INVALID' });
    const seen = new Set<string>();
    return items.map((item) => {
      if (
        !item ||
        !item.addOnId ||
        typeof item.isAvailable !== 'boolean' ||
        !Number.isSafeInteger(item.minQuantity) ||
        item.minQuantity < 0 ||
        (item.maxQuantity !== undefined &&
          item.maxQuantity !== null &&
          (!Number.isSafeInteger(item.maxQuantity) || item.maxQuantity < item.minQuantity)) ||
        seen.has(item.addOnId)
      ) {
        throw new BadRequestException({ code: 'PRODUCT_ADD_ON_INVALID' });
      }
      seen.add(item.addOnId);
      return item;
    });
  }

  private normalizeEligibilityItems(items: ReplaceProductAddOnEligibilityDto['items']) {
    if (!Array.isArray(items) || items.length > 100)
      throw new BadRequestException({ code: 'ADD_ON_ELIGIBILITY_INVALID' });
    const seen = new Set<string>();
    return items.map((item) => {
      const key = item.pricePackageId + ':' + item.departureId;
      if (
        !item.pricePackageId ||
        !item.departureId ||
        typeof item.isAvailable !== 'boolean' ||
        seen.has(key)
      ) {
        throw new BadRequestException({ code: 'ADD_ON_ELIGIBILITY_INVALID' });
      }
      seen.add(key);
      return item;
    });
  }

  private addOnProjection(row: AddOnRow) {
    return {
      id: row.id,
      code: row.code,
      name: row.name,
      description: row.description,
      pricingUnit: row.pricing_unit,
      baseAmount: row.base_amount,
      currency: row.currency.trim(),
      isActive: row.is_active,
      createdAt: row.created_at,
      updatedAt: row.updated_at,
    };
  }

  private productAddOnProjection(row: ProductAddOnRow) {
    return {
      id: row.id,
      travelProductId: row.travel_product_id,
      addOnId: row.add_on_id,
      code: row.code,
      name: row.name,
      pricingUnit: row.pricing_unit,
      baseAmount: row.base_amount,
      currency: row.currency.trim(),
      addOnIsActive: row.is_active,
      isAvailable: row.is_available,
      minQuantity: row.min_quantity,
      maxQuantity: row.max_quantity,
      hasLegacyPriceOverride: row.has_legacy_price_override,
    };
  }

  private eligibilityProjection(row: EligibilityRow) {
    return {
      id: row.id,
      productAddOnId: row.product_add_on_id,
      travelProductId: row.travel_product_id,
      pricePackageId: row.price_package_id,
      packageCode: row.package_code,
      departureId: row.departure_id,
      departureReference: row.departure_reference,
      isAvailable: row.is_available,
      createdAt: row.created_at,
      updatedAt: row.updated_at,
    };
  }
}
