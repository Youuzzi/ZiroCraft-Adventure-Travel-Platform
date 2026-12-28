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
import type {
  PricingExecutor,
  PackageSummaryRow,
  TierRow,
  PackageInclusionRow,
  PackageExclusionRow,
} from './pricing.base.js';
import type {
  CreatePricePackageDto,
  CreatePricePackageTierDto,
  ReplacePackageExclusionsDto,
  ReplacePackageInclusionsDto,
  UpdatePricePackageDto,
  UpdatePricePackageTierDto,
} from './dto/pricing.dto.js';

@Injectable()
export class PricePackageService extends CatalogPricingBase {
  constructor(
    prisma: PrismaService,
    audit: AuditService,
    revisions?: TravelProductRevisionCoordinator,
  ) {
    super(prisma, audit, revisions);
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
    return rows.map((row) => this.packageProjection(row));
  }

  async createPackage(
    productId: string,
    input: CreatePricePackageDto,
    actor: string,
    key: string,
    ctx: AuditRequestContext,
  ) {
    const tier = this.validateTierInput(input);
    this.validateValidityWindow(input.validFrom, input.validUntil);
    this.assertIdempotencyKey(key);
    const data = {
      code: input.code,
      name: input.name,
      description: input.description ?? null,
      terms: input.terms ?? null,
      minParticipants: tier.minParticipants,
      maxParticipants: tier.maxParticipants,
      baseAmount: tier.baseAmount,
      currency: tier.currency,
      isPublic: input.isPublic ?? false,
      validFrom: input.validFrom,
      validUntil: input.validUntil ?? null,
    };
    const id = randomUUID();
    const scope = `pricing.package.create:${productId}:${actor}`;
    const requestHash = this.hash(data);
    try {
      return await this.prisma.$transaction(async (tx) => {
        const executor = tx as unknown as PricingExecutor;
        if (await this.consumeIdempotency(executor, scope, key, requestHash, id)) {
          return this.loadSnapshot(executor, scope, key);
        }
        const product = await this.requireProduct(executor, productId, true);
        if (product.status === 'ARCHIVED')
          throw new ConflictException({ code: 'TRAVEL_PRODUCT_ARCHIVED' });
        await tx.$executeRawUnsafe(
          `INSERT INTO price_packages
             (id, travel_product_id, code, name, description, terms, pricing_mode, pricing_unit,
              min_participants, max_participants, base_amount, currency, is_public, is_active, valid_from, valid_until)
           VALUES ($1::uuid, $2::uuid, $3, $4, $5, $6, 'TIERED', 'PER_PARTICIPANT',
                   $7, $8, $9::numeric, $10, $11, TRUE, $12::timestamptz, $13::timestamptz)`,
          id,
          productId,
          data.code,
          data.name,
          data.description,
          data.terms,
          data.minParticipants,
          data.maxParticipants,
          data.baseAmount,
          data.currency,
          data.isPublic,
          data.validFrom,
          data.validUntil,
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
          actorType: 'HUMAN',
          actorUserId: actor,
          action: 'PRICING_PACKAGE_CREATED',
          entityType: 'PRICE_PACKAGE',
          entityId: id,
          outcome: 'SUCCESS',
          requestId: ctx.requestId,
          sourceIp: ctx.sourceIp,
          userAgent: ctx.userAgent,
          metadata: { productId, code: data.code },
        });
        return this.saveSnapshot(executor, scope, key, { ...result, revisionUpdates });
      });
    } catch (error) {
      this.mapPackageWriteError(error);
    }
  }

  async updatePackage(
    packageId: string,
    input: UpdatePricePackageDto,
    actor: string,
    ctx: AuditRequestContext,
  ) {
    this.validateValidityWindow(input.validFrom, input.validUntil);
    try {
      return await this.prisma.$transaction(async (tx) => {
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
          packageId,
          input.name,
          input.description ?? null,
          input.terms ?? null,
          input.isPublic,
          input.isActive,
          input.validFrom,
          input.validUntil ?? null,
          input.expectedUpdatedAt,
        );
        if (!rows[0]) {
          const exists = await tx.$queryRawUnsafe<Array<{ id: string }>>(
            'SELECT id FROM price_packages WHERE id = $1::uuid',
            packageId,
          );
          if (!exists[0]) throw new NotFoundException({ code: 'PRICE_PACKAGE_NOT_FOUND' });
          throw new ConflictException({ code: 'REVISION_CONFLICT' });
        }
        const result = this.packageProjection(rows[0]);
        const revisionUpdates = await this.refreshProductDraft(
          tx as unknown as PricingExecutor,
          result.travelProductId,
          actor,
          ctx,
        );
        await this.audit.record(tx, {
          actorType: 'HUMAN',
          actorUserId: actor,
          action: 'PRICING_PACKAGE_UPDATED',
          entityType: 'PRICE_PACKAGE',
          entityId: packageId,
          outcome: 'SUCCESS',
          requestId: ctx.requestId,
          sourceIp: ctx.sourceIp,
          userAgent: ctx.userAgent,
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
    return rows.map((row) => this.tierProjection(row));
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
      items: rows.map((row) => this.packageInclusionProjection(row)),
    };
  }

  async replacePackageInclusions(
    packageId: string,
    input: ReplacePackageInclusionsDto,
    actor: string,
    key: string,
    ctx: AuditRequestContext,
  ) {
    if (!input.expectedUpdatedAt || !Number.isFinite(Date.parse(input.expectedUpdatedAt))) {
      throw new BadRequestException({ code: 'EXPECTED_UPDATED_AT_REQUIRED' });
    }
    const items = this.normalizePackageInclusionItems(input.items);
    this.assertIdempotencyKey(key);
    const scope = `pricing.package.inclusions.replace:${packageId}:${actor}`;
    const requestHash = this.hash({ expectedUpdatedAt: input.expectedUpdatedAt, items });
    const reference = randomUUID();
    return this.prisma.$transaction(async (tx) => {
      const executor = tx as unknown as PricingExecutor;
      if (await this.consumeIdempotency(executor, scope, key, requestHash, reference)) {
        return this.loadSnapshot(executor, scope, key);
      }
      const parent = await tx.$queryRawUnsafe<
        Array<{ id: string; travel_product_id: string; updated_at: string }>
      >(
        `UPDATE price_packages SET updated_at = clock_timestamp()
         WHERE id = $1::uuid AND updated_at = $2::timestamptz
         RETURNING id, travel_product_id, to_char(updated_at AT TIME ZONE 'UTC','YYYY-MM-DD"T"HH24:MI:SS.US"Z"') AS updated_at`,
        packageId,
        input.expectedUpdatedAt,
      );
      if (!parent[0]) {
        const exists = await tx.$queryRawUnsafe<Array<{ id: string }>>(
          'SELECT id FROM price_packages WHERE id = $1::uuid',
          packageId,
        );
        if (!exists[0]) throw new NotFoundException({ code: 'PRICE_PACKAGE_NOT_FOUND' });
        throw new ConflictException({ code: 'REVISION_CONFLICT' });
      }
      await tx.$executeRawUnsafe(
        'DELETE FROM package_inclusions WHERE price_package_id = $1::uuid',
        packageId,
      );
      const persisted: PackageInclusionRow[] = [];
      for (const item of items) {
        const rows = await tx.$queryRawUnsafe<PackageInclusionRow[]>(
          `INSERT INTO package_inclusions (id, price_package_id, title, description, is_active, sort_order)
           VALUES ($1::uuid, $2::uuid, $3, $4, $5, $6)
           RETURNING id, price_package_id, title, description, sort_order, is_active,
             to_char(created_at AT TIME ZONE 'UTC','YYYY-MM-DD"T"HH24:MI:SS.US"Z"') AS created_at,
             to_char(updated_at AT TIME ZONE 'UTC','YYYY-MM-DD"T"HH24:MI:SS.US"Z"') AS updated_at`,
          randomUUID(),
          packageId,
          item.title,
          item.description,
          item.isActive,
          item.sortOrder,
        );
        if (!rows[0]) throw new ConflictException({ code: 'PACKAGE_INCLUSION_SAVE_FAILED' });
        persisted.push(rows[0]);
      }
      persisted.sort((a, b) => a.sort_order - b.sort_order || a.id.localeCompare(b.id));
      const result = {
        packageId,
        updatedAt: parent[0].updated_at,
        items: persisted.map((row) => this.packageInclusionProjection(row)),
      };
      const revisionUpdates = await this.refreshProductDraft(
        executor,
        parent[0].travel_product_id,
        actor,
        ctx,
      );
      await this.audit.record(tx, {
        actorType: 'HUMAN',
        actorUserId: actor,
        action: 'PRICING_PACKAGE_INCLUSIONS_REPLACED',
        entityType: 'PRICE_PACKAGE',
        entityId: packageId,
        outcome: 'SUCCESS',
        requestId: ctx.requestId,
        sourceIp: ctx.sourceIp,
        userAgent: ctx.userAgent,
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
      items: rows.map((row) => this.packageExclusionProjection(row)),
    };
  }

  async replacePackageExclusions(
    packageId: string,
    input: ReplacePackageExclusionsDto,
    actor: string,
    key: string,
    ctx: AuditRequestContext,
  ) {
    if (!input.expectedUpdatedAt || !Number.isFinite(Date.parse(input.expectedUpdatedAt))) {
      throw new BadRequestException({ code: 'EXPECTED_UPDATED_AT_REQUIRED' });
    }
    const items = this.normalizePackageExclusionItems(input.items);
    this.assertIdempotencyKey(key);
    const scope = `pricing.package.exclusions.replace:${packageId}:${actor}`;
    const requestHash = this.hash({ expectedUpdatedAt: input.expectedUpdatedAt, items });
    const reference = randomUUID();
    return this.prisma.$transaction(async (tx) => {
      const executor = tx as unknown as PricingExecutor;
      if (await this.consumeIdempotency(executor, scope, key, requestHash, reference)) {
        return this.loadSnapshot(executor, scope, key);
      }
      const parent = await tx.$queryRawUnsafe<
        Array<{ id: string; travel_product_id: string; updated_at: string }>
      >(
        `UPDATE price_packages SET updated_at = clock_timestamp()
         WHERE id = $1::uuid AND updated_at = $2::timestamptz
         RETURNING id, travel_product_id, to_char(updated_at AT TIME ZONE 'UTC','YYYY-MM-DD"T"HH24:MI:SS.US"Z"') AS updated_at`,
        packageId,
        input.expectedUpdatedAt,
      );
      if (!parent[0]) {
        const exists = await tx.$queryRawUnsafe<Array<{ id: string }>>(
          'SELECT id FROM price_packages WHERE id = $1::uuid',
          packageId,
        );
        if (!exists[0]) throw new NotFoundException({ code: 'PRICE_PACKAGE_NOT_FOUND' });
        throw new ConflictException({ code: 'REVISION_CONFLICT' });
      }
      await tx.$executeRawUnsafe(
        'DELETE FROM package_exclusions WHERE price_package_id = $1::uuid',
        packageId,
      );
      const persisted: PackageExclusionRow[] = [];
      for (const item of items) {
        const rows = await tx.$queryRawUnsafe<PackageExclusionRow[]>(
          `INSERT INTO package_exclusions (id, price_package_id, title, description, is_active, sort_order)
           VALUES ($1::uuid, $2::uuid, $3, $4, $5, $6)
           RETURNING id, price_package_id, title, description, sort_order, is_active,
             to_char(created_at AT TIME ZONE 'UTC','YYYY-MM-DD"T"HH24:MI:SS.US"Z"') AS created_at,
             to_char(updated_at AT TIME ZONE 'UTC','YYYY-MM-DD"T"HH24:MI:SS.US"Z"') AS updated_at`,
          randomUUID(),
          packageId,
          item.title,
          item.description,
          item.isActive,
          item.sortOrder,
        );
        if (!rows[0]) throw new ConflictException({ code: 'PACKAGE_EXCLUSION_SAVE_FAILED' });
        persisted.push(rows[0]);
      }
      persisted.sort((a, b) => a.sort_order - b.sort_order || a.id.localeCompare(b.id));
      const result = {
        packageId,
        updatedAt: parent[0].updated_at,
        items: persisted.map((row) => this.packageExclusionProjection(row)),
      };
      const revisionUpdates = await this.refreshProductDraft(
        executor,
        parent[0].travel_product_id,
        actor,
        ctx,
      );
      await this.audit.record(tx, {
        actorType: 'HUMAN',
        actorUserId: actor,
        action: 'PRICING_PACKAGE_EXCLUSIONS_REPLACED',
        entityType: 'PRICE_PACKAGE',
        entityId: packageId,
        outcome: 'SUCCESS',
        requestId: ctx.requestId,
        sourceIp: ctx.sourceIp,
        userAgent: ctx.userAgent,
        metadata: { exclusionCount: items.length },
      });
      return this.saveSnapshot(executor, scope, key, { ...result, revisionUpdates });
    });
  }

  async createPackageTier(
    packageId: string,
    input: CreatePricePackageTierDto,
    actor: string,
    key: string,
    ctx: AuditRequestContext,
  ) {
    const data = this.validateTierInput(input);
    this.assertIdempotencyKey(key);
    const id = randomUUID();
    const scope = `pricing.package.tier.create:${packageId}:${actor}`;
    const requestHash = this.hash(data);
    try {
      return await this.prisma.$transaction(async (tx) => {
        const executor = tx as unknown as PricingExecutor;
        if (await this.consumeIdempotency(executor, scope, key, requestHash, id)) {
          return this.loadSnapshot(executor, scope, key);
        }
        const pkg = await this.requirePackage(executor, packageId, true);
        if (pkg.currency !== data.currency)
          throw new BadRequestException({ code: 'CURRENCY_MISMATCH' });
        const rows = await tx.$queryRawUnsafe<TierRow[]>(
          `INSERT INTO price_package_tiers
             (id, price_package_id, min_participants, max_participants, base_amount, currency)
           VALUES ($1::uuid, $2::uuid, $3, $4, $5::numeric, $6)
           RETURNING id, price_package_id, min_participants, max_participants,
             base_amount::text AS base_amount, trim(currency) AS currency,
             to_char(created_at AT TIME ZONE 'UTC','YYYY-MM-DD"T"HH24:MI:SS.US"Z"') AS created_at,
             to_char(updated_at AT TIME ZONE 'UTC','YYYY-MM-DD"T"HH24:MI:SS.US"Z"') AS updated_at`,
          id,
          packageId,
          data.minParticipants,
          data.maxParticipants,
          data.baseAmount,
          data.currency,
        );
        const row = rows[0];
        if (!row) throw new ConflictException({ code: 'PRICE_PACKAGE_TIER_CREATE_FAILED' });
        const result = this.tierProjection(row);
        const revisionUpdates = await this.refreshProductDraft(
          executor,
          pkg.travel_product_id,
          actor,
          ctx,
        );
        await this.audit.record(tx, {
          actorType: 'HUMAN',
          actorUserId: actor,
          action: 'PRICING_PACKAGE_TIER_CREATED',
          entityType: 'PRICE_PACKAGE_TIER',
          entityId: id,
          outcome: 'SUCCESS',
          requestId: ctx.requestId,
          sourceIp: ctx.sourceIp,
          userAgent: ctx.userAgent,
          metadata: {
            packageId,
            minParticipants: data.minParticipants,
            maxParticipants: data.maxParticipants,
          },
        });
        return this.saveSnapshot(executor, scope, key, { ...result, revisionUpdates });
      });
    } catch (error) {
      this.mapTierWriteError(error);
    }
  }

  async updatePackageTier(
    packageId: string,
    tierId: string,
    input: UpdatePricePackageTierDto,
    actor: string,
    ctx: AuditRequestContext,
  ) {
    const data = this.validateTierInput(input);
    try {
      return await this.prisma.$transaction(async (tx) => {
        const pkg = await this.requirePackage(tx as unknown as PricingExecutor, packageId, true);
        if (pkg.currency !== data.currency)
          throw new BadRequestException({ code: 'CURRENCY_MISMATCH' });
        const rows = await tx.$queryRawUnsafe<TierRow[]>(
          `UPDATE price_package_tiers
           SET min_participants = $3, max_participants = $4, base_amount = $5::numeric, updated_at = clock_timestamp()
           WHERE id = $1::uuid AND price_package_id = $2::uuid AND updated_at = $6::timestamptz
           RETURNING id, price_package_id, min_participants, max_participants,
             base_amount::text AS base_amount, trim(currency) AS currency,
             to_char(created_at AT TIME ZONE 'UTC','YYYY-MM-DD"T"HH24:MI:SS.US"Z"') AS created_at,
             to_char(updated_at AT TIME ZONE 'UTC','YYYY-MM-DD"T"HH24:MI:SS.US"Z"') AS updated_at`,
          tierId,
          packageId,
          data.minParticipants,
          data.maxParticipants,
          data.baseAmount,
          input.expectedUpdatedAt,
        );
        if (!rows[0]) {
          const exists = await tx.$queryRawUnsafe<Array<{ id: string }>>(
            'SELECT id FROM price_package_tiers WHERE id = $1::uuid AND price_package_id = $2::uuid',
            tierId,
            packageId,
          );
          if (!exists[0]) throw new NotFoundException({ code: 'PRICE_PACKAGE_TIER_NOT_FOUND' });
          throw new ConflictException({ code: 'REVISION_CONFLICT' });
        }
        const result = this.tierProjection(rows[0]);
        const revisionUpdates = await this.refreshProductDraft(
          tx as unknown as PricingExecutor,
          pkg.travel_product_id,
          actor,
          ctx,
        );
        await this.audit.record(tx, {
          actorType: 'HUMAN',
          actorUserId: actor,
          action: 'PRICING_PACKAGE_TIER_UPDATED',
          entityType: 'PRICE_PACKAGE_TIER',
          entityId: tierId,
          outcome: 'SUCCESS',
          requestId: ctx.requestId,
          sourceIp: ctx.sourceIp,
          userAgent: ctx.userAgent,
          metadata: {
            packageId,
            minParticipants: data.minParticipants,
            maxParticipants: data.maxParticipants,
          },
        });
        return { ...result, revisionUpdates };
      });
    } catch (error) {
      this.mapTierWriteError(error);
    }
  }

  async deletePackageTier(
    packageId: string,
    tierId: string,
    expectedUpdatedAt: string,
    actor: string,
    ctx: AuditRequestContext,
  ) {
    if (!expectedUpdatedAt || !Number.isFinite(Date.parse(expectedUpdatedAt))) {
      throw new BadRequestException({ code: 'EXPECTED_UPDATED_AT_REQUIRED' });
    }
    try {
      return await this.prisma.$transaction(async (tx) => {
        const pkg = await this.requirePackage(tx as unknown as PricingExecutor, packageId, true);
        const rows = await tx.$queryRawUnsafe<Array<{ id: string }>>(
          `DELETE FROM price_package_tiers
           WHERE id = $1::uuid AND price_package_id = $2::uuid AND updated_at = $3::timestamptz
           RETURNING id`,
          tierId,
          packageId,
          expectedUpdatedAt,
        );
        if (!rows[0]) {
          const exists = await tx.$queryRawUnsafe<Array<{ id: string }>>(
            'SELECT id FROM price_package_tiers WHERE id = $1::uuid AND price_package_id = $2::uuid',
            tierId,
            packageId,
          );
          if (!exists[0]) throw new NotFoundException({ code: 'PRICE_PACKAGE_TIER_NOT_FOUND' });
          throw new ConflictException({ code: 'REVISION_CONFLICT' });
        }
        const revisionUpdates = await this.refreshProductDraft(
          tx as unknown as PricingExecutor,
          pkg.travel_product_id,
          actor,
          ctx,
        );
        await this.audit.record(tx, {
          actorType: 'HUMAN',
          actorUserId: actor,
          action: 'PRICING_PACKAGE_TIER_DELETED',
          entityType: 'PRICE_PACKAGE_TIER',
          entityId: tierId,
          outcome: 'SUCCESS',
          requestId: ctx.requestId,
          sourceIp: ctx.sourceIp,
          userAgent: ctx.userAgent,
          metadata: { packageId },
        });
        return { id: tierId, deleted: true, revisionUpdates };
      });
    } catch (error) {
      this.mapTierWriteError(error);
    }
  }

  private packageProjection(row: PackageSummaryRow) {
    return {
      id: row.id,
      travelProductId: row.travel_product_id,
      code: row.code,
      name: row.name,
      description: row.description,
      terms: row.terms,
      pricingMode: row.pricing_mode,
      pricingUnit: row.pricing_unit,
      minParticipants: row.min_participants,
      maxParticipants: row.max_participants,
      baseAmount: row.base_amount,
      currency: row.currency.trim(),
      isPublic: row.is_public,
      isActive: row.is_active,
      validFrom: row.valid_from,
      validUntil: row.valid_until,
      createdAt: row.created_at,
      updatedAt: row.updated_at,
    };
  }

  private validateValidityWindow(validFrom: string, validUntil?: string | null) {
    const start = Date.parse(validFrom);
    const end = validUntil ? Date.parse(validUntil) : null;
    if (!Number.isFinite(start) || (end !== null && (!Number.isFinite(end) || end <= start))) {
      throw new BadRequestException({ code: 'PRICE_PACKAGE_VALIDITY_INVALID' });
    }
  }

  private validateTierInput(input: CreatePricePackageTierDto) {
    if (
      !Number.isSafeInteger(input.minParticipants) ||
      input.minParticipants < 1 ||
      (input.maxParticipants !== undefined &&
        input.maxParticipants !== null &&
        (!Number.isSafeInteger(input.maxParticipants) ||
          input.maxParticipants < input.minParticipants)) ||
      !/^(0|[1-9][0-9]{0,11})$/.test(input.baseAmount) ||
      input.currency !== 'IDR'
    ) {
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
    if (!Array.isArray(items) || items.length > 100)
      throw new BadRequestException({ code: 'PACKAGE_INCLUSIONS_INVALID' });
    const sortOrders = new Set<number>();
    return items.map((item) => {
      const title = typeof item.title === 'string' ? item.title.trim() : '';
      const description = item.description == null ? null : item.description.trim();
      if (
        !title ||
        title.length > 180 ||
        (description !== null && description.length > 2000) ||
        typeof item.isActive !== 'boolean' ||
        !Number.isSafeInteger(item.sortOrder) ||
        item.sortOrder < 0 ||
        sortOrders.has(item.sortOrder)
      ) {
        throw new BadRequestException({ code: 'PACKAGE_INCLUSION_INVALID' });
      }
      sortOrders.add(item.sortOrder);
      return {
        title,
        description: description || null,
        isActive: item.isActive,
        sortOrder: item.sortOrder,
      };
    });
  }

  private packageInclusionProjection(row: PackageInclusionRow) {
    return {
      id: row.id,
      pricePackageId: row.price_package_id,
      title: row.title,
      description: row.description,
      sortOrder: row.sort_order,
      isActive: row.is_active,
      createdAt: row.created_at,
      updatedAt: row.updated_at,
    };
  }

  private normalizePackageExclusionItems(items: ReplacePackageExclusionsDto['items']) {
    if (!Array.isArray(items) || items.length > 100)
      throw new BadRequestException({ code: 'PACKAGE_EXCLUSIONS_INVALID' });
    const sortOrders = new Set<number>();
    return items.map((item) => {
      const title = typeof item.title === 'string' ? item.title.trim() : '';
      const description = item.description == null ? null : item.description.trim();
      if (
        !title ||
        title.length > 180 ||
        (description !== null && description.length > 2000) ||
        typeof item.isActive !== 'boolean' ||
        !Number.isSafeInteger(item.sortOrder) ||
        item.sortOrder < 0 ||
        sortOrders.has(item.sortOrder)
      ) {
        throw new BadRequestException({ code: 'PACKAGE_EXCLUSION_INVALID' });
      }
      sortOrders.add(item.sortOrder);
      return {
        title,
        description: description || null,
        isActive: item.isActive,
        sortOrder: item.sortOrder,
      };
    });
  }

  private packageExclusionProjection(row: PackageExclusionRow) {
    return {
      id: row.id,
      pricePackageId: row.price_package_id,
      title: row.title,
      description: row.description,
      sortOrder: row.sort_order,
      isActive: row.is_active,
      createdAt: row.created_at,
      updatedAt: row.updated_at,
    };
  }

  private tierProjection(row: TierRow) {
    return {
      id: row.id,
      pricePackageId: row.price_package_id,
      minParticipants: row.min_participants,
      maxParticipants: row.max_participants,
      baseAmount: row.base_amount,
      currency: row.currency.trim(),
      createdAt: row.created_at,
      updatedAt: row.updated_at,
    };
  }

  private mapPackageWriteError(error: unknown): never {
    const message = error instanceof Error ? error.message : String(error);
    if (
      message.includes('price_packages_travel_product_id_code_key') ||
      message.includes('price_packages_travel_product_id_code')
    ) {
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
