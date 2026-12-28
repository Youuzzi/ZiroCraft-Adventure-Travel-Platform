import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
  UnprocessableEntityException,
} from '@nestjs/common';
import { createHash, randomUUID } from 'node:crypto';
import { PrismaService } from '@zirocraft/database';
import type { AuditRequestContext } from '../../common/request-context.js';
import { AuditService } from '../identity-access/audit/audit.service.js';
import type { CreateDepartureDto } from './create-departure.dto.js';
import type { UpdateDepartureDto } from './update-departure.dto.js';
import type { ReplaceDepartureMeetingPointsDto } from './replace-departure-meeting-points.dto.js';

type DepartureSummary = {
  id: string;
  departureReference: string;
  travelProductId: string;
  productSlug: string;
  productTitle: string;
  pricePackageId: string | null;
  packageName: string | null;
  startsAt: Date;
  endsAt: Date;
  bookingOpensAt: Date;
  bookingClosesAt: Date;
  status: string;
  capacityUnit: string;
  capacityTotal: number;
  capacityAllocated: number;
  capacityAvailable: number;
  updatedAt: Date;
};

type DepartureDetail = DepartureSummary & {
  meetingPoints: Array<{
    meetingPointId: string;
    code: string;
    name: string;
    address: string | null;
    pricePackageId: string;
    itineraryVariantId: string | null;
  }>;
  capacitySummary: {
    activeAllocationCount: number;
    allocatedUnits: number;
  };
};

const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

@Injectable()
export class DepartureManagementService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
  ) {}

  async create(
    input: CreateDepartureDto,
    idempotencyKey: string | undefined,
    actor: string,
    ctx: AuditRequestContext,
  ): Promise<{ data: DepartureSummary }> {
    const key = idempotencyKey?.trim();
    if (!key || key.length > 200)
      throw new BadRequestException({ code: 'IDEMPOTENCY_KEY_REQUIRED' });

    const startsAt = new Date(input.startsAt);
    const endsAt = new Date(input.endsAt);
    const bookingOpensAt = new Date(input.bookingOpensAt);
    const bookingClosesAt = new Date(input.bookingClosesAt);
    if (
      ![startsAt, endsAt, bookingOpensAt, bookingClosesAt].every((value) =>
        Number.isFinite(value.getTime()),
      )
    ) {
      throw new BadRequestException({ code: 'DEPARTURE_SCHEDULE_INVALID' });
    }
    if (
      endsAt.getTime() <= startsAt.getTime() ||
      bookingOpensAt.getTime() >= bookingClosesAt.getTime() ||
      bookingClosesAt.getTime() > startsAt.getTime()
    ) {
      throw new BadRequestException({ code: 'DEPARTURE_SCHEDULE_INVALID' });
    }
    if (!Number.isInteger(input.capacityTotal) || input.capacityTotal < 1) {
      throw new BadRequestException({ code: 'DEPARTURE_CAPACITY_INVALID' });
    }

    const normalized = {
      travelProductId: input.travelProductId,
      pricePackageId: input.pricePackageId ?? null,
      startsAt: startsAt.toISOString(),
      endsAt: endsAt.toISOString(),
      bookingOpensAt: bookingOpensAt.toISOString(),
      bookingClosesAt: bookingClosesAt.toISOString(),
      capacityUnit: input.capacityUnit,
      capacityTotal: input.capacityTotal,
    };
    const requestHash = createHash('sha256').update(JSON.stringify(normalized)).digest('hex');
    const scope = `scheduling.departure.create:${actor}`;
    const id = randomUUID();
    const idempotencyRecordId = randomUUID();
    const departureReference = `DEP-${id.replaceAll('-', '').slice(0, 20).toUpperCase()}`;

    return this.prisma.$transaction(async (tx) => {
      await tx.$queryRawUnsafe<Array<{ acquired: number }>>(
        'WITH lock_result AS MATERIALIZED (SELECT pg_advisory_xact_lock(hashtextextended($1,0))) SELECT 1 AS acquired FROM lock_result',
        `${scope}:${key}`,
      );
      const insertedKey = await tx.$queryRawUnsafe<Array<{ id: string }>>(
        `INSERT INTO idempotency_records
           (id, scope, idempotency_key, request_hash, response_reference, expires_at)
         VALUES ($1::uuid, $2, $3, $4, $5::uuid, clock_timestamp() + INTERVAL '24 hours')
         ON CONFLICT (scope, idempotency_key) DO NOTHING
         RETURNING id`,
        idempotencyRecordId,
        scope,
        key,
        requestHash,
        id,
      );
      if (!insertedKey[0]) {
        const previous = await tx.$queryRawUnsafe<
          Array<{
            request_hash: string;
            expired: boolean;
            response_snapshot: unknown | null;
          }>
        >(
          `SELECT request_hash, expires_at <= clock_timestamp() AS expired, response_snapshot
           FROM idempotency_records WHERE scope = $1 AND idempotency_key = $2`,
          scope,
          key,
        );
        if (!previous[0] || previous[0].expired)
          throw new ConflictException({ code: 'IDEMPOTENCY_KEY_EXPIRED' });
        if (previous[0].request_hash !== requestHash)
          throw new ConflictException({ code: 'IDEMPOTENCY_CONFLICT' });
        if (previous[0].response_snapshot === null)
          throw new ConflictException({ code: 'IDEMPOTENCY_RESULT_UNAVAILABLE' });
        return previous[0].response_snapshot as { data: DepartureSummary };
      }

      const products = await tx.$queryRawUnsafe<
        Array<{
          id: string;
          participationType: string;
          slug: string;
          productTitle: string;
        }>
      >(
        `SELECT product.id, product.participation_type AS "participationType", product.slug,
                COALESCE(revision.content_snapshot->'content'->>'title', product.slug) AS "productTitle"
         FROM travel_products product
         LEFT JOIN travel_product_revisions revision
           ON revision.id = product.published_revision_id
          AND revision.travel_product_id = product.id
          AND revision.publication_state = 'PUBLISHED'
         WHERE product.id = $1::uuid
         FOR SHARE OF product`,
        input.travelProductId,
      );
      const product = products[0];
      if (!product) throw new NotFoundException({ code: 'TRAVEL_PRODUCT_NOT_FOUND' });
      const expectedCapacityUnit =
        product.participationType === 'OPEN_TRIP'
          ? 'PARTICIPANT'
          : product.participationType === 'PRIVATE_TRIP'
            ? 'PARTICIPANT'
            : null;
      if (!expectedCapacityUnit || input.capacityUnit !== expectedCapacityUnit) {
        throw new UnprocessableEntityException({ code: 'DEPARTURE_CAPACITY_UNIT_INVALID' });
      }

      let packageName: string | null = null;
      if (input.pricePackageId) {
        const packages = await tx.$queryRawUnsafe<Array<{ id: string; name: string }>>(
          `SELECT id, name FROM price_packages
           WHERE id = $1::uuid AND travel_product_id = $2::uuid AND is_active = TRUE
           FOR SHARE`,
          input.pricePackageId,
          input.travelProductId,
        );
        if (!packages[0]) throw new NotFoundException({ code: 'ACTIVE_PRICE_PACKAGE_NOT_FOUND' });
        packageName = packages[0].name;
      }

      const rows = await tx.$queryRawUnsafe<
        Array<{
          id: string;
          departureReference: string;
          travelProductId: string;
          pricePackageId: string | null;
          startsAt: Date;
          endsAt: Date;
          bookingOpensAt: Date;
          bookingClosesAt: Date;
          status: string;
          capacityUnit: string;
          capacityTotal: number;
          capacityAllocated: number;
          updatedAt: Date;
        }>
      >(
        `INSERT INTO departures (
           id, departure_reference, travel_product_id, price_package_id,
           starts_at, ends_at, booking_opens_at, booking_closes_at,
           status, capacity_unit, capacity_total, capacity_allocated, created_at, updated_at
         )
         VALUES ($1::uuid, $2, $3::uuid, $4::uuid, $5::timestamptz, $6::timestamptz,
                 $7::timestamptz, $8::timestamptz, 'DRAFT', $9, $10, 0, NOW(), NOW())
         RETURNING id, departure_reference AS "departureReference",
           travel_product_id AS "travelProductId", price_package_id AS "pricePackageId",
           starts_at AS "startsAt", ends_at AS "endsAt",
           booking_opens_at AS "bookingOpensAt", booking_closes_at AS "bookingClosesAt",
           status, capacity_unit AS "capacityUnit", capacity_total AS "capacityTotal",
           capacity_allocated AS "capacityAllocated", updated_at AS "updatedAt"`,
        id,
        departureReference,
        input.travelProductId,
        input.pricePackageId ?? null,
        startsAt.toISOString(),
        endsAt.toISOString(),
        bookingOpensAt.toISOString(),
        bookingClosesAt.toISOString(),
        input.capacityUnit,
        input.capacityTotal,
      );
      if (!rows[0]) throw new ConflictException({ code: 'DEPARTURE_CREATE_FAILED' });
      const row = rows[0];
      const result: DepartureSummary = {
        ...row,
        productSlug: product.slug,
        productTitle: product.productTitle,
        packageName,
        capacityAvailable: row.capacityTotal - row.capacityAllocated,
      };
      const response = { data: result };
      await this.audit.record(tx, {
        actorType: 'HUMAN',
        actorUserId: actor,
        action: 'SCHEDULING_DEPARTURE_CREATED',
        entityType: 'DEPARTURE',
        entityId: row.id,
        outcome: 'SUCCESS',
        requestId: ctx.requestId,
        sourceIp: ctx.sourceIp,
        userAgent: ctx.userAgent,
        metadata: {
          travelProductId: input.travelProductId,
          pricePackageId: input.pricePackageId ?? null,
          capacityUnit: input.capacityUnit,
          capacityTotal: input.capacityTotal,
        },
      });
      const saved = await tx.$executeRawUnsafe(
        'UPDATE idempotency_records SET response_snapshot = $1::jsonb WHERE scope = $2 AND idempotency_key = $3 AND response_snapshot IS NULL',
        JSON.stringify(response),
        scope,
        key,
      );
      if (saved !== 1) throw new ConflictException({ code: 'IDEMPOTENCY_RESULT_UNAVAILABLE' });
      return response;
    });
  }

  async list(filters: {
    product?: string;
    pricePackage?: string;
    from?: string;
    to?: string;
    status?: string;
  }): Promise<{ data: DepartureSummary[] }> {
    if (filters.product !== undefined && !uuidPattern.test(filters.product)) {
      throw new BadRequestException({ code: 'SCHEDULING_PRODUCT_FILTER_INVALID' });
    }
    if (filters.pricePackage !== undefined && !uuidPattern.test(filters.pricePackage)) {
      throw new BadRequestException({ code: 'SCHEDULING_PACKAGE_FILTER_INVALID' });
    }
    const from = filters.from === undefined ? null : new Date(filters.from);
    const to = filters.to === undefined ? null : new Date(filters.to);
    if (
      (from && !Number.isFinite(from.getTime())) ||
      (to && !Number.isFinite(to.getTime())) ||
      (from && to && from.getTime() > to.getTime())
    ) {
      throw new BadRequestException({ code: 'SCHEDULING_DATE_RANGE_INVALID' });
    }
    const status = filters.status?.trim().toUpperCase() ?? null;
    if (status !== null && !/^[A-Z_]{2,24}$/.test(status)) {
      throw new BadRequestException({ code: 'SCHEDULING_STATUS_FILTER_INVALID' });
    }

    const rows = await this.prisma.$queryRawUnsafe<DepartureSummary[]>(
      'SELECT departure.id, departure.departure_reference AS "departureReference", ' +
        'departure.travel_product_id AS "travelProductId", product.slug AS "productSlug", ' +
        "COALESCE(revision.content_snapshot->'content'->>'title', product.slug) AS \"productTitle\", " +
        'departure.price_package_id AS "pricePackageId", price_package.name AS "packageName", ' +
        'departure.starts_at AS "startsAt", departure.ends_at AS "endsAt", ' +
        'departure.booking_opens_at AS "bookingOpensAt", departure.booking_closes_at AS "bookingClosesAt", ' +
        'departure.status, departure.capacity_unit AS "capacityUnit", ' +
        'departure.capacity_total AS "capacityTotal", departure.capacity_allocated AS "capacityAllocated", ' +
        'departure.capacity_total - departure.capacity_allocated AS "capacityAvailable", ' +
        'departure.updated_at AS "updatedAt" FROM departures departure ' +
        'INNER JOIN travel_products product ON product.id = departure.travel_product_id ' +
        'LEFT JOIN travel_product_revisions revision ON revision.id = product.published_revision_id ' +
        "AND revision.travel_product_id = product.id AND revision.publication_state = 'PUBLISHED' " +
        'LEFT JOIN price_packages price_package ON price_package.id = departure.price_package_id ' +
        'WHERE ($1::uuid IS NULL OR departure.travel_product_id = $1::uuid) ' +
        'AND ($2::uuid IS NULL OR departure.price_package_id = $2::uuid) ' +
        'AND ($3::timestamptz IS NULL OR departure.starts_at >= $3::timestamptz) ' +
        'AND ($4::timestamptz IS NULL OR departure.starts_at <= $4::timestamptz) ' +
        'AND ($5::text IS NULL OR departure.status = $5) ' +
        'ORDER BY departure.starts_at ASC, departure.id LIMIT 200',
      filters.product ?? null,
      filters.pricePackage ?? null,
      from,
      to,
      status,
    );
    return { data: rows };
  }

  async update(
    id: string,
    input: UpdateDepartureDto,
    idempotencyKey: string | undefined,
    actor: string,
    ctx: AuditRequestContext,
  ): Promise<{ data: DepartureSummary }> {
    if (!uuidPattern.test(id))
      throw new BadRequestException({ code: 'SCHEDULING_DEPARTURE_ID_INVALID' });
    const key = idempotencyKey?.trim();
    if (!key || key.length > 200)
      throw new BadRequestException({ code: 'IDEMPOTENCY_KEY_REQUIRED' });
    const expectedUpdatedAt = new Date(input.expectedUpdatedAt);
    if (!Number.isFinite(expectedUpdatedAt.getTime())) {
      throw new BadRequestException({ code: 'INVALID_REQUEST' });
    }
    if (
      input.startsAt === undefined &&
      input.endsAt === undefined &&
      input.bookingOpensAt === undefined &&
      input.bookingClosesAt === undefined &&
      input.capacityTotal === undefined &&
      input.status === undefined
    ) {
      throw new BadRequestException({ code: 'INVALID_REQUEST' });
    }

    const normalized = {
      departureId: id,
      expectedUpdatedAt: expectedUpdatedAt.toISOString(),
      startsAt: input.startsAt ?? null,
      endsAt: input.endsAt ?? null,
      bookingOpensAt: input.bookingOpensAt ?? null,
      bookingClosesAt: input.bookingClosesAt ?? null,
      capacityTotal: input.capacityTotal ?? null,
      status: input.status ?? null,
    };
    const requestHash = createHash('sha256').update(JSON.stringify(normalized)).digest('hex');
    const scope = `scheduling.departure.update:${actor}:${id}`;
    const idempotencyRecordId = randomUUID();

    return this.prisma.$transaction(async (tx) => {
      await tx.$queryRawUnsafe<Array<{ acquired: number }>>(
        'WITH lock_result AS MATERIALIZED (SELECT pg_advisory_xact_lock(hashtextextended($1,0))) SELECT 1 AS acquired FROM lock_result',
        `${scope}:${key}`,
      );
      const insertedKey = await tx.$queryRawUnsafe<Array<{ id: string }>>(
        `INSERT INTO idempotency_records
           (id, scope, idempotency_key, request_hash, response_reference, expires_at)
         VALUES ($1::uuid, $2, $3, $4, $5::uuid, clock_timestamp() + INTERVAL '24 hours')
         ON CONFLICT (scope, idempotency_key) DO NOTHING
         RETURNING id`,
        idempotencyRecordId,
        scope,
        key,
        requestHash,
        id,
      );
      if (!insertedKey[0]) {
        const previous = await tx.$queryRawUnsafe<
          Array<{
            request_hash: string;
            expired: boolean;
            response_snapshot: unknown | null;
          }>
        >(
          `SELECT request_hash, expires_at <= clock_timestamp() AS expired, response_snapshot
           FROM idempotency_records WHERE scope = $1 AND idempotency_key = $2`,
          scope,
          key,
        );
        if (!previous[0] || previous[0].expired)
          throw new ConflictException({ code: 'IDEMPOTENCY_KEY_EXPIRED' });
        if (previous[0].request_hash !== requestHash)
          throw new ConflictException({ code: 'IDEMPOTENCY_CONFLICT' });
        if (previous[0].response_snapshot === null)
          throw new ConflictException({ code: 'IDEMPOTENCY_RESULT_UNAVAILABLE' });
        return previous[0].response_snapshot as { data: DepartureSummary };
      }

      const currentRows = await tx.$queryRawUnsafe<
        Array<{
          id: string;
          travelProductId: string;
          pricePackageId: string | null;
          productSlug: string;
          productTitle: string;
          packageName: string | null;
          startsAt: Date;
          endsAt: Date;
          bookingOpensAt: Date;
          bookingClosesAt: Date;
          status: string;
          capacityUnit: string;
          capacityTotal: number;
          capacityAllocated: number;
          updatedAt: Date;
        }>
      >(
        `SELECT departure.id,
                departure.travel_product_id AS "travelProductId",
                departure.price_package_id AS "pricePackageId",
                product.slug AS "productSlug",
                COALESCE(revision.content_snapshot->'content'->>'title', product.slug) AS "productTitle",
                price_package.name AS "packageName",
                departure.starts_at AS "startsAt",
                departure.ends_at AS "endsAt",
                departure.booking_opens_at AS "bookingOpensAt",
                departure.booking_closes_at AS "bookingClosesAt",
                departure.status,
                departure.capacity_unit AS "capacityUnit",
                departure.capacity_total AS "capacityTotal",
                departure.capacity_allocated AS "capacityAllocated",
                departure.updated_at AS "updatedAt"
         FROM departures departure
         INNER JOIN travel_products product ON product.id = departure.travel_product_id
         LEFT JOIN travel_product_revisions revision
           ON revision.id = product.published_revision_id
          AND revision.travel_product_id = product.id
          AND revision.publication_state = 'PUBLISHED'
         LEFT JOIN price_packages price_package ON price_package.id = departure.price_package_id
         WHERE departure.id = $1::uuid
         FOR UPDATE OF departure`,
        id,
      );
      const current = currentRows[0];
      if (!current) throw new NotFoundException({ code: 'DEPARTURE_NOT_FOUND' });
      if (new Date(current.updatedAt).getTime() !== expectedUpdatedAt.getTime()) {
        throw new ConflictException({ code: 'REVISION_CONFLICT' });
      }
      if (current.status !== 'DRAFT' && current.status !== 'PUBLISHED') {
        throw new ConflictException({ code: 'DEPARTURE_TRANSITION_INVALID' });
      }

      const allocationRows = await tx.$queryRawUnsafe<
        Array<{
          activeAllocationCount: number;
          allocatedUnits: number;
        }>
      >(
        `SELECT COUNT(*)::int AS "activeAllocationCount",
                COALESCE(SUM(capacity_units), 0)::int AS "allocatedUnits"
         FROM capacity_allocations
         WHERE departure_id = $1::uuid AND status = 'ACTIVE'`,
        id,
      );
      const allocation = allocationRows[0] ?? { activeAllocationCount: 0, allocatedUnits: 0 };
      if (allocation.allocatedUnits !== current.capacityAllocated) {
        throw new ConflictException({ code: 'CAPACITY_RECONCILIATION_REQUIRED' });
      }

      const startsAt = input.startsAt ? new Date(input.startsAt) : current.startsAt;
      const endsAt = input.endsAt ? new Date(input.endsAt) : current.endsAt;
      const bookingOpensAt = input.bookingOpensAt
        ? new Date(input.bookingOpensAt)
        : current.bookingOpensAt;
      const bookingClosesAt = input.bookingClosesAt
        ? new Date(input.bookingClosesAt)
        : current.bookingClosesAt;
      if (
        ![startsAt, endsAt, bookingOpensAt, bookingClosesAt].every((value) =>
          Number.isFinite(value.getTime()),
        ) ||
        endsAt.getTime() <= startsAt.getTime() ||
        bookingOpensAt.getTime() >= bookingClosesAt.getTime() ||
        bookingClosesAt.getTime() > startsAt.getTime()
      ) {
        throw new BadRequestException({ code: 'DEPARTURE_SCHEDULE_INVALID' });
      }
      const scheduleChanged =
        startsAt.getTime() !== new Date(current.startsAt).getTime() ||
        endsAt.getTime() !== new Date(current.endsAt).getTime() ||
        bookingOpensAt.getTime() !== new Date(current.bookingOpensAt).getTime() ||
        bookingClosesAt.getTime() !== new Date(current.bookingClosesAt).getTime();
      if (scheduleChanged && allocation.activeAllocationCount > 0) {
        throw new ConflictException({ code: 'DEPARTURE_HAS_ACTIVE_ALLOCATIONS' });
      }

      const capacityTotal = input.capacityTotal ?? current.capacityTotal;
      if (!Number.isInteger(capacityTotal) || capacityTotal < 1) {
        throw new BadRequestException({ code: 'DEPARTURE_CAPACITY_INVALID' });
      }
      if (capacityTotal < allocation.allocatedUnits) {
        throw new ConflictException({ code: 'CAPACITY_REDUCTION_BELOW_ALLOCATION' });
      }

      let status = current.status;
      if (input.status === 'PUBLISHED') {
        if (current.status !== 'DRAFT')
          throw new ConflictException({ code: 'DEPARTURE_TRANSITION_INVALID' });
        const products = await tx.$queryRawUnsafe<
          Array<{
            participationType: string;
            status: string;
            publicationState: string | null;
          }>
        >(
          `SELECT product.participation_type AS "participationType",
                  product.status,
                  revision.publication_state AS "publicationState"
           FROM travel_products product
           LEFT JOIN travel_product_revisions revision
             ON revision.id = product.published_revision_id
            AND revision.travel_product_id = product.id
           WHERE product.id = $1::uuid
           FOR SHARE OF product`,
          current.travelProductId,
        );
        const product = products[0];
        const expectedCapacityUnit =
          product?.participationType === 'OPEN_TRIP'
            ? 'PARTICIPANT'
            : product?.participationType === 'PRIVATE_TRIP'
              ? 'PARTICIPANT'
              : null;
        if (
          !product ||
          product.status !== 'PUBLISHED' ||
          product.publicationState !== 'PUBLISHED'
        ) {
          throw new UnprocessableEntityException({ code: 'TRAVEL_PRODUCT_NOT_PUBLISHED' });
        }
        if (!expectedCapacityUnit || current.capacityUnit !== expectedCapacityUnit) {
          throw new UnprocessableEntityException({ code: 'DEPARTURE_CAPACITY_UNIT_INVALID' });
        }
        if (current.pricePackageId) {
          const packages = await tx.$queryRawUnsafe<Array<{ id: string }>>(
            `SELECT package.id
             FROM price_packages package
             WHERE package.id = $1::uuid
               AND package.travel_product_id = $2::uuid
               AND package.is_active = TRUE
               AND package.is_public = TRUE
               AND package.valid_from <= $3::timestamptz
               AND (package.valid_until IS NULL OR package.valid_until >= $4::timestamptz)
               AND EXISTS (SELECT 1 FROM price_package_tiers tier WHERE tier.price_package_id = package.id)
             FOR SHARE OF package`,
            current.pricePackageId,
            current.travelProductId,
            bookingOpensAt.toISOString(),
            startsAt.toISOString(),
          );
          if (!packages[0])
            throw new UnprocessableEntityException({ code: 'PACKAGE_NOT_BOOKABLE' });
        } else {
          const packages = await tx.$queryRawUnsafe<Array<{ hasBookablePackage: boolean }>>(
            `SELECT EXISTS (
               SELECT 1 FROM price_packages package
               WHERE package.travel_product_id = $1::uuid
                 AND package.is_active = TRUE
                 AND package.is_public = TRUE
                 AND package.valid_from <= $2::timestamptz
                 AND (package.valid_until IS NULL OR package.valid_until >= $3::timestamptz)
                 AND EXISTS (SELECT 1 FROM price_package_tiers tier WHERE tier.price_package_id = package.id)
             ) AS "hasBookablePackage"`,
            current.travelProductId,
            bookingOpensAt.toISOString(),
            startsAt.toISOString(),
          );
          if (!packages[0]?.hasBookablePackage)
            throw new ConflictException({ code: 'PACKAGE_NOT_BOOKABLE' });
        }
        status = 'PUBLISHED';
      }

      const rows = await tx.$queryRawUnsafe<
        Array<{
          id: string;
          departureReference: string;
          travelProductId: string;
          pricePackageId: string | null;
          startsAt: Date;
          endsAt: Date;
          bookingOpensAt: Date;
          bookingClosesAt: Date;
          status: string;
          capacityUnit: string;
          capacityTotal: number;
          capacityAllocated: number;
          updatedAt: Date;
        }>
      >(
        `UPDATE departures
         SET starts_at = $1::timestamptz,
             ends_at = $2::timestamptz,
             booking_opens_at = $3::timestamptz,
             booking_closes_at = $4::timestamptz,
             capacity_total = $5,
             status = $6,
             updated_at = date_trunc('milliseconds', clock_timestamp())
         WHERE id = $7::uuid
         RETURNING id, departure_reference AS "departureReference",
           travel_product_id AS "travelProductId", price_package_id AS "pricePackageId",
           starts_at AS "startsAt", ends_at AS "endsAt",
           booking_opens_at AS "bookingOpensAt", booking_closes_at AS "bookingClosesAt",
           status, capacity_unit AS "capacityUnit", capacity_total AS "capacityTotal",
           capacity_allocated AS "capacityAllocated", updated_at AS "updatedAt"`,
        startsAt.toISOString(),
        endsAt.toISOString(),
        bookingOpensAt.toISOString(),
        bookingClosesAt.toISOString(),
        capacityTotal,
        status,
        id,
      );
      if (!rows[0]) throw new ConflictException({ code: 'DEPARTURE_UPDATE_FAILED' });
      const row = rows[0];
      const response = {
        data: {
          ...row,
          productSlug: current.productSlug,
          productTitle: current.productTitle,
          packageName: current.packageName,
          capacityAvailable: row.capacityTotal - row.capacityAllocated,
        } satisfies DepartureSummary,
      };
      await this.audit.record(tx, {
        actorType: 'HUMAN',
        actorUserId: actor,
        action: 'SCHEDULING_DEPARTURE_UPDATED',
        entityType: 'DEPARTURE',
        entityId: row.id,
        outcome: 'SUCCESS',
        requestId: ctx.requestId,
        sourceIp: ctx.sourceIp,
        userAgent: ctx.userAgent,
        metadata: {
          fromStatus: current.status,
          toStatus: status,
          fromCapacityTotal: current.capacityTotal,
          toCapacityTotal: capacityTotal,
          activeAllocationCount: allocation.activeAllocationCount,
          scheduleChanged,
        },
      });
      const saved = await tx.$executeRawUnsafe(
        'UPDATE idempotency_records SET response_snapshot = $1::jsonb WHERE scope = $2 AND idempotency_key = $3 AND response_snapshot IS NULL',
        JSON.stringify(response),
        scope,
        key,
      );
      if (saved !== 1) throw new ConflictException({ code: 'IDEMPOTENCY_RESULT_UNAVAILABLE' });
      return response;
    });
  }

  async replaceMeetingPoints(
    id: string,
    input: ReplaceDepartureMeetingPointsDto,
    idempotencyKey: string | undefined,
    actor: string,
    ctx: AuditRequestContext,
  ): Promise<{
    data: {
      departureId: string;
      updatedAt: Date;
      items: Array<{
        pricePackageId: string;
        packageName: string;
        meetingPointId: string;
        code: string;
        name: string;
        address: string | null;
        itineraryVariantId: string | null;
      }>;
    };
  }> {
    if (!uuidPattern.test(id))
      throw new BadRequestException({ code: 'SCHEDULING_DEPARTURE_ID_INVALID' });
    const key = idempotencyKey?.trim();
    if (!key || key.length > 200)
      throw new BadRequestException({ code: 'IDEMPOTENCY_KEY_REQUIRED' });
    const expectedUpdatedAt = new Date(input.expectedUpdatedAt);
    if (
      !Number.isFinite(expectedUpdatedAt.getTime()) ||
      !Array.isArray(input.items) ||
      input.items.length > 100
    ) {
      throw new BadRequestException({ code: 'INVALID_REQUEST' });
    }
    const items = input.items
      .map((item) => ({
        pricePackageId: item.pricePackageId,
        meetingPointId: item.meetingPointId,
        itineraryVariantId: item.itineraryVariantId ?? null,
      }))
      .sort(
        (a, b) =>
          a.pricePackageId.localeCompare(b.pricePackageId) ||
          a.meetingPointId.localeCompare(b.meetingPointId) ||
          (a.itineraryVariantId ?? '').localeCompare(b.itineraryVariantId ?? ''),
      );
    const seen = new Set<string>();
    for (const item of items) {
      if (
        !uuidPattern.test(item.pricePackageId) ||
        !uuidPattern.test(item.meetingPointId) ||
        (item.itineraryVariantId !== null && !uuidPattern.test(item.itineraryVariantId))
      ) {
        throw new BadRequestException({ code: 'DEPARTURE_MEETING_POINT_INVALID' });
      }
      const tuple = `${item.pricePackageId}:${item.meetingPointId}`;
      if (seen.has(tuple))
        throw new BadRequestException({ code: 'DEPARTURE_MEETING_POINT_DUPLICATE' });
      seen.add(tuple);
    }
    const normalized = {
      departureId: id,
      expectedUpdatedAt: expectedUpdatedAt.toISOString(),
      items,
    };
    const requestHash = createHash('sha256').update(JSON.stringify(normalized)).digest('hex');
    const scope = `scheduling.departure.meeting_points:${actor}:${id}`;
    const idemId = randomUUID();

    return this.prisma.$transaction(async (tx) => {
      await tx.$queryRawUnsafe<Array<{ acquired: number }>>(
        'WITH lock_result AS MATERIALIZED (SELECT pg_advisory_xact_lock(hashtextextended($1,0))) SELECT 1 AS acquired FROM lock_result',
        `${scope}:${key}`,
      );
      const inserted = await tx.$queryRawUnsafe<Array<{ id: string }>>(
        `INSERT INTO idempotency_records
           (id, scope, idempotency_key, request_hash, response_reference, expires_at)
         VALUES ($1::uuid, $2, $3, $4, $5::uuid, clock_timestamp() + INTERVAL '24 hours')
         ON CONFLICT (scope, idempotency_key) DO NOTHING RETURNING id`,
        idemId,
        scope,
        key,
        requestHash,
        id,
      );
      if (!inserted[0]) {
        const previous = await tx.$queryRawUnsafe<
          Array<{
            request_hash: string;
            expired: boolean;
            response_snapshot: unknown | null;
          }>
        >(
          `SELECT request_hash, expires_at <= clock_timestamp() AS expired, response_snapshot
           FROM idempotency_records WHERE scope = $1 AND idempotency_key = $2`,
          scope,
          key,
        );
        if (!previous[0] || previous[0].expired)
          throw new ConflictException({ code: 'IDEMPOTENCY_KEY_EXPIRED' });
        if (previous[0].request_hash !== requestHash)
          throw new ConflictException({ code: 'IDEMPOTENCY_CONFLICT' });
        if (previous[0].response_snapshot === null)
          throw new ConflictException({ code: 'IDEMPOTENCY_RESULT_UNAVAILABLE' });
        return previous[0].response_snapshot as Awaited<
          ReturnType<DepartureManagementService['replaceMeetingPoints']>
        >;
      }

      const departures = await tx.$queryRawUnsafe<
        Array<{
          id: string;
          travelProductId: string;
          pricePackageId: string | null;
          status: string;
          updatedAt: Date;
        }>
      >(
        `SELECT id, travel_product_id AS "travelProductId", price_package_id AS "pricePackageId",
                status, updated_at AS "updatedAt"
         FROM departures WHERE id = $1::uuid FOR UPDATE`,
        id,
      );
      const departure = departures[0];
      if (!departure) throw new NotFoundException({ code: 'DEPARTURE_NOT_FOUND' });
      if (new Date(departure.updatedAt).getTime() !== expectedUpdatedAt.getTime()) {
        throw new ConflictException({ code: 'REVISION_CONFLICT' });
      }
      if (departure.status !== 'DRAFT' && departure.status !== 'PUBLISHED') {
        throw new ConflictException({ code: 'DEPARTURE_TRANSITION_INVALID' });
      }
      const products = await tx.$queryRawUnsafe<Array<{ id: string; status: string }>>(
        'SELECT id, status FROM travel_products WHERE id = $1::uuid FOR SHARE',
        departure.travelProductId,
      );
      if (!products[0]) throw new NotFoundException({ code: 'TRAVEL_PRODUCT_NOT_FOUND' });
      if (products[0].status === 'ARCHIVED')
        throw new ConflictException({ code: 'TRAVEL_PRODUCT_ARCHIVED' });

      const variantIds = [
        ...new Set(
          items.flatMap((item) => (item.itineraryVariantId ? [item.itineraryVariantId] : [])),
        ),
      ].sort();
      const variants = variantIds.length
        ? await tx.$queryRawUnsafe<
            Array<{
              id: string;
              travelProductId: string;
              pricePackageId: string;
              isActive: boolean;
            }>
          >(
            `SELECT id, travel_product_id AS "travelProductId", price_package_id AS "pricePackageId",
                  is_active AS "isActive"
           FROM itinerary_variants WHERE id = ANY($1::uuid[]) ORDER BY id FOR SHARE`,
            variantIds,
          )
        : [];
      const variantsById = new Map(variants.map((variant) => [variant.id, variant]));
      const validated: Array<{
        pricePackageId: string;
        packageName: string;
        meetingPointId: string;
        code: string;
        name: string;
        address: string | null;
        itineraryVariantId: string | null;
        currency: string;
      }> = [];
      for (const item of items) {
        if (departure.pricePackageId && departure.pricePackageId !== item.pricePackageId) {
          throw new UnprocessableEntityException({ code: 'MEETING_POINT_NOT_ALLOWED' });
        }
        const eligible = await tx.$queryRawUnsafe<
          Array<{
            packageId: string;
            packageName: string;
            currency: string;
            meetingPointId: string;
            code: string;
            name: string;
            address: string | null;
          }>
        >(
          `SELECT package.id AS "packageId", package.name AS "packageName", package.currency,
                  meeting_point.id AS "meetingPointId", meeting_point.code, meeting_point.name,
                  meeting_point.address
           FROM price_packages package
           INNER JOIN package_meeting_point_prices eligibility
             ON eligibility.price_package_id = package.id
            AND eligibility.meeting_point_id = $3::uuid
           INNER JOIN meeting_points meeting_point ON meeting_point.id = eligibility.meeting_point_id
           WHERE package.id = $1::uuid AND package.travel_product_id = $2::uuid
             AND package.is_active = TRUE AND meeting_point.is_active = TRUE
           FOR SHARE OF package, meeting_point`,
          item.pricePackageId,
          departure.travelProductId,
          item.meetingPointId,
        );
        if (!eligible[0])
          throw new UnprocessableEntityException({ code: 'MEETING_POINT_NOT_ALLOWED' });
        if (item.itineraryVariantId) {
          const variant = variantsById.get(item.itineraryVariantId);
          if (
            !variant ||
            !variant.isActive ||
            variant.travelProductId !== departure.travelProductId ||
            variant.pricePackageId !== item.pricePackageId
          ) {
            throw new UnprocessableEntityException({ code: 'ITINERARY_INCOMPATIBLE' });
          }
        }
        validated.push({
          ...eligible[0],
          pricePackageId: item.pricePackageId,
          itineraryVariantId: item.itineraryVariantId,
        });
      }

      await tx.$executeRawUnsafe(
        'DELETE FROM departure_meeting_points WHERE departure_id = $1::uuid',
        id,
      );
      for (const item of validated) {
        await tx.$executeRawUnsafe(
          `INSERT INTO departure_meeting_points
             (id, departure_id, meeting_point_id, travel_product_id, price_package_id,
              itinerary_variant_id, price_adjustment, currency)
           VALUES ($1::uuid, $2::uuid, $3::uuid, $4::uuid, $5::uuid, $6::uuid, 0, $7)`,
          randomUUID(),
          id,
          item.meetingPointId,
          departure.travelProductId,
          item.pricePackageId,
          item.itineraryVariantId,
          item.currency,
        );
      }
      const updated = await tx.$queryRawUnsafe<Array<{ updatedAt: Date }>>(
        `UPDATE departures SET updated_at = date_trunc('milliseconds', clock_timestamp())
         WHERE id = $1::uuid RETURNING updated_at AS "updatedAt"`,
        id,
      );
      if (!updated[0]) throw new ConflictException({ code: 'DEPARTURE_UPDATE_FAILED' });
      const response = {
        data: {
          departureId: id,
          updatedAt: updated[0].updatedAt,
          items: validated.map((item) => ({
            pricePackageId: item.pricePackageId,
            packageName: item.packageName,
            meetingPointId: item.meetingPointId,
            code: item.code,
            name: item.name,
            address: item.address,
            itineraryVariantId: item.itineraryVariantId,
          })),
        },
      };
      await this.audit.record(tx, {
        actorType: 'HUMAN',
        actorUserId: actor,
        action: 'SCHEDULING_DEPARTURE_MEETING_POINTS_REPLACED',
        entityType: 'DEPARTURE',
        entityId: id,
        outcome: 'SUCCESS',
        requestId: ctx.requestId,
        sourceIp: ctx.sourceIp,
        userAgent: ctx.userAgent,
        metadata: {
          mappingCount: validated.length,
          mappings: validated.map((item) => ({
            pricePackageId: item.pricePackageId,
            meetingPointId: item.meetingPointId,
            itineraryVariantId: item.itineraryVariantId,
          })),
        },
      });
      const saved = await tx.$executeRawUnsafe(
        'UPDATE idempotency_records SET response_snapshot = $1::jsonb WHERE scope = $2 AND idempotency_key = $3 AND response_snapshot IS NULL',
        JSON.stringify(response),
        scope,
        key,
      );
      if (saved !== 1) throw new ConflictException({ code: 'IDEMPOTENCY_RESULT_UNAVAILABLE' });
      return response;
    });
  }

  async get(id: string): Promise<{ data: DepartureDetail }> {
    if (!uuidPattern.test(id))
      throw new BadRequestException({ code: 'SCHEDULING_DEPARTURE_ID_INVALID' });
    const rows = await this.prisma.$queryRawUnsafe<DepartureDetail[]>(
      `SELECT departure.id,
              departure.departure_reference AS "departureReference",
              departure.travel_product_id AS "travelProductId",
              product.slug AS "productSlug",
              COALESCE(revision.content_snapshot->'content'->>'title', product.slug) AS "productTitle",
              departure.price_package_id AS "pricePackageId",
              price_package.name AS "packageName",
              departure.starts_at AS "startsAt",
              departure.ends_at AS "endsAt",
              departure.booking_opens_at AS "bookingOpensAt",
              departure.booking_closes_at AS "bookingClosesAt",
              departure.status,
              departure.capacity_unit AS "capacityUnit",
              departure.capacity_total AS "capacityTotal",
              departure.capacity_allocated AS "capacityAllocated",
              departure.capacity_total - departure.capacity_allocated AS "capacityAvailable",
              departure.updated_at AS "updatedAt",
              (
                SELECT COALESCE(
                  jsonb_agg(
                    jsonb_build_object(
                      'meetingPointId', meeting_point.id,
                      'code', meeting_point.code,
                      'name', meeting_point.name,
                      'address', meeting_point.address,
                      'pricePackageId', departure_meeting_point.price_package_id,
                      'itineraryVariantId', departure_meeting_point.itinerary_variant_id
                    ) ORDER BY meeting_point.name, meeting_point.id
                  ),
                  '[]'::jsonb
                )
                FROM departure_meeting_points departure_meeting_point
                INNER JOIN meeting_points meeting_point
                  ON meeting_point.id = departure_meeting_point.meeting_point_id
                WHERE departure_meeting_point.departure_id = departure.id
              ) AS "meetingPoints",
              (
                SELECT jsonb_build_object(
                  'activeAllocationCount', COUNT(*),
                  'allocatedUnits', COALESCE(SUM(allocation.capacity_units), 0)
                )
                FROM capacity_allocations allocation
                WHERE allocation.departure_id = departure.id
                  AND allocation.status = 'ACTIVE'
              ) AS "capacitySummary"
       FROM departures departure
       INNER JOIN travel_products product ON product.id = departure.travel_product_id
       LEFT JOIN travel_product_revisions revision
         ON revision.id = product.published_revision_id
        AND revision.travel_product_id = product.id
        AND revision.publication_state = 'PUBLISHED'
       LEFT JOIN price_packages price_package ON price_package.id = departure.price_package_id
       WHERE departure.id = $1::uuid`,
      id,
    );
    if (!rows[0]) throw new NotFoundException({ code: 'DEPARTURE_NOT_FOUND' });
    return { data: rows[0] };
  }
}
