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
  MeetingPointRow,
  PackageMeetingPointPriceRow,
} from './pricing.base.js';
import type {
  CreateMeetingPointDto,
  ReplacePackageMeetingPointPricesDto,
  UpdateMeetingPointDto,
} from './dto/pricing.dto.js';

@Injectable()
export class MeetingPointPricingService extends CatalogPricingBase {
  constructor(
    prisma: PrismaService,
    audit: AuditService,
    revisions?: TravelProductRevisionCoordinator,
  ) {
    super(prisma, audit, revisions);
  }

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
      filters.isActive ?? null,
      filters.search?.trim() || null,
    );
    return rows.map((row) => this.meetingPointProjection(row));
  }

  async createMeetingPoint(
    input: CreateMeetingPointDto,
    actor: string,
    key: string,
    ctx: AuditRequestContext,
  ) {
    this.assertIdempotencyKey(key);
    const data = this.normalizeMeetingPointInput(input);
    const id = randomUUID();
    const scope = `pricing.meeting_point.create:${actor}`;
    const requestHash = this.hash(data);
    try {
      return await this.prisma.$transaction(async (tx) => {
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
          id,
          data.code,
          data.name,
          data.description,
          data.address,
          data.latitude,
          data.longitude,
          data.mapUrl,
          data.meetingInstructions,
        );
        if (!rows[0]) throw new ConflictException({ code: 'MEETING_POINT_CREATE_FAILED' });
        const result = this.meetingPointProjection(rows[0]);

        await this.audit.record(tx, {
          actorType: 'HUMAN',
          actorUserId: actor,
          action: 'PRICING_MEETING_POINT_CREATED',
          entityType: 'MEETING_POINT',
          entityId: id,
          outcome: 'SUCCESS',
          requestId: ctx.requestId,
          sourceIp: ctx.sourceIp,
          userAgent: ctx.userAgent,
          metadata: { code: data.code },
        });
        return this.saveSnapshot(executor, scope, key, { ...result, revisionUpdates: [] });
      });
    } catch (error) {
      this.mapCatalogWriteError(error, 'MEETING_POINT');
    }
  }

  async updateMeetingPoint(
    id: string,
    input: UpdateMeetingPointDto,
    actor: string,
    ctx: AuditRequestContext,
  ) {
    if (!Number.isFinite(Date.parse(input.expectedUpdatedAt))) {
      throw new BadRequestException({ code: 'EXPECTED_UPDATED_AT_REQUIRED' });
    }
    const data = this.normalizeMeetingPointInput({ ...input, code: 'UPDATE' });
    try {
      return await this.prisma.$transaction(async (tx) => {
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
          id,
          data.name,
          data.description,
          data.address,
          data.latitude,
          data.longitude,
          data.mapUrl,
          data.meetingInstructions,
          input.isActive,
          input.expectedUpdatedAt,
        );
        if (!rows[0]) {
          const exists = await tx.$queryRawUnsafe<Array<{ id: string }>>(
            'SELECT id FROM meeting_points WHERE id = $1::uuid',
            id,
          );
          if (!exists[0]) throw new NotFoundException({ code: 'MEETING_POINT_NOT_FOUND' });
          throw new ConflictException({ code: 'REVISION_CONFLICT' });
        }
        const result = this.meetingPointProjection(rows[0]);
        const revisionUpdates = await this.refreshMeetingPointDrafts(
          tx as unknown as PricingExecutor,
          id,
          actor,
          ctx,
        );
        await this.audit.record(tx, {
          actorType: 'HUMAN',
          actorUserId: actor,
          action: 'PRICING_MEETING_POINT_UPDATED',
          entityType: 'MEETING_POINT',
          entityId: id,
          outcome: 'SUCCESS',
          requestId: ctx.requestId,
          sourceIp: ctx.sourceIp,
          userAgent: ctx.userAgent,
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
    return rows.map((row) => this.packageMeetingPointProjection(row));
  }

  async replacePackageMeetingPointPrices(
    packageId: string,
    input: ReplacePackageMeetingPointPricesDto,
    actor: string,
    ctx: AuditRequestContext,
  ) {
    const items = this.normalizePackageMeetingPointItems(input.items);
    try {
      return await this.prisma.$transaction(async (tx) => {
        const pkg = await this.requirePackage(tx as unknown as PricingExecutor, packageId, true);
        for (const item of items) {
          if (item.currency !== pkg.currency)
            throw new BadRequestException({ code: 'CURRENCY_MISMATCH' });
          const meetingPoint = await tx.$queryRawUnsafe<Array<{ id: string }>>(
            'SELECT id FROM meeting_points WHERE id = $1::uuid AND is_active = TRUE',
            item.meetingPointId,
          );
          if (!meetingPoint[0])
            throw new BadRequestException({ code: 'MEETING_POINT_NOT_AVAILABLE' });
        }
        if (items.length === 0) {
          await tx.$executeRawUnsafe(
            'DELETE FROM package_meeting_point_prices WHERE price_package_id = $1::uuid',
            packageId,
          );
        } else {
          await tx.$executeRawUnsafe(
            'DELETE FROM package_meeting_point_prices WHERE price_package_id = $1::uuid AND NOT (meeting_point_id = ANY($2::uuid[]))',
            packageId,
            items.map((item) => item.meetingPointId),
          );
        }
        for (const item of items) {
          await tx.$executeRawUnsafe(
            `INSERT INTO package_meeting_point_prices (id, price_package_id, meeting_point_id, amount, currency)
           VALUES ($1::uuid, $2::uuid, $3::uuid, $4::numeric, $5)
           ON CONFLICT (price_package_id, meeting_point_id)
           DO UPDATE SET amount = EXCLUDED.amount, currency = EXCLUDED.currency`,
            randomUUID(),
            packageId,
            item.meetingPointId,
            item.additionalFeePerParticipant,
            item.currency,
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
        const revisionUpdates = await this.refreshProductDraft(
          tx as unknown as PricingExecutor,
          pkg.travel_product_id,
          actor,
          ctx,
        );
        await this.audit.record(tx, {
          actorType: 'HUMAN',
          actorUserId: actor,
          action: 'PRICING_PACKAGE_MEETING_POINTS_REPLACED',
          entityType: 'PRICE_PACKAGE',
          entityId: packageId,
          outcome: 'SUCCESS',
          requestId: ctx.requestId,
          sourceIp: ctx.sourceIp,
          userAgent: ctx.userAgent,
          metadata: { meetingPointCount: items.length },
        });
        return {
          items: rows.map((row) => this.packageMeetingPointProjection(row)),
          revisionUpdates,
        };
      });
    } catch (error) {
      this.mapCatalogWriteError(error, 'MEETING_POINT');
    }
  }

  private normalizeMeetingPointInput(
    input: CreateMeetingPointDto | (UpdateMeetingPointDto & { code: string }),
  ) {
    const latitude = input.latitude ?? null;
    const longitude = input.longitude ?? null;
    if (
      (latitude === null) !== (longitude === null) ||
      (latitude !== null && (latitude < -90 || latitude > 90)) ||
      (longitude !== null && (longitude < -180 || longitude > 180))
    ) {
      throw new BadRequestException({ code: 'MEETING_POINT_COORDINATES_INVALID' });
    }
    return {
      code: 'code' in input ? input.code : undefined,
      name: input.name,
      description: input.description ?? null,
      address: input.address,
      latitude,
      longitude,
      mapUrl: input.mapUrl ?? null,
      meetingInstructions: input.meetingInstructions ?? null,
    };
  }

  private normalizePackageMeetingPointItems(items: ReplacePackageMeetingPointPricesDto['items']) {
    if (!Array.isArray(items) || items.length > 100)
      throw new BadRequestException({ code: 'PACKAGE_MEETING_POINT_INVALID' });
    const seen = new Set<string>();
    return items.map((item) => {
      if (
        !item ||
        !item.meetingPointId ||
        !/^(0|[1-9][0-9]{0,11})$/.test(item.additionalFeePerParticipant) ||
        item.currency !== 'IDR' ||
        seen.has(item.meetingPointId)
      ) {
        throw new BadRequestException({ code: 'PACKAGE_MEETING_POINT_INVALID' });
      }
      seen.add(item.meetingPointId);
      return item;
    });
  }

  private meetingPointProjection(row: MeetingPointRow) {
    return {
      id: row.id,
      code: row.code,
      name: row.name,
      description: row.description,
      address: row.address,
      latitude: row.latitude,
      longitude: row.longitude,
      mapUrl: row.map_url,
      meetingInstructions: row.meeting_instructions,
      isActive: row.is_active,
      createdAt: row.created_at,
      updatedAt: row.updated_at,
    };
  }

  private packageMeetingPointProjection(row: PackageMeetingPointPriceRow) {
    return {
      id: row.id,
      pricePackageId: row.price_package_id,
      meetingPointId: row.meeting_point_id,
      code: row.code,
      name: row.name,
      address: row.address,
      additionalFeePerParticipant: row.amount,
      currency: row.currency.trim(),
      isActive: row.is_active,
    };
  }
}
