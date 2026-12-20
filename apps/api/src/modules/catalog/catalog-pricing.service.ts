import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { createHash, randomUUID } from 'node:crypto';
import { PrismaService } from '@zirocraft/database';
import type { AuditRequestContext } from '../../common/request-context.js';
import { AuditService } from '../identity-access/audit/audit.service.js';
import type {
  CreatePricePackageDto, CreatePricePackageTierDto,
  ReplaceProductAddOnEligibilityDto, UpdatePricePackageDto, UpdatePricePackageTierDto,
} from './dto/catalog-pricing.dto.js';

type PricingExecutor = Pick<PrismaService, '$queryRawUnsafe' | '$executeRawUnsafe'>;

type PackageRow = { id: string; travel_product_id: string; currency: string };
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

@Injectable()
export class CatalogPricingService {
  constructor(private readonly prisma: PrismaService, private readonly audit: AuditService) {}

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
        await this.audit.record(tx, {
          actorType: 'HUMAN', actorUserId: actor, action: 'PRICING_PACKAGE_CREATED',
          entityType: 'PRICE_PACKAGE', entityId: id, outcome: 'SUCCESS',
          requestId: ctx.requestId, sourceIp: ctx.sourceIp, userAgent: ctx.userAgent,
          metadata: { productId, code: data.code },
        });
        return this.saveSnapshot(executor, scope, key, result);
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
        await this.audit.record(tx, {
          actorType: 'HUMAN', actorUserId: actor, action: 'PRICING_PACKAGE_UPDATED',
          entityType: 'PRICE_PACKAGE', entityId: packageId, outcome: 'SUCCESS',
          requestId: ctx.requestId, sourceIp: ctx.sourceIp, userAgent: ctx.userAgent,
          metadata: { code: result.code, isActive: result.isActive, isPublic: result.isPublic },
        });
        return result;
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
        await this.audit.record(tx, {
          actorType: 'HUMAN', actorUserId: actor, action: 'PRICING_PACKAGE_TIER_CREATED',
          entityType: 'PRICE_PACKAGE_TIER', entityId: id, outcome: 'SUCCESS',
          requestId: ctx.requestId, sourceIp: ctx.sourceIp, userAgent: ctx.userAgent,
          metadata: { packageId, minParticipants: data.minParticipants, maxParticipants: data.maxParticipants },
        });
        return this.saveSnapshot(executor, scope, key, result);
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
        await this.audit.record(tx, {
          actorType: 'HUMAN', actorUserId: actor, action: 'PRICING_PACKAGE_TIER_UPDATED',
          entityType: 'PRICE_PACKAGE_TIER', entityId: tierId, outcome: 'SUCCESS',
          requestId: ctx.requestId, sourceIp: ctx.sourceIp, userAgent: ctx.userAgent,
          metadata: { packageId, minParticipants: data.minParticipants, maxParticipants: data.maxParticipants },
        });
        return result;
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
        await this.audit.record(tx, {
          actorType: 'HUMAN', actorUserId: actor, action: 'PRICING_PACKAGE_TIER_DELETED',
          entityType: 'PRICE_PACKAGE_TIER', entityId: tierId, outcome: 'SUCCESS',
          requestId: ctx.requestId, sourceIp: ctx.sourceIp, userAgent: ctx.userAgent,
          metadata: { packageId },
        });
        return { id: tierId, deleted: true };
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
    return this.prisma.$transaction(async tx => {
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
      await this.audit.record(tx, {
        actorType: 'HUMAN', actorUserId: actor, action: 'CATALOG_PRODUCT_ADD_ON_ELIGIBILITY_REPLACED',
        entityType: 'PRODUCT_ADD_ON', entityId: productAddOnId, outcome: 'SUCCESS',
        requestId: ctx.requestId, sourceIp: ctx.sourceIp, userAgent: ctx.userAgent,
        metadata: { productId, eligiblePairCount: items.length },
      });
      return rows.map(row => this.eligibilityProjection(row));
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
      `SELECT id, travel_product_id, trim(currency) AS currency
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
    await tx.$queryRawUnsafe('SELECT pg_advisory_xact_lock(hashtextextended($1,0))', scope + ':' + key);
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
