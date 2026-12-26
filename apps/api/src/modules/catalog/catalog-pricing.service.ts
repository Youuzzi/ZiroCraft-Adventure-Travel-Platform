import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { createHash, randomUUID } from 'node:crypto';
import { PrismaService } from '@zirocraft/database';
import type { AuditRequestContext } from '../../common/request-context.js';
import { AuditService } from '../identity-access/audit/audit.service.js';
import { TravelProductRevisionCoordinator } from './travel-product-revision.coordinator.js';
import type {
  CreateAddOnDto, CreateMeetingPointDto, CreatePricePackageDto, CreatePricePackageTierDto,
  ReplacePackageExclusionsDto, ReplacePackageInclusionsDto, ReplacePackageMeetingPointPricesDto, ReplaceProductAddOnsDto, ReplaceProductAddOnEligibilityDto,
  UpdateAddOnDto, UpdateMeetingPointDto, UpdatePricePackageDto, UpdatePricePackageTierDto,
} from './dto/catalog-pricing.dto.js';

type PricingExecutor = Pick<PrismaService, '$queryRawUnsafe' | '$executeRawUnsafe'>;

type PackageRow = { id: string; travel_product_id: string; currency: string; updated_at: string };
type ProductRow = { id: string; status: string };
type PackageSummaryRow = {
  id: string; travel_product_id: string; code: string; name: string; description: string | null;
  terms: string | null; pricing_mode: string; pricing_unit: string; min_participants: number;
  max_participants: number | null; base_amount: string; currency: string; is_public: boolean;
  is_active: boolean; valid_from: string; valid_until: string | null; created_at: string; updated_at: string;
};
type TierRow = {
  id: string; price_package_id: string; min_participants: number; max_participants: number | null;
  base_amount: string; currency: string; created_at: string; updated_at: string;
};
type EligibilityRow = {
  id: string; product_add_on_id: string; travel_product_id: string; price_package_id: string;
  package_code: string; departure_id: string; departure_reference: string; is_available: boolean;
  created_at: string; updated_at: string;
};
type MeetingPointRow = {
  id: string; code: string; name: string; description: string | null; address: string;
  latitude: string | null; longitude: string | null; map_url: string | null;
  meeting_instructions: string | null; is_active: boolean; created_at: string; updated_at: string;
};
type AddOnRow = {
  id: string; code: string; name: string; description: string | null; pricing_unit: string;
  base_amount: string; currency: string; is_active: boolean; created_at: string; updated_at: string;
};
type ProductAddOnRow = {
  id: string; travel_product_id: string; add_on_id: string; code: string; name: string;
  pricing_unit: string; base_amount: string; currency: string; is_active: boolean;
  is_available: boolean; min_quantity: number; max_quantity: number | null;
  has_legacy_price_override: boolean;
};
type PackageInclusionRow = {
  id: string; price_package_id: string; title: string; description: string | null;
  sort_order: number; is_active: boolean; created_at: string; updated_at: string;
};
type PackageExclusionRow = {
  id: string; price_package_id: string; title: string; description: string | null;
  sort_order: number; is_active: boolean; created_at: string; updated_at: string;
};
type PackageMeetingPointPriceRow = {
  id: string; price_package_id: string; meeting_point_id: string; code: string; name: string;
  address: string; amount: string; currency: string; is_active: boolean;
};


@Injectable()
export class CatalogPricingService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
    private readonly revisions?: TravelProductRevisionCoordinator,
  ) {}

  async listMeetingPoints(filters: { isActive?: boolean; search?: string }) {
    const rows = await this.prisma.$queryRawUnsafe<MeetingPointRow[]>(
      `SELECT id, code, name, description, address, latitude::text AS latitude,
              longitude::text AS longitude, map_url, meeting_instructions, is_active,
              to_char(created_at AT TIME ZONE 'UTC','YYYY-MM-DD"T"HH24:MI:SS.US"Z"') AS created_at,
              to_char(updated_at AT TIME ZONE 'UTC','YYYY-MM-DD"T"HH24:MI:SS.US"Z"') AS updated_at
       FROM meeting_points
       WHERE ($1::boolean IS NULL OR is_active = $1)
         AND ($2::text IS NULL OR code ILIKE '%' || $2 || '%' OR name ILIKE '%' || $2 || '%')
       ORDER BY name, id`,
      filters.isActive ?? null, filters.search?.trim() || null,
    );
    return rows.map(row => this.meetingPointProjection(row));
  }

  async createMeetingPoint(input: CreateMeetingPointDto, actor: string, key: string, ctx: AuditRequestContext) {
    this.assertIdempotencyKey(key);
    const data = this.normalizeMeetingPointInput(input);
    const id = randomUUID();
    const scope = `pricing.meeting_point.create:${actor}`;
    const requestHash = this.hash(data);
    try {
      return await this.prisma.$transaction(async tx => {
        const executor = tx as unknown as PricingExecutor;
        if (await this.consumeIdempotency(executor, scope, key, requestHash, id)) {
          return this.loadSnapshot(executor, scope, key);
        }
        const rows = await tx.$queryRawUnsafe<MeetingPointRow[]>(
          `INSERT INTO meeting_points
             (id, code, name, description, address, latitude, longitude, map_url, meeting_instructions, is_active)
           VALUES ($1::uuid, $2, $3, $4, $5, $6::numeric, $7::numeric, $8, $9, TRUE)
           RETURNING id, code, name, description, address, latitude::text AS latitude,
             longitude::text AS longitude, map_url, meeting_instructions, is_active,
             to_char(created_at AT TIME ZONE 'UTC','YYYY-MM-DD"T"HH24:MI:SS.US"Z"') AS created_at,
             to_char(updated_at AT TIME ZONE 'UTC','YYYY-MM-DD"T"HH24:MI:SS.US"Z"') AS updated_at`,
          id, data.code, data.name, data.description, data.address, data.latitude,
          data.longitude, data.mapUrl, data.meetingInstructions,
        );
        if (!rows[0]) throw new ConflictException({ code: 'MEETING_POINT_CREATE_FAILED' });
        const result = this.meetingPointProjection(rows[0]);
        
        await this.audit.record(tx, {
          actorType: 'HUMAN', actorUserId: actor, action: 'PRICING_MEETING_POINT_CREATED',
          entityType: 'MEETING_POINT', entityId: id, outcome: 'SUCCESS',
          requestId: ctx.requestId, sourceIp: ctx.sourceIp, userAgent: ctx.userAgent,
          metadata: { code: data.code },
        });
        return this.saveSnapshot(executor, scope, key, { ...result, revisionUpdates: [] });
      });
    } catch (error) {
      this.mapCatalogWriteError(error, 'MEETING_POINT');
    }
  }

  async updateMeetingPoint(id: string, input: UpdateMeetingPointDto, actor: string, ctx: AuditRequestContext) {
    if (!Number.isFinite(Date.parse(input.expectedUpdatedAt))) {
      throw new BadRequestException({ code: 'EXPECTED_UPDATED_AT_REQUIRED' });
    }
    const data = this.normalizeMeetingPointInput({ ...input, code: 'UPDATE' });
    try {
      return await this.prisma.$transaction(async tx => {
        const rows = await tx.$queryRawUnsafe<MeetingPointRow[]>(
          `UPDATE meeting_points
           SET name = $2, description = $3, address = $4, latitude = $5::numeric,
               longitude = $6::numeric, map_url = $7, meeting_instructions = $8,
               is_active = $9, updated_at = clock_timestamp()
           WHERE id = $1::uuid AND updated_at = $10::timestamptz
           RETURNING id, code, name, description, address, latitude::text AS latitude,
             longitude::text AS longitude, map_url, meeting_instructions, is_active,
             to_char(created_at AT TIME ZONE 'UTC','YYYY-MM-DD"T"HH24:MI:SS.US"Z"') AS created_at,
             to_char(updated_at AT TIME ZONE 'UTC','YYYY-MM-DD"T"HH24:MI:SS.US"Z"') AS updated_at`,
          id, data.name, data.description, data.address, data.latitude, data.longitude,
          data.mapUrl, data.meetingInstructions, input.isActive, input.expectedUpdatedAt,
        );
        if (!rows[0]) {
          const exists = await tx.$queryRawUnsafe<Array<{ id: string }>>('SELECT id FROM meeting_points WHERE id = $1::uuid', id);
          if (!exists[0]) throw new NotFoundException({ code: 'MEETING_POINT_NOT_FOUND' });
          throw new ConflictException({ code: 'REVISION_CONFLICT' });
        }
        const result = this.meetingPointProjection(rows[0]);
        const revisionUpdates = await this.refreshMeetingPointDrafts(tx as unknown as PricingExecutor, id, actor, ctx);
        await this.audit.record(tx, {
          actorType: 'HUMAN', actorUserId: actor, action: 'PRICING_MEETING_POINT_UPDATED',
          entityType: 'MEETING_POINT', entityId: id, outcome: 'SUCCESS',
          requestId: ctx.requestId, sourceIp: ctx.sourceIp, userAgent: ctx.userAgent,
          metadata: { isActive: result.isActive },
        });
        return { ...result, revisionUpdates };
      });
    } catch (error) {
      this.mapCatalogWriteError(error, 'MEETING_POINT');
    }
  }

  async listPackageMeetingPointPrices(packageId: string) {
    await this.requirePackage(this.prisma, packageId);
    const rows = await this.prisma.$queryRawUnsafe<PackageMeetingPointPriceRow[]>(
      `SELECT pmp.id, pmp.price_package_id, pmp.meeting_point_id,
              mp.code, mp.name, mp.address, pmp.amount::text AS amount,
              trim(pmp.currency) AS currency, mp.is_active
       FROM package_meeting_point_prices pmp
       JOIN meeting_points mp ON mp.id = pmp.meeting_point_id
       WHERE pmp.price_package_id = $1::uuid
       ORDER BY mp.name, mp.id`,
      packageId,
    );
    return rows.map(row => this.packageMeetingPointProjection(row));
  }

  async replacePackageMeetingPointPrices(
    packageId: string, input: ReplacePackageMeetingPointPricesDto, actor: string, ctx: AuditRequestContext,
  ) {
    const items = this.normalizePackageMeetingPointItems(input.items);
    try {
      return await this.prisma.$transaction(async tx => {
      const pkg = await this.requirePackage(tx as unknown as PricingExecutor, packageId, true);
      for (const item of items) {
        if (item.currency !== pkg.currency) throw new BadRequestException({ code: 'CURRENCY_MISMATCH' });
        const meetingPoint = await tx.$queryRawUnsafe<Array<{ id: string }>>(
          'SELECT id FROM meeting_points WHERE id = $1::uuid AND is_active = TRUE',
          item.meetingPointId,
        );
        if (!meetingPoint[0]) throw new BadRequestException({ code: 'MEETING_POINT_NOT_AVAILABLE' });
      }
      if (items.length === 0) {
        await tx.$executeRawUnsafe('DELETE FROM package_meeting_point_prices WHERE price_package_id = $1::uuid', packageId);
      } else {
        await tx.$executeRawUnsafe(
          'DELETE FROM package_meeting_point_prices WHERE price_package_id = $1::uuid AND NOT (meeting_point_id = ANY($2::uuid[]))',
          packageId, items.map(item => item.meetingPointId),
        );
      }
      for (const item of items) {
        await tx.$executeRawUnsafe(
          `INSERT INTO package_meeting_point_prices (id, price_package_id, meeting_point_id, amount, currency)
           VALUES ($1::uuid, $2::uuid, $3::uuid, $4::numeric, $5)
           ON CONFLICT (price_package_id, meeting_point_id)
           DO UPDATE SET amount = EXCLUDED.amount, currency = EXCLUDED.currency`,
          randomUUID(), packageId, item.meetingPointId, item.additionalFeePerParticipant, item.currency,
        );
      }
      const rows = await tx.$queryRawUnsafe<PackageMeetingPointPriceRow[]>(
        `SELECT pmp.id, pmp.price_package_id, pmp.meeting_point_id,
                mp.code, mp.name, mp.address, pmp.amount::text AS amount,
                trim(pmp.currency) AS currency, mp.is_active
         FROM package_meeting_point_prices pmp
         JOIN meeting_points mp ON mp.id = pmp.meeting_point_id
         WHERE pmp.price_package_id = $1::uuid
         ORDER BY mp.name, mp.id`,
        packageId,
      );
      const revisionUpdates = await this.refreshProductDraft(tx as unknown as PricingExecutor, pkg.travel_product_id, actor, ctx);
      await this.audit.record(tx, {
        actorType: 'HUMAN', actorUserId: actor, action: 'PRICING_PACKAGE_MEETING_POINTS_REPLACED',
        entityType: 'PRICE_PACKAGE', entityId: packageId, outcome: 'SUCCESS',
        requestId: ctx.requestId, sourceIp: ctx.sourceIp, userAgent: ctx.userAgent,
        metadata: { meetingPointCount: items.length },
      });
      return { items: rows.map(row => this.packageMeetingPointProjection(row)), revisionUpdates };
      });
    } catch (error) {
      this.mapCatalogWriteError(error, 'MEETING_POINT');
    }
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
      filters.isActive ?? null, filters.search?.trim() || null,
    );
    return rows.map(row => this.addOnProjection(row));
  }

  async createAddOn(input: CreateAddOnDto, actor: string, key: string, ctx: AuditRequestContext) {
    this.assertIdempotencyKey(key);
    const data = this.normalizeAddOnInput(input);
    const id = randomUUID();
    const scope = `pricing.add_on.create:${actor}`;
    const requestHash = this.hash(data);
    try {
      return await this.prisma.$transaction(async tx => {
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
          id, data.code, data.name, data.description, data.pricingUnit, data.baseAmount, data.currency,
        );
        if (!rows[0]) throw new ConflictException({ code: 'ADD_ON_CREATE_FAILED' });
        const result = this.addOnProjection(rows[0]);
        
        await this.audit.record(tx, {
          actorType: 'HUMAN', actorUserId: actor, action: 'PRICING_ADD_ON_CREATED',
          entityType: 'ADD_ON', entityId: id, outcome: 'SUCCESS',
          requestId: ctx.requestId, sourceIp: ctx.sourceIp, userAgent: ctx.userAgent,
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
      return await this.prisma.$transaction(async tx => {
        const rows = await tx.$queryRawUnsafe<AddOnRow[]>(
          `UPDATE add_ons
           SET name = $2, description = $3, pricing_unit = $4, base_amount = $5::numeric,
               currency = $6, is_active = $7, updated_at = clock_timestamp()
           WHERE id = $1::uuid AND updated_at = $8::timestamptz
           RETURNING id, code, name, description, pricing_unit, base_amount::text AS base_amount,
             trim(currency) AS currency, is_active,
             to_char(created_at AT TIME ZONE 'UTC','YYYY-MM-DD"T"HH24:MI:SS.US"Z"') AS created_at,
             to_char(updated_at AT TIME ZONE 'UTC','YYYY-MM-DD"T"HH24:MI:SS.US"Z"') AS updated_at`,
          id, data.name, data.description, data.pricingUnit, data.baseAmount, data.currency,
          input.isActive, input.expectedUpdatedAt,
        );
        if (!rows[0]) {
          const exists = await tx.$queryRawUnsafe<Array<{ id: string }>>('SELECT id FROM add_ons WHERE id = $1::uuid', id);
          if (!exists[0]) throw new NotFoundException({ code: 'ADD_ON_NOT_FOUND' });
          throw new ConflictException({ code: 'REVISION_CONFLICT' });
        }
        const result = this.addOnProjection(rows[0]);
        const revisionUpdates = await this.refreshAddOnDrafts(tx as unknown as PricingExecutor, id, actor, ctx);
        await this.audit.record(tx, {
          actorType: 'HUMAN', actorUserId: actor, action: 'PRICING_ADD_ON_UPDATED',
          entityType: 'ADD_ON', entityId: id, outcome: 'SUCCESS',
          requestId: ctx.requestId, sourceIp: ctx.sourceIp, userAgent: ctx.userAgent,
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
    return rows.map(row => this.productAddOnProjection(row));
  }

  async replaceProductAddOns(
    productId: string, input: ReplaceProductAddOnsDto, actor: string, ctx: AuditRequestContext,
  ) {
    const items = this.normalizeProductAddOnItems(input.items);
    try {
      return await this.prisma.$transaction(async tx => {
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
          randomUUID(), productId, item.addOnId, item.isAvailable, item.minQuantity, item.maxQuantity ?? null,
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
      const revisionUpdates = await this.refreshProductDraft(tx as unknown as PricingExecutor, productId, actor, ctx);
      await this.audit.record(tx, {
        actorType: 'HUMAN', actorUserId: actor, action: 'CATALOG_PRODUCT_ADD_ONS_REPLACED',
        entityType: 'TRAVEL_PRODUCT', entityId: productId, outcome: 'SUCCESS',
        requestId: ctx.requestId, sourceIp: ctx.sourceIp, userAgent: ctx.userAgent,
        metadata: { addOnCount: items.length },
      });
      return { items: rows.map(row => this.productAddOnProjection(row)), revisionUpdates };
      });
    } catch (error) {
      this.mapCatalogWriteError(error, 'ADD_ON');
    }
  }

  async listPackages(productId: string) {
    await this.requireProduct(this.prisma, productId);
    const rows = await this.prisma.$queryRawUnsafe<PackageSummaryRow[]>(
      `SELECT id, travel_product_id, code, name, description, terms, pricing_mode, pricing_unit,
              min_participants, max_participants, base_amount::text AS base_amount,
              trim(currency) AS currency, is_public, is_active,
              to_char(valid_from AT TIME ZONE 'UTC','YYYY-MM-DD"T"HH24:MI:SS.US"Z"') AS valid_from,
              CASE WHEN valid_until IS NULL THEN NULL ELSE
                to_char(valid_until AT TIME ZONE 'UTC','YYYY-MM-DD"T"HH24:MI:SS.US"Z"') END AS valid_until,
              to_char(created_at AT TIME ZONE 'UTC','YYYY-MM-DD"T"HH24:MI:SS.US"Z"') AS created_at,
              to_char(updated_at AT TIME ZONE 'UTC','YYYY-MM-DD"T"HH24:MI:SS.US"Z"') AS updated_at
       FROM price_packages WHERE travel_product_id = $1::uuid ORDER BY code`,
      productId,
    );
    return rows.map(row => this.packageProjection(row));
  }

  async createPackage(
    productId: string, input: CreatePricePackageDto, actor: string, key: string, ctx: AuditRequestContext,
  ) {
    const tier = this.validateTierInput(input);
    this.validateValidityWindow(input.validFrom, input.validUntil);
    this.assertIdempotencyKey(key);
    const data = {
      code: input.code, name: input.name, description: input.description ?? null, terms: input.terms ?? null,
      minParticipants: tier.minParticipants, maxParticipants: tier.maxParticipants,
      baseAmount: tier.baseAmount, currency: tier.currency, isPublic: input.isPublic ?? false,
      validFrom: input.validFrom, validUntil: input.validUntil ?? null,
    };
    const id = randomUUID();
    const scope = `pricing.package.create:${productId}:${actor}`;
    const requestHash = this.hash(data);
    try {
      return await this.prisma.$transaction(async tx => {
        const executor = tx as unknown as PricingExecutor;
        if (await this.consumeIdempotency(executor, scope, key, requestHash, id)) {
          return this.loadSnapshot(executor, scope, key);
        }
        const product = await this.requireProduct(executor, productId, true);
        if (product.status === 'ARCHIVED') throw new ConflictException({ code: 'TRAVEL_PRODUCT_ARCHIVED' });
        await tx.$executeRawUnsafe(
          `INSERT INTO price_packages
             (id, travel_product_id, code, name, description, terms, pricing_mode, pricing_unit,
              min_participants, max_participants, base_amount, currency, is_public, is_active, valid_from, valid_until)
           VALUES ($1::uuid, $2::uuid, $3, $4, $5, $6, 'TIERED', 'PER_PARTICIPANT',
                   $7, $8, $9::numeric, $10, $11, TRUE, $12::timestamptz, $13::timestamptz)`,
          id, productId, data.code, data.name, data.description, data.terms, data.minParticipants,
          data.maxParticipants, data.baseAmount, data.currency, data.isPublic, data.validFrom, data.validUntil,
        );
        const rows = await tx.$queryRawUnsafe<PackageSummaryRow[]>(
          `SELECT id, travel_product_id, code, name, description, terms, pricing_mode, pricing_unit,
                  min_participants, max_participants, base_amount::text AS base_amount,
                  trim(currency) AS currency, is_public, is_active,
                  to_char(valid_from AT TIME ZONE 'UTC','YYYY-MM-DD"T"HH24:MI:SS.US"Z"') AS valid_from,
                  CASE WHEN valid_until IS NULL THEN NULL ELSE
                    to_char(valid_until AT TIME ZONE 'UTC','YYYY-MM-DD"T"HH24:MI:SS.US"Z"') END AS valid_until,
                  to_char(created_at AT TIME ZONE 'UTC','YYYY-MM-DD"T"HH24:MI:SS.US"Z"') AS created_at,
                  to_char(updated_at AT TIME ZONE 'UTC','YYYY-MM-DD"T"HH24:MI:SS.US"Z"') AS updated_at
           FROM price_packages WHERE id = $1::uuid`,
          id,
        );
        if (!rows[0]) throw new ConflictException({ code: 'PRICE_PACKAGE_CREATE_FAILED' });
        const result = this.packageProjection(rows[0]);
        const revisionUpdates = await this.refreshProductDraft(executor, productId, actor, ctx);
        await this.audit.record(tx, {
          actorType: 'HUMAN', actorUserId: actor, action: 'PRICING_PACKAGE_CREATED',
          entityType: 'PRICE_PACKAGE', entityId: id, outcome: 'SUCCESS',
          requestId: ctx.requestId, sourceIp: ctx.sourceIp, userAgent: ctx.userAgent,
          metadata: { productId, code: data.code },
        });
        return this.saveSnapshot(executor, scope, key, { ...result, revisionUpdates });
      });
    } catch (error) {
      this.mapPackageWriteError(error);
    }
  }

  async updatePackage(
    packageId: string, input: UpdatePricePackageDto, actor: string, ctx: AuditRequestContext,
  ) {
    this.validateValidityWindow(input.validFrom, input.validUntil);
    try {
      return await this.prisma.$transaction(async tx => {
        const rows = await tx.$queryRawUnsafe<PackageSummaryRow[]>(
          `UPDATE price_packages
           SET name = $2, description = $3, terms = $4, is_public = $5, is_active = $6,
               valid_from = $7::timestamptz, valid_until = $8::timestamptz, updated_at = clock_timestamp()
           WHERE id = $1::uuid AND updated_at = $9::timestamptz
           RETURNING id, travel_product_id, code, name, description, terms, pricing_mode, pricing_unit,
             min_participants, max_participants, base_amount::text AS base_amount,
             trim(currency) AS currency, is_public, is_active,
             to_char(valid_from AT TIME ZONE 'UTC','YYYY-MM-DD"T"HH24:MI:SS.US"Z"') AS valid_from,
             CASE WHEN valid_until IS NULL THEN NULL ELSE
               to_char(valid_until AT TIME ZONE 'UTC','YYYY-MM-DD"T"HH24:MI:SS.US"Z"') END AS valid_until,
             to_char(created_at AT TIME ZONE 'UTC','YYYY-MM-DD"T"HH24:MI:SS.US"Z"') AS created_at,
             to_char(updated_at AT TIME ZONE 'UTC','YYYY-MM-DD"T"HH24:MI:SS.US"Z"') AS updated_at`,
          packageId, input.name, input.description ?? null, input.terms ?? null,
          input.isPublic, input.isActive, input.validFrom, input.validUntil ?? null, input.expectedUpdatedAt,
        );
        if (!rows[0]) {
          const exists = await tx.$queryRawUnsafe<Array<{ id: string }>>(
            'SELECT id FROM price_packages WHERE id = $1::uuid', packageId,
          );
          if (!exists[0]) throw new NotFoundException({ code: 'PRICE_PACKAGE_NOT_FOUND' });
          throw new ConflictException({ code: 'REVISION_CONFLICT' });
        }
        const result = this.packageProjection(rows[0]);
        const revisionUpdates = await this.refreshProductDraft(tx as unknown as PricingExecutor, result.travelProductId, actor, ctx);
        await this.audit.record(tx, {
          actorType: 'HUMAN', actorUserId: actor, action: 'PRICING_PACKAGE_UPDATED',
          entityType: 'PRICE_PACKAGE', entityId: packageId, outcome: 'SUCCESS',
          requestId: ctx.requestId, sourceIp: ctx.sourceIp, userAgent: ctx.userAgent,
          metadata: { code: result.code, isActive: result.isActive, isPublic: result.isPublic },
        });
        return { ...result, revisionUpdates };
      });
    } catch (error) {
      this.mapPackageWriteError(error);
    }
  }

  async listPackageTiers(packageId: string) {
    await this.requirePackage(this.prisma, packageId);
    const rows = await this.prisma.$queryRawUnsafe<TierRow[]>(
      `SELECT id, price_package_id, min_participants, max_participants,
              base_amount::text AS base_amount, trim(currency) AS currency,
              to_char(created_at AT TIME ZONE 'UTC','YYYY-MM-DD"T"HH24:MI:SS.US"Z"') AS created_at,
              to_char(updated_at AT TIME ZONE 'UTC','YYYY-MM-DD"T"HH24:MI:SS.US"Z"') AS updated_at
       FROM price_package_tiers
       WHERE price_package_id = $1::uuid
       ORDER BY min_participants, id`,
      packageId,
    );
    return rows.map(row => this.tierProjection(row));
  }

  async listPackageInclusions(packageId: string) {
    const parent = await this.requirePackage(this.prisma, packageId);
    const rows = await this.prisma.$queryRawUnsafe<PackageInclusionRow[]>(
      `SELECT id, price_package_id, title, description, sort_order, is_active,
              to_char(created_at AT TIME ZONE 'UTC','YYYY-MM-DD"T"HH24:MI:SS.US"Z"') AS created_at,
              to_char(updated_at AT TIME ZONE 'UTC','YYYY-MM-DD"T"HH24:MI:SS.US"Z"') AS updated_at
       FROM package_inclusions
       WHERE price_package_id = $1::uuid
       ORDER BY sort_order, id`,
      packageId,
    );
    return {
      packageId,
      updatedAt: parent.updated_at,
      items: rows.map(row => this.packageInclusionProjection(row)),
    };
  }

  async replacePackageInclusions(
    packageId: string, input: ReplacePackageInclusionsDto, actor: string, key: string, ctx: AuditRequestContext,
  ) {
    if (!input.expectedUpdatedAt || !Number.isFinite(Date.parse(input.expectedUpdatedAt))) {
      throw new BadRequestException({ code: 'EXPECTED_UPDATED_AT_REQUIRED' });
    }
    const items = this.normalizePackageInclusionItems(input.items);
    this.assertIdempotencyKey(key);
    const scope = `pricing.package.inclusions.replace:${packageId}:${actor}`;
    const requestHash = this.hash({ expectedUpdatedAt: input.expectedUpdatedAt, items });
    const reference = randomUUID();
    return this.prisma.$transaction(async tx => {
      const executor = tx as unknown as PricingExecutor;
      if (await this.consumeIdempotency(executor, scope, key, requestHash, reference)) {
        return this.loadSnapshot(executor, scope, key);
      }
      const parent = await tx.$queryRawUnsafe<Array<{ id: string; travel_product_id: string; updated_at: string }>>(
        `UPDATE price_packages SET updated_at = clock_timestamp()
         WHERE id = $1::uuid AND updated_at = $2::timestamptz
         RETURNING id, travel_product_id, to_char(updated_at AT TIME ZONE 'UTC','YYYY-MM-DD"T"HH24:MI:SS.US"Z"') AS updated_at`,
        packageId, input.expectedUpdatedAt,
      );
      if (!parent[0]) {
        const exists = await tx.$queryRawUnsafe<Array<{ id: string }>>(
          'SELECT id FROM price_packages WHERE id = $1::uuid', packageId,
        );
        if (!exists[0]) throw new NotFoundException({ code: 'PRICE_PACKAGE_NOT_FOUND' });
        throw new ConflictException({ code: 'REVISION_CONFLICT' });
      }
      await tx.$executeRawUnsafe('DELETE FROM package_inclusions WHERE price_package_id = $1::uuid', packageId);
      const persisted: PackageInclusionRow[] = [];
      for (const item of items) {
        const rows = await tx.$queryRawUnsafe<PackageInclusionRow[]>(
          `INSERT INTO package_inclusions (id, price_package_id, title, description, is_active, sort_order)
           VALUES ($1::uuid, $2::uuid, $3, $4, $5, $6)
           RETURNING id, price_package_id, title, description, sort_order, is_active,
             to_char(created_at AT TIME ZONE 'UTC','YYYY-MM-DD"T"HH24:MI:SS.US"Z"') AS created_at,
             to_char(updated_at AT TIME ZONE 'UTC','YYYY-MM-DD"T"HH24:MI:SS.US"Z"') AS updated_at`,
          randomUUID(), packageId, item.title, item.description, item.isActive, item.sortOrder,
        );
        if (!rows[0]) throw new ConflictException({ code: 'PACKAGE_INCLUSION_SAVE_FAILED' });
        persisted.push(rows[0]);
      }
      persisted.sort((a, b) => a.sort_order - b.sort_order || a.id.localeCompare(b.id));
      const result = {
        packageId, updatedAt: parent[0].updated_at,
        items: persisted.map(row => this.packageInclusionProjection(row)),
      };
      const revisionUpdates = await this.refreshProductDraft(executor, parent[0].travel_product_id, actor, ctx);
      await this.audit.record(tx, {
        actorType: 'HUMAN', actorUserId: actor, action: 'PRICING_PACKAGE_INCLUSIONS_REPLACED',
        entityType: 'PRICE_PACKAGE', entityId: packageId, outcome: 'SUCCESS',
        requestId: ctx.requestId, sourceIp: ctx.sourceIp, userAgent: ctx.userAgent,
        metadata: { inclusionCount: items.length },
      });
      return this.saveSnapshot(executor, scope, key, { ...result, revisionUpdates });
    });
  }

  async listPackageExclusions(packageId: string) {
    const parent = await this.requirePackage(this.prisma, packageId);
    const rows = await this.prisma.$queryRawUnsafe<PackageExclusionRow[]>(
      `SELECT id, price_package_id, title, description, sort_order, is_active,
              to_char(created_at AT TIME ZONE 'UTC','YYYY-MM-DD"T"HH24:MI:SS.US"Z"') AS created_at,
              to_char(updated_at AT TIME ZONE 'UTC','YYYY-MM-DD"T"HH24:MI:SS.US"Z"') AS updated_at
       FROM package_exclusions
       WHERE price_package_id = $1::uuid
       ORDER BY sort_order, id`,
      packageId,
    );
    return {
      packageId,
      updatedAt: parent.updated_at,
      items: rows.map(row => this.packageExclusionProjection(row)),
    };
  }

  async replacePackageExclusions(
    packageId: string, input: ReplacePackageExclusionsDto, actor: string, key: string, ctx: AuditRequestContext,
  ) {
    if (!input.expectedUpdatedAt || !Number.isFinite(Date.parse(input.expectedUpdatedAt))) {
      throw new BadRequestException({ code: 'EXPECTED_UPDATED_AT_REQUIRED' });
    }
    const items = this.normalizePackageExclusionItems(input.items);
    this.assertIdempotencyKey(key);
    const scope = `pricing.package.exclusions.replace:${packageId}:${actor}`;
    const requestHash = this.hash({ expectedUpdatedAt: input.expectedUpdatedAt, items });
    const reference = randomUUID();
    return this.prisma.$transaction(async tx => {
      const executor = tx as unknown as PricingExecutor;
      if (await this.consumeIdempotency(executor, scope, key, requestHash, reference)) {
        return this.loadSnapshot(executor, scope, key);
      }
      const parent = await tx.$queryRawUnsafe<Array<{ id: string; travel_product_id: string; updated_at: string }>>(
        `UPDATE price_packages SET updated_at = clock_timestamp()
         WHERE id = $1::uuid AND updated_at = $2::timestamptz
         RETURNING id, travel_product_id, to_char(updated_at AT TIME ZONE 'UTC','YYYY-MM-DD"T"HH24:MI:SS.US"Z"') AS updated_at`,
        packageId, input.expectedUpdatedAt,
      );
      if (!parent[0]) {
        const exists = await tx.$queryRawUnsafe<Array<{ id: string }>>(
          'SELECT id FROM price_packages WHERE id = $1::uuid', packageId,
        );
        if (!exists[0]) throw new NotFoundException({ code: 'PRICE_PACKAGE_NOT_FOUND' });
        throw new ConflictException({ code: 'REVISION_CONFLICT' });
      }
      await tx.$executeRawUnsafe('DELETE FROM package_exclusions WHERE price_package_id = $1::uuid', packageId);
      const persisted: PackageExclusionRow[] = [];
      for (const item of items) {
        const rows = await tx.$queryRawUnsafe<PackageExclusionRow[]>(
          `INSERT INTO package_exclusions (id, price_package_id, title, description, is_active, sort_order)
           VALUES ($1::uuid, $2::uuid, $3, $4, $5, $6)
           RETURNING id, price_package_id, title, description, sort_order, is_active,
             to_char(created_at AT TIME ZONE 'UTC','YYYY-MM-DD"T"HH24:MI:SS.US"Z"') AS created_at,
             to_char(updated_at AT TIME ZONE 'UTC','YYYY-MM-DD"T"HH24:MI:SS.US"Z"') AS updated_at`,
          randomUUID(), packageId, item.title, item.description, item.isActive, item.sortOrder,
        );
        if (!rows[0]) throw new ConflictException({ code: 'PACKAGE_EXCLUSION_SAVE_FAILED' });
        persisted.push(rows[0]);
      }
      persisted.sort((a, b) => a.sort_order - b.sort_order || a.id.localeCompare(b.id));
      const result = { packageId, updatedAt: parent[0].updated_at, items: persisted.map(row => this.packageExclusionProjection(row)) };
      const revisionUpdates = await this.refreshProductDraft(executor, parent[0].travel_product_id, actor, ctx);
      await this.audit.record(tx, {
        actorType: 'HUMAN', actorUserId: actor, action: 'PRICING_PACKAGE_EXCLUSIONS_REPLACED',
        entityType: 'PRICE_PACKAGE', entityId: packageId, outcome: 'SUCCESS',
        requestId: ctx.requestId, sourceIp: ctx.sourceIp, userAgent: ctx.userAgent,
        metadata: { exclusionCount: items.length },
      });
      return this.saveSnapshot(executor, scope, key, { ...result, revisionUpdates });
    });
  }

  async createPackageTier(
    packageId: string, input: CreatePricePackageTierDto, actor: string, key: string, ctx: AuditRequestContext,
  ) {
    const data = this.validateTierInput(input);
    this.assertIdempotencyKey(key);
    const id = randomUUID();
    const scope = `pricing.package.tier.create:${packageId}:${actor}`;
    const requestHash = this.hash(data);
    try {
      return await this.prisma.$transaction(async tx => {
        const executor = tx as unknown as PricingExecutor;
        if (await this.consumeIdempotency(executor, scope, key, requestHash, id)) {
          return this.loadSnapshot(executor, scope, key);
        }
        const pkg = await this.requirePackage(executor, packageId, true);
        if (pkg.currency !== data.currency) throw new BadRequestException({ code: 'CURRENCY_MISMATCH' });
        const rows = await tx.$queryRawUnsafe<TierRow[]>(
          `INSERT INTO price_package_tiers
             (id, price_package_id, min_participants, max_participants, base_amount, currency)
           VALUES ($1::uuid, $2::uuid, $3, $4, $5::numeric, $6)
           RETURNING id, price_package_id, min_participants, max_participants,
             base_amount::text AS base_amount, trim(currency) AS currency,
             to_char(created_at AT TIME ZONE 'UTC','YYYY-MM-DD"T"HH24:MI:SS.US"Z"') AS created_at,
             to_char(updated_at AT TIME ZONE 'UTC','YYYY-MM-DD"T"HH24:MI:SS.US"Z"') AS updated_at`,
          id, packageId, data.minParticipants, data.maxParticipants, data.baseAmount, data.currency,
        );
        const row = rows[0];
        if (!row) throw new ConflictException({ code: 'PRICE_PACKAGE_TIER_CREATE_FAILED' });
        const result = this.tierProjection(row);
        const revisionUpdates = await this.refreshProductDraft(executor, pkg.travel_product_id, actor, ctx);
        await this.audit.record(tx, {
          actorType: 'HUMAN', actorUserId: actor, action: 'PRICING_PACKAGE_TIER_CREATED',
          entityType: 'PRICE_PACKAGE_TIER', entityId: id, outcome: 'SUCCESS',
          requestId: ctx.requestId, sourceIp: ctx.sourceIp, userAgent: ctx.userAgent,
          metadata: { packageId, minParticipants: data.minParticipants, maxParticipants: data.maxParticipants },
        });
        return this.saveSnapshot(executor, scope, key, { ...result, revisionUpdates });
      });
    } catch (error) {
      this.mapTierWriteError(error);
    }
  }

  async updatePackageTier(
    packageId: string, tierId: string, input: UpdatePricePackageTierDto, actor: string, ctx: AuditRequestContext,
  ) {
    const data = this.validateTierInput(input);
    try {
      return await this.prisma.$transaction(async tx => {
        const pkg = await this.requirePackage(tx as unknown as PricingExecutor, packageId, true);
        if (pkg.currency !== data.currency) throw new BadRequestException({ code: 'CURRENCY_MISMATCH' });
        const rows = await tx.$queryRawUnsafe<TierRow[]>(
          `UPDATE price_package_tiers
           SET min_participants = $3, max_participants = $4, base_amount = $5::numeric, updated_at = clock_timestamp()
           WHERE id = $1::uuid AND price_package_id = $2::uuid AND updated_at = $6::timestamptz
           RETURNING id, price_package_id, min_participants, max_participants,
             base_amount::text AS base_amount, trim(currency) AS currency,
             to_char(created_at AT TIME ZONE 'UTC','YYYY-MM-DD"T"HH24:MI:SS.US"Z"') AS created_at,
             to_char(updated_at AT TIME ZONE 'UTC','YYYY-MM-DD"T"HH24:MI:SS.US"Z"') AS updated_at`,
          tierId, packageId, data.minParticipants, data.maxParticipants, data.baseAmount, input.expectedUpdatedAt,
        );
        if (!rows[0]) {
          const exists = await tx.$queryRawUnsafe<Array<{ id: string }>>(
            'SELECT id FROM price_package_tiers WHERE id = $1::uuid AND price_package_id = $2::uuid',
            tierId, packageId,
          );
          if (!exists[0]) throw new NotFoundException({ code: 'PRICE_PACKAGE_TIER_NOT_FOUND' });
          throw new ConflictException({ code: 'REVISION_CONFLICT' });
        }
        const result = this.tierProjection(rows[0]);
        const revisionUpdates = await this.refreshProductDraft(tx as unknown as PricingExecutor, pkg.travel_product_id, actor, ctx);
        await this.audit.record(tx, {
          actorType: 'HUMAN', actorUserId: actor, action: 'PRICING_PACKAGE_TIER_UPDATED',
          entityType: 'PRICE_PACKAGE_TIER', entityId: tierId, outcome: 'SUCCESS',
          requestId: ctx.requestId, sourceIp: ctx.sourceIp, userAgent: ctx.userAgent,
          metadata: { packageId, minParticipants: data.minParticipants, maxParticipants: data.maxParticipants },
        });
        return { ...result, revisionUpdates };
      });
    } catch (error) {
      this.mapTierWriteError(error);
    }
  }

  async deletePackageTier(
    packageId: string, tierId: string, expectedUpdatedAt: string, actor: string, ctx: AuditRequestContext,
  ) {
    if (!expectedUpdatedAt || !Number.isFinite(Date.parse(expectedUpdatedAt))) {
      throw new BadRequestException({ code: 'EXPECTED_UPDATED_AT_REQUIRED' });
    }
    try {
      return await this.prisma.$transaction(async tx => {
        const pkg = await this.requirePackage(tx as unknown as PricingExecutor, packageId, true);
        const rows = await tx.$queryRawUnsafe<Array<{ id: string }>>(
          `DELETE FROM price_package_tiers
           WHERE id = $1::uuid AND price_package_id = $2::uuid AND updated_at = $3::timestamptz
           RETURNING id`,
          tierId, packageId, expectedUpdatedAt,
        );
        if (!rows[0]) {
          const exists = await tx.$queryRawUnsafe<Array<{ id: string }>>(
            'SELECT id FROM price_package_tiers WHERE id = $1::uuid AND price_package_id = $2::uuid',
            tierId, packageId,
          );
          if (!exists[0]) throw new NotFoundException({ code: 'PRICE_PACKAGE_TIER_NOT_FOUND' });
          throw new ConflictException({ code: 'REVISION_CONFLICT' });
        }
        const revisionUpdates = await this.refreshProductDraft(tx as unknown as PricingExecutor, pkg.travel_product_id, actor, ctx);
        await this.audit.record(tx, {
          actorType: 'HUMAN', actorUserId: actor, action: 'PRICING_PACKAGE_TIER_DELETED',
          entityType: 'PRICE_PACKAGE_TIER', entityId: tierId, outcome: 'SUCCESS',
          requestId: ctx.requestId, sourceIp: ctx.sourceIp, userAgent: ctx.userAgent,
          metadata: { packageId },
        });
        return { id: tierId, deleted: true, revisionUpdates };
      });
    } catch (error) {
      this.mapTierWriteError(error);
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
      productId, productAddOnId,
    );
    return rows.map(row => this.eligibilityProjection(row));
  }

  async replaceProductAddOnEligibility(
    productId: string, productAddOnId: string, input: ReplaceProductAddOnEligibilityDto,
    actor: string, ctx: AuditRequestContext,
  ) {
    const items = this.normalizeEligibilityItems(input.items);
    try {
      return await this.prisma.$transaction(async tx => {
      await this.requireProductAddOn(tx as unknown as PricingExecutor, productId, productAddOnId, true);
      await tx.$executeRawUnsafe(
        `UPDATE product_add_on_eligibilities
         SET is_available = FALSE, updated_at = clock_timestamp()
         WHERE travel_product_id = $1::uuid AND product_add_on_id = $2::uuid`,
        productId, productAddOnId,
      );
      for (const item of items) {
        const compatible = await tx.$queryRawUnsafe<Array<{ id: string }>>(
          `SELECT p.id
           FROM price_packages p
           JOIN departures d ON d.travel_product_id = p.travel_product_id
           WHERE p.id = $1::uuid AND d.id = $2::uuid AND p.travel_product_id = $3::uuid`,
          item.pricePackageId, item.departureId, productId,
        );
        if (!compatible[0]) throw new BadRequestException({ code: 'ADD_ON_ELIGIBILITY_PRODUCT_MISMATCH' });
        await tx.$executeRawUnsafe(
          `INSERT INTO product_add_on_eligibilities
             (id, product_add_on_id, travel_product_id, price_package_id, departure_id, is_available)
           VALUES ($1::uuid, $2::uuid, $3::uuid, $4::uuid, $5::uuid, $6)
           ON CONFLICT (product_add_on_id, price_package_id, departure_id)
           DO UPDATE SET is_available = EXCLUDED.is_available, updated_at = clock_timestamp()`,
          randomUUID(), productAddOnId, productId, item.pricePackageId, item.departureId, item.isAvailable,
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
        productId, productAddOnId,
      );
      const revisionUpdates = await this.refreshProductDraft(tx as unknown as PricingExecutor, productId, actor, ctx);
      await this.audit.record(tx, {
        actorType: 'HUMAN', actorUserId: actor, action: 'CATALOG_PRODUCT_ADD_ON_ELIGIBILITY_REPLACED',
        entityType: 'PRODUCT_ADD_ON', entityId: productAddOnId, outcome: 'SUCCESS',
        requestId: ctx.requestId, sourceIp: ctx.sourceIp, userAgent: ctx.userAgent,
        metadata: { productId, eligiblePairCount: items.length },
      });
      return { items: rows.map(row => this.eligibilityProjection(row)), revisionUpdates };
      });
    } catch (error) {
      this.mapCatalogWriteError(error, 'ADD_ON');
    }
  }

  private async refreshProductDraft(tx: PricingExecutor, productId: string, actor: string, ctx: AuditRequestContext) {
    return this.revisions?.refreshDrafts(tx as never, [productId], actor, ctx) ?? [];
  }

  private async refreshMeetingPointDrafts(tx: PricingExecutor, meetingPointId: string, actor: string, ctx: AuditRequestContext) {
    const rows = await tx.$queryRawUnsafe<Array<{ id: string }>>(
      `SELECT DISTINCT p.travel_product_id AS id
       FROM package_meeting_point_prices pmp
       JOIN price_packages p ON p.id = pmp.price_package_id
       WHERE pmp.meeting_point_id = $1::uuid
       ORDER BY p.travel_product_id`,
      meetingPointId,
    );
    return this.revisions?.refreshDrafts(tx as never, rows.map(row => row.id), actor, ctx) ?? [];
  }

  private async refreshAddOnDrafts(tx: PricingExecutor, addOnId: string, actor: string, ctx: AuditRequestContext) {
    const rows = await tx.$queryRawUnsafe<Array<{ id: string }>>(
      `SELECT DISTINCT travel_product_id AS id
       FROM product_add_ons
       WHERE add_on_id = $1::uuid
       ORDER BY travel_product_id`,
      addOnId,
    );
    return this.revisions?.refreshDrafts(tx as never, rows.map(row => row.id), actor, ctx) ?? [];
  }

  private normalizeMeetingPointInput(input: CreateMeetingPointDto | (UpdateMeetingPointDto & { code: string })) {
    const latitude = input.latitude ?? null;
    const longitude = input.longitude ?? null;
    if ((latitude === null) !== (longitude === null)
      || (latitude !== null && (latitude < -90 || latitude > 90))
      || (longitude !== null && (longitude < -180 || longitude > 180))) {
      throw new BadRequestException({ code: 'MEETING_POINT_COORDINATES_INVALID' });
    }
    return {
      code: 'code' in input ? input.code : undefined,
      name: input.name, description: input.description ?? null, address: input.address,
      latitude, longitude, mapUrl: input.mapUrl ?? null,
      meetingInstructions: input.meetingInstructions ?? null,
    };
  }

  private normalizeAddOnInput(input: CreateAddOnDto | UpdateAddOnDto) {
    if (!/^(0|[1-9][0-9]{0,11})(\.[0-9]{1,2})?$/.test(input.baseAmount)
      || !/^[A-Z]{3}$/.test(input.currency)
      || !['PER_PARTICIPANT', 'PER_BOOKING', 'PER_UNIT', 'PER_GUIDE'].includes(input.pricingUnit)) {
      throw new BadRequestException({ code: 'ADD_ON_CONFIGURATION_INVALID' });
    }
    return {
      code: 'code' in input ? input.code : undefined,
      name: input.name, description: input.description ?? null,
      pricingUnit: input.pricingUnit, baseAmount: input.baseAmount, currency: input.currency,
    };
  }

  private normalizePackageMeetingPointItems(items: ReplacePackageMeetingPointPricesDto['items']) {
    if (!Array.isArray(items) || items.length > 100) throw new BadRequestException({ code: 'PACKAGE_MEETING_POINT_INVALID' });
    const seen = new Set<string>();
    return items.map(item => {
      if (!item || !item.meetingPointId || !/^(0|[1-9][0-9]{0,11})(\.[0-9]{1,2})?$/.test(item.additionalFeePerParticipant)
        || !/^[A-Z]{3}$/.test(item.currency) || seen.has(item.meetingPointId)) {
        throw new BadRequestException({ code: 'PACKAGE_MEETING_POINT_INVALID' });
      }
      seen.add(item.meetingPointId);
      return item;
    });
  }

  private normalizeProductAddOnItems(items: ReplaceProductAddOnsDto['items']) {
    if (!Array.isArray(items) || items.length > 100) throw new BadRequestException({ code: 'PRODUCT_ADD_ON_INVALID' });
    const seen = new Set<string>();
    return items.map(item => {
      if (!item || !item.addOnId || typeof item.isAvailable !== 'boolean'
        || !Number.isSafeInteger(item.minQuantity) || item.minQuantity < 0
        || (item.maxQuantity !== undefined && item.maxQuantity !== null
          && (!Number.isSafeInteger(item.maxQuantity) || item.maxQuantity < item.minQuantity))
        || seen.has(item.addOnId)) {
        throw new BadRequestException({ code: 'PRODUCT_ADD_ON_INVALID' });
      }
      seen.add(item.addOnId);
      return item;
    });
  }

  private async requireProduct(tx: PricingExecutor, productId: string, lock = false): Promise<ProductRow> {
    const rows = await tx.$queryRawUnsafe<ProductRow[]>(
      `SELECT id, status FROM travel_products WHERE id = $1::uuid ${lock ? 'FOR UPDATE' : ''}`,
      productId,
    );
    if (!rows[0]) throw new NotFoundException({ code: 'TRAVEL_PRODUCT_NOT_FOUND' });
    return rows[0];
  }

  private packageProjection(row: PackageSummaryRow) {
    return {
      id: row.id, travelProductId: row.travel_product_id, code: row.code, name: row.name,
      description: row.description, terms: row.terms, pricingMode: row.pricing_mode,
      pricingUnit: row.pricing_unit, minParticipants: row.min_participants,
      maxParticipants: row.max_participants, baseAmount: row.base_amount,
      currency: row.currency.trim(), isPublic: row.is_public, isActive: row.is_active,
      validFrom: row.valid_from, validUntil: row.valid_until,
      createdAt: row.created_at, updatedAt: row.updated_at,
    };
  }

  private validateValidityWindow(validFrom: string, validUntil?: string | null) {
    const start = Date.parse(validFrom);
    const end = validUntil ? Date.parse(validUntil) : null;
    if (!Number.isFinite(start) || (end !== null && (!Number.isFinite(end) || end <= start))) {
      throw new BadRequestException({ code: 'PRICE_PACKAGE_VALIDITY_INVALID' });
    }
  }

  private async requirePackage(tx: PricingExecutor, packageId: string, lock = false): Promise<PackageRow> {
    const rows = await tx.$queryRawUnsafe<PackageRow[]>(
      `SELECT id, travel_product_id, trim(currency) AS currency,
              to_char(updated_at AT TIME ZONE 'UTC','YYYY-MM-DD"T"HH24:MI:SS.US"Z"') AS updated_at
       FROM price_packages WHERE id = $1::uuid ${lock ? 'FOR UPDATE' : ''}`,
      packageId,
    );
    if (!rows[0]) throw new NotFoundException({ code: 'PRICE_PACKAGE_NOT_FOUND' });
    return rows[0];
  }

  private async requireProductAddOn(tx: PricingExecutor, productId: string, productAddOnId: string, lock = false) {
    const rows = await tx.$queryRawUnsafe<Array<{ id: string }>>(
      `SELECT id FROM product_add_ons
       WHERE id = $1::uuid AND travel_product_id = $2::uuid ${lock ? 'FOR UPDATE' : ''}`,
      productAddOnId, productId,
    );
    if (!rows[0]) throw new NotFoundException({ code: 'PRODUCT_ADD_ON_NOT_FOUND' });
    return rows[0];
  }

  private validateTierInput(input: CreatePricePackageTierDto) {
    if (!Number.isSafeInteger(input.minParticipants) || input.minParticipants < 1
      || (input.maxParticipants !== undefined && input.maxParticipants !== null
        && (!Number.isSafeInteger(input.maxParticipants) || input.maxParticipants < input.minParticipants))
      || !/^(0|[1-9][0-9]{0,11})(\.[0-9]{1,2})?$/.test(input.baseAmount)
      || !/^[A-Z]{3}$/.test(input.currency)) {
      throw new BadRequestException({ code: 'PRICE_PACKAGE_TIER_INVALID' });
    }
    return {
      minParticipants: input.minParticipants,
      maxParticipants: input.maxParticipants ?? null,
      baseAmount: input.baseAmount,
      currency: input.currency,
    };
  }

  private normalizePackageInclusionItems(items: ReplacePackageInclusionsDto['items']) {
    if (!Array.isArray(items) || items.length > 100) throw new BadRequestException({ code: 'PACKAGE_INCLUSIONS_INVALID' });
    const sortOrders = new Set<number>();
    return items.map(item => {
      const title = typeof item.title === 'string' ? item.title.trim() : '';
      const description = item.description == null ? null : item.description.trim();
      if (!title || title.length > 180 || description !== null && description.length > 2000
        || typeof item.isActive !== 'boolean' || !Number.isSafeInteger(item.sortOrder)
        || item.sortOrder < 0 || sortOrders.has(item.sortOrder)) {
        throw new BadRequestException({ code: 'PACKAGE_INCLUSION_INVALID' });
      }
      sortOrders.add(item.sortOrder);
      return { title, description: description || null, isActive: item.isActive, sortOrder: item.sortOrder };
    });
  }

  private packageInclusionProjection(row: PackageInclusionRow) {
    return { id: row.id, pricePackageId: row.price_package_id, title: row.title,
      description: row.description, sortOrder: row.sort_order, isActive: row.is_active,
      createdAt: row.created_at, updatedAt: row.updated_at };
  }

  private normalizePackageExclusionItems(items: ReplacePackageExclusionsDto['items']) {
    if (!Array.isArray(items) || items.length > 100) throw new BadRequestException({ code: 'PACKAGE_EXCLUSIONS_INVALID' });
    const sortOrders = new Set<number>();
    return items.map(item => {
      const title = typeof item.title === 'string' ? item.title.trim() : '';
      const description = item.description == null ? null : item.description.trim();
      if (!title || title.length > 180 || description !== null && description.length > 2000
        || typeof item.isActive !== 'boolean' || !Number.isSafeInteger(item.sortOrder)
        || item.sortOrder < 0 || sortOrders.has(item.sortOrder)) {
        throw new BadRequestException({ code: 'PACKAGE_EXCLUSION_INVALID' });
      }
      sortOrders.add(item.sortOrder);
      return { title, description: description || null, isActive: item.isActive, sortOrder: item.sortOrder };
    });
  }

  private packageExclusionProjection(row: PackageExclusionRow) {
    return { id: row.id, pricePackageId: row.price_package_id, title: row.title,
      description: row.description, sortOrder: row.sort_order, isActive: row.is_active,
      createdAt: row.created_at, updatedAt: row.updated_at };
  }

  private normalizeEligibilityItems(items: ReplaceProductAddOnEligibilityDto['items']) {
    if (!Array.isArray(items) || items.length > 100) throw new BadRequestException({ code: 'ADD_ON_ELIGIBILITY_INVALID' });
    const seen = new Set<string>();
    return items.map(item => {
      const key = item.pricePackageId + ':' + item.departureId;
      if (!item.pricePackageId || !item.departureId || typeof item.isAvailable !== 'boolean' || seen.has(key)) {
        throw new BadRequestException({ code: 'ADD_ON_ELIGIBILITY_INVALID' });
      }
      seen.add(key);
      return item;
    });
  }

  private meetingPointProjection(row: MeetingPointRow) {
    return {
      id: row.id, code: row.code, name: row.name, description: row.description,
      address: row.address, latitude: row.latitude, longitude: row.longitude,
      mapUrl: row.map_url, meetingInstructions: row.meeting_instructions,
      isActive: row.is_active, createdAt: row.created_at, updatedAt: row.updated_at,
    };
  }

  private addOnProjection(row: AddOnRow) {
    return {
      id: row.id, code: row.code, name: row.name, description: row.description,
      pricingUnit: row.pricing_unit, baseAmount: row.base_amount, currency: row.currency.trim(),
      isActive: row.is_active, createdAt: row.created_at, updatedAt: row.updated_at,
    };
  }

  private productAddOnProjection(row: ProductAddOnRow) {
    return {
      id: row.id, travelProductId: row.travel_product_id, addOnId: row.add_on_id,
      code: row.code, name: row.name, pricingUnit: row.pricing_unit,
      baseAmount: row.base_amount, currency: row.currency.trim(), addOnIsActive: row.is_active,
      isAvailable: row.is_available, minQuantity: row.min_quantity, maxQuantity: row.max_quantity,
      hasLegacyPriceOverride: row.has_legacy_price_override,
    };
  }

  private packageMeetingPointProjection(row: PackageMeetingPointPriceRow) {
    return {
      id: row.id, pricePackageId: row.price_package_id, meetingPointId: row.meeting_point_id,
      code: row.code, name: row.name, address: row.address,
      additionalFeePerParticipant: row.amount, currency: row.currency.trim(), isActive: row.is_active,
    };
  }

  private tierProjection(row: TierRow) {
    return {
      id: row.id, pricePackageId: row.price_package_id, minParticipants: row.min_participants,
      maxParticipants: row.max_participants, baseAmount: row.base_amount, currency: row.currency.trim(),
      createdAt: row.created_at, updatedAt: row.updated_at,
    };
  }

  private eligibilityProjection(row: EligibilityRow) {
    return {
      id: row.id, productAddOnId: row.product_add_on_id, travelProductId: row.travel_product_id,
      pricePackageId: row.price_package_id, packageCode: row.package_code,
      departureId: row.departure_id, departureReference: row.departure_reference,
      isAvailable: row.is_available, createdAt: row.created_at, updatedAt: row.updated_at,
    };
  }

  private assertIdempotencyKey(rawKey: string) {
    const key = rawKey?.trim() ?? '';
    if (key !== rawKey || key.length < 8 || key.length > 200 || /[\u0000-\u001f\u007f]/.test(key)) {
      throw new BadRequestException({ code: 'IDEMPOTENCY_KEY_REQUIRED' });
    }
  }

  private hash(value: unknown) { return createHash('sha256').update(JSON.stringify(value)).digest('hex'); }

  private async consumeIdempotency(tx: PricingExecutor, scope: string, key: string, hash: string, reference: string) {
    await tx.$queryRawUnsafe<Array<{ acquired: number }>>(
      'WITH lock_result AS MATERIALIZED (SELECT pg_advisory_xact_lock(hashtextextended($1,0))) SELECT 1 AS acquired FROM lock_result',
      scope + ':' + key,
    );
    const inserted = await tx.$queryRawUnsafe<Array<{ id: string }>>(
      'INSERT INTO idempotency_records(scope,idempotency_key,request_hash,response_reference,expires_at) VALUES($1,$2,$3,$4::uuid,clock_timestamp()+INTERVAL \'24 hours\') ON CONFLICT(scope,idempotency_key) DO NOTHING RETURNING id',
      scope, key, hash, reference,
    );
    if (inserted[0]) return false;
    const old = await tx.$queryRawUnsafe<Array<{ request_hash: string; expired: boolean }>>(
      'SELECT request_hash,expires_at<=clock_timestamp() expired FROM idempotency_records WHERE scope=$1 AND idempotency_key=$2',
      scope, key,
    );
    if (!old[0] || old[0].expired) throw new ConflictException({ code: 'IDEMPOTENCY_KEY_EXPIRED' });
    if (old[0].request_hash !== hash) throw new ConflictException({ code: 'IDEMPOTENCY_CONFLICT' });
    return true;
  }

  private async loadSnapshot<T>(tx: PricingExecutor, scope: string, key: string): Promise<T> {
    const rows = await tx.$queryRawUnsafe<Array<{ response_snapshot: unknown | null }>>(
      'SELECT response_snapshot FROM idempotency_records WHERE scope=$1 AND idempotency_key=$2',
      scope, key,
    );
    if (!rows[0] || rows[0].response_snapshot === null) throw new ConflictException({ code: 'IDEMPOTENCY_RESULT_UNAVAILABLE' });
    return rows[0].response_snapshot as T;
  }

  private async saveSnapshot<T>(tx: PricingExecutor, scope: string, key: string, value: T): Promise<T> {
    const snapshot = JSON.parse(JSON.stringify(value)) as T;
    const changed = await tx.$executeRawUnsafe(
      'UPDATE idempotency_records SET response_snapshot=$1::jsonb WHERE scope=$2 AND idempotency_key=$3 AND response_snapshot IS NULL',
      JSON.stringify(snapshot), scope, key,
    );
    if (changed !== 1) throw new ConflictException({ code: 'IDEMPOTENCY_RESULT_UNAVAILABLE' });
    return snapshot;
  }

  private mapCatalogWriteError(error: unknown, entity: 'MEETING_POINT' | 'ADD_ON'): never {
    const message = error instanceof Error ? error.message : String(error);
    const table = entity === 'MEETING_POINT' ? 'meeting_points' : 'add_ons';
    if (message.includes('product_add_on_eligibilities')) {
      throw new ConflictException({ code: 'ADD_ON_ELIGIBILITY_CONFLICT' });
    }
    if (message.includes('product_add_ons')) {
      throw new ConflictException({ code: 'PRODUCT_ADD_ON_MAPPING_CONFLICT' });
    }
    if (message.includes('package_meeting_point_prices') || message.includes('departure_meeting_points')) {
      throw new ConflictException({ code: 'MEETING_POINT_MAPPING_IN_USE' });
    }
    if (message.includes(table) && (message.includes('_code_key') || message.includes('unique constraint'))) {
      throw new ConflictException({ code: entity === 'MEETING_POINT' ? 'MEETING_POINT_CODE_CONFLICT' : 'ADD_ON_CODE_CONFLICT' });
    }
    throw error;
  }

  private mapPackageWriteError(error: unknown): never {
    const message = error instanceof Error ? error.message : String(error);
    if (message.includes('price_packages_travel_product_id_code_key') || message.includes('price_packages_travel_product_id_code')) {
      throw new ConflictException({ code: 'PRICE_PACKAGE_CODE_CONFLICT' });
    }
    if (message.includes('price_packages')) {
      throw new ConflictException({ code: 'PRICE_PACKAGE_INVALID_OR_IN_USE' });
    }
    throw error;
  }

  private mapTierWriteError(error: unknown): never {
    const message = error instanceof Error ? error.message : String(error);
    if (message.includes('PricePackage participant tiers cannot overlap')) {
      throw new ConflictException({ code: 'PRICE_PACKAGE_TIER_OVERLAP' });
    }
    if (message.includes('A PricePackage must retain at least one participant tier')) {
      throw new ConflictException({ code: 'PRICE_PACKAGE_TIER_LAST_REQUIRED' });
    }
    if (message.includes('price_package_tiers')) {
      throw new ConflictException({ code: 'PRICE_PACKAGE_TIER_IN_USE_OR_INVALID' });
    }
    throw error;
  }
}
