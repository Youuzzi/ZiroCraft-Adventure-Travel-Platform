import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '@zirocraft/database';

type PublicDeparture = {
  departureId: string;
  travelProductId: string;
  productSlug: string;
  productTitle: string;
  participationType: string;
  startsAt: Date;
  endsAt: Date;
  bookingOpensAt: Date;
  bookingClosesAt: Date;
  capacityUnit: string;
  capacityAvailable: number;
  packages: Array<{
    pricePackageId: string;
    code: string;
    name: string;
    currency: string;
    meetingPoints: Array<{
      meetingPointId: string;
      code: string;
      name: string;
      address: string;
      itineraryVariantId: string;
    }>;
  }>;
};

const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
type PublicDepartureFilters = {
  travelProductId: string | null;
  packageId: string | null;
  from: Date | null;
  to: Date | null;
};

@Injectable()
export class DeparturePublicService {
  constructor(private readonly prisma: PrismaService) {}

  async list(filters: {
    travelProductId?: string;
    packageId?: string;
    from?: string;
    to?: string;
  }): Promise<{ data: PublicDeparture[] }> {
    const normalized = this.normalizeFilters(filters);
    return { data: await this.query(null, normalized) };
  }

  async get(id: string): Promise<{ data: PublicDeparture }> {
    if (!uuidPattern.test(id))
      throw new BadRequestException({ code: 'SCHEDULING_DEPARTURE_ID_INVALID' });
    const rows = await this.query(id, {});
    if (!rows[0]) throw new NotFoundException({ code: 'DEPARTURE_NOT_FOUND' });
    return { data: rows[0] };
  }

  async hasEligibleParticipantCount(
    departureId: string,
    packageIds: string[],
    participantCount: number,
  ): Promise<boolean> {
    if (
      !uuidPattern.test(departureId) ||
      packageIds.length === 0 ||
      packageIds.some((id) => !uuidPattern.test(id)) ||
      !Number.isSafeInteger(participantCount) ||
      participantCount < 1
    ) {
      throw new BadRequestException({ code: 'DEPARTURE_PARTICIPANT_COUNT_INVALID' });
    }

    const rows = await this.prisma.$queryRawUnsafe<Array<{ eligible: boolean }>>(
      'SELECT EXISTS (' +
        ' SELECT 1 ' +
        ' FROM departures departure ' +
        ' INNER JOIN travel_products product ON product.id = departure.travel_product_id ' +
        ' INNER JOIN travel_product_revisions revision ' +
        '   ON revision.id = product.published_revision_id ' +
        '  AND revision.travel_product_id = product.id ' +
        "  AND revision.publication_state = 'PUBLISHED' " +
        ' INNER JOIN price_packages package ' +
        '   ON package.travel_product_id = product.id ' +
        '  AND package.id = ANY($2::uuid[]) ' +
        ' INNER JOIN price_package_tiers tier ON tier.price_package_id = package.id ' +
        " INNER JOIN LATERAL jsonb_array_elements(revision.content_snapshot->'packages') " +
        '   AS published_package(value) ' +
        "   ON published_package.value->>'id' = package.id::text " +
        " INNER JOIN LATERAL jsonb_array_elements(published_package.value->'tiers') " +
        '   AS published_tier(value) ' +
        "   ON published_tier.value->>'id' = tier.id::text " +
        ' WHERE departure.id = $1::uuid ' +
        "   AND departure.capacity_unit = 'PARTICIPANT' " +
        "   AND departure.status = 'PUBLISHED' " +
        "   AND product.status = 'PUBLISHED' " +
        "   AND product.availability_status = 'ON' " +
        '   AND departure.booking_opens_at <= statement_timestamp() ' +
        '   AND departure.booking_closes_at > statement_timestamp() ' +
        '   AND departure.starts_at > statement_timestamp() ' +
        '   AND departure.capacity_total > departure.capacity_allocated ' +
        '   AND package.is_active = TRUE ' +
        '   AND package.is_public = TRUE ' +
        '   AND package.valid_from <= departure.booking_opens_at ' +
        '   AND (package.valid_until IS NULL OR package.valid_until >= departure.starts_at) ' +
        '   AND tier.min_participants <= $3::integer ' +
        '   AND (tier.max_participants IS NULL OR tier.max_participants >= $3::integer) ' +
        "   AND (published_tier.value->>'minParticipants')::integer = tier.min_participants " +
        "   AND CASE WHEN published_tier.value->>'maxParticipants' IS NULL " +
        '            THEN NULL ' +
        "            ELSE (published_tier.value->>'maxParticipants')::integer " +
        '       END IS NOT DISTINCT FROM tier.max_participants ' +
        "   AND (published_tier.value->>'unitAmount')::numeric = tier.base_amount " +
        "   AND published_package.value->>'currency' = tier.currency" +
        ') AS eligible',
      departureId,
      packageIds,
      participantCount,
    );

    return rows[0]?.eligible === true;
  }

  private normalizeFilters(filters: {
    travelProductId?: string;
    packageId?: string;
    from?: string;
    to?: string;
  }) {
    if (filters.travelProductId !== undefined && !uuidPattern.test(filters.travelProductId)) {
      throw new BadRequestException({ code: 'SCHEDULING_PRODUCT_FILTER_INVALID' });
    }
    if (filters.packageId !== undefined && !uuidPattern.test(filters.packageId)) {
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
    return {
      travelProductId: filters.travelProductId ?? null,
      packageId: filters.packageId ?? null,
      from,
      to,
    };
  }

  private async query(
    departureId: string | null,
    filters: Partial<PublicDepartureFilters>,
  ): Promise<PublicDeparture[]> {
    const normalized = {
      travelProductId: filters.travelProductId ?? null,
      packageId: filters.packageId ?? null,
      from: filters.from ?? null,
      to: filters.to ?? null,
    };
    return this.prisma.$queryRawUnsafe<PublicDeparture[]>(
      `SELECT departure.id AS "departureId",
              departure.travel_product_id AS "travelProductId",
              product.slug AS "productSlug",
              COALESCE(revision.content_snapshot->'content'->>'title', product.slug) AS "productTitle",
              product.participation_type AS "participationType",
              departure.starts_at AS "startsAt",
              departure.ends_at AS "endsAt",
              departure.booking_opens_at AS "bookingOpensAt",
              departure.booking_closes_at AS "bookingClosesAt",
              departure.capacity_unit AS "capacityUnit",
              departure.capacity_total - departure.capacity_allocated AS "capacityAvailable",
              jsonb_agg(
                jsonb_build_object(
                  'pricePackageId', package.id,
                  'code', published_package.value->>'code',
                  'name', published_package.value->>'name',
                  'currency', published_package.value->>'currency',
                  'meetingPoints', options.meeting_points
                ) ORDER BY package.code, package.id
              ) AS packages
       FROM departures departure
       INNER JOIN travel_products product ON product.id = departure.travel_product_id
       INNER JOIN travel_product_revisions revision
         ON revision.id = product.published_revision_id
        AND revision.travel_product_id = product.id
        AND revision.publication_state = 'PUBLISHED'
       INNER JOIN price_packages package
         ON package.travel_product_id = product.id
        AND (departure.price_package_id IS NULL OR departure.price_package_id = package.id)
       INNER JOIN LATERAL jsonb_array_elements(revision.content_snapshot->'packages')
         AS published_package(value)
         ON published_package.value->>'id' = package.id::text
       INNER JOIN LATERAL (
         SELECT jsonb_agg(
                  jsonb_build_object(
                    'meetingPointId', meeting_point.id,
                    'code', published_meeting_point.value->>'code',
                    'name', published_meeting_point.value->>'name',
                    'address', published_meeting_point.value->>'address',
                    'itineraryVariantId', itinerary.id
                  ) ORDER BY meeting_point.name, meeting_point.id
                ) AS meeting_points
         FROM departure_meeting_points mapping
         INNER JOIN meeting_points meeting_point
           ON meeting_point.id = mapping.meeting_point_id
          AND meeting_point.is_active = TRUE
         INNER JOIN package_meeting_point_prices eligibility
           ON eligibility.price_package_id = package.id
          AND eligibility.meeting_point_id = meeting_point.id
         INNER JOIN itinerary_variants itinerary
           ON itinerary.id = mapping.itinerary_variant_id
          AND itinerary.travel_product_id = product.id
          AND itinerary.price_package_id = package.id
          AND itinerary.is_active = TRUE
         INNER JOIN LATERAL jsonb_array_elements(published_package.value->'meetingPoints')
           AS published_meeting_point(value)
           ON published_meeting_point.value->>'id' = meeting_point.id::text
         INNER JOIN LATERAL jsonb_array_elements(published_package.value->'itineraries')
           AS published_itinerary(value)
           ON published_itinerary.value->>'id' = itinerary.id::text
         WHERE mapping.departure_id = departure.id
           AND mapping.travel_product_id = product.id
           AND mapping.price_package_id = package.id
       ) options ON jsonb_array_length(options.meeting_points) > 0
       WHERE departure.capacity_unit = 'PARTICIPANT'
         AND departure.status = 'PUBLISHED'
         AND product.status = 'PUBLISHED' AND product.availability_status = 'ON'
         AND departure.booking_opens_at <= statement_timestamp()
         AND departure.booking_closes_at > statement_timestamp()
         AND DATE(departure.starts_at AT TIME ZONE 'Asia/Jakarta') - DATE(statement_timestamp() AT TIME ZONE 'Asia/Jakarta') >= 3
         AND departure.starts_at > statement_timestamp()
         AND departure.capacity_total > departure.capacity_allocated
         AND package.is_active = TRUE
         AND package.is_public = TRUE
         AND package.valid_from <= departure.booking_opens_at
         AND (package.valid_until IS NULL OR package.valid_until >= departure.starts_at)
         AND jsonb_typeof(published_package.value->'tiers') = 'array'
         AND jsonb_array_length(published_package.value->'tiers') > 0
         AND ($1::uuid IS NULL OR departure.id = $1::uuid)
         AND ($2::uuid IS NULL OR product.id = $2::uuid)
         AND ($3::uuid IS NULL OR package.id = $3::uuid)
         AND ($4::timestamptz IS NULL OR departure.starts_at >= $4::timestamptz)
         AND ($5::timestamptz IS NULL OR departure.starts_at <= $5::timestamptz)
       GROUP BY departure.id, product.id, revision.id
       ORDER BY departure.starts_at ASC, departure.id
       LIMIT 200`,
      departureId,
      normalized.travelProductId,
      normalized.packageId,
      normalized.from,
      normalized.to,
    );
  }
}
