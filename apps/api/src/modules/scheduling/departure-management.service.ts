import { BadRequestException, Injectable } from '@nestjs/common';
import { PrismaService } from '@zirocraft/database';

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

const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

@Injectable()
export class DepartureManagementService {
  constructor(private readonly prisma: PrismaService) {}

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
    if ((from && !Number.isFinite(from.getTime())) || (to && !Number.isFinite(to.getTime()))
      || (from && to && from.getTime() > to.getTime())) {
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
      'AND revision.travel_product_id = product.id AND revision.publication_state = \'PUBLISHED\' ' +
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
}
