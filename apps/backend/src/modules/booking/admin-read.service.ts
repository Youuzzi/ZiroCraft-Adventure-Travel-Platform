import { BadRequestException, Injectable } from '@nestjs/common';
import { PrismaService } from '@zirocraft/database';
import { ParticipantPiiEncryptionService } from './security/participant-pii-encryption.service.js';

export type BookingReadFilters = {
  q?: string;
  departureId?: string;
  from?: string;
  to?: string;
  limit?: string;
  offset?: string;
};

type BookingReadRow = {
  id: string;
  bookingReference: string;
  bookingStatus: string;
  confirmedAt: Date;
  createdAt: Date;
  bookerName: string;
  bookerNameCiphertext: string | null;
  tripTitle: string;
  departureReference: string;
  departureStartsAt: Date;
  departureEndsAt: Date;
  departureCohorts: unknown;
  participantCount: number;
  paymentPlan: string;
  paymentStatus: string;
  bookingTotal: string;
  paidAmount: string;
  remainingAmount: string;
};

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{12}$/i;

@Injectable()
export class BookingReadService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly pii: ParticipantPiiEncryptionService,
  ) {}

  async list(input: BookingReadFilters) {
    const filters = this.normalize(input);
    const where = [
      'booking.confirmed_at IS NOT NULL',
      '($1::text IS NULL OR booking.booking_reference ILIKE $1 OR booker.full_name ILIKE $1 OR product.slug ILIKE $1)',
      '($2::uuid IS NULL OR EXISTS (SELECT 1 FROM booking_participant_departure_assignments filter_assignment ' +
        "JOIN capacity_allocation_participants filter_membership ON filter_membership.assignment_id = filter_assignment.id AND filter_membership.status = 'ACTIVE' " +
        "JOIN capacity_allocations filter_allocation ON filter_allocation.id = filter_membership.capacity_allocation_id AND filter_allocation.status = 'ACTIVE' " +
        "WHERE filter_assignment.booking_id = booking.id AND filter_assignment.departure_id = $2::uuid AND filter_assignment.status = 'ACTIVE'))",
      '($3::timestamptz IS NULL OR EXISTS (SELECT 1 FROM booking_participant_departure_assignments date_assignment ' +
        "JOIN capacity_allocation_participants date_membership ON date_membership.assignment_id = date_assignment.id AND date_membership.status = 'ACTIVE' " +
        "JOIN capacity_allocations date_allocation ON date_allocation.id = date_membership.capacity_allocation_id AND date_allocation.status = 'ACTIVE' " +
        'JOIN departures date_departure ON date_departure.id = date_assignment.departure_id ' +
        "WHERE date_assignment.booking_id = booking.id AND date_assignment.status = 'ACTIVE' AND date_departure.starts_at >= $3::timestamptz))",
      '($4::timestamptz IS NULL OR EXISTS (SELECT 1 FROM booking_participant_departure_assignments date_assignment ' +
        "JOIN capacity_allocation_participants date_membership ON date_membership.assignment_id = date_assignment.id AND date_membership.status = 'ACTIVE' " +
        "JOIN capacity_allocations date_allocation ON date_allocation.id = date_membership.capacity_allocation_id AND date_allocation.status = 'ACTIVE' " +
        'JOIN departures date_departure ON date_departure.id = date_assignment.departure_id ' +
        "WHERE date_assignment.booking_id = booking.id AND date_assignment.status = 'ACTIVE' AND date_departure.starts_at <= $4::timestamptz))",
    ].join(' AND ');
    const joins = [
      'FROM bookings booking',
      'INNER JOIN bookers booker ON booker.id = booking.booker_id',
      'INNER JOIN departures departure ON departure.id = booking.departure_id',
      'LEFT JOIN LATERAL (' +
        ' SELECT jsonb_agg(jsonb_build_object(' +
        "'departureId', cohort.departure_id, 'departureReference', cohort.departure_reference, " +
        "'startsAt', cohort.starts_at, 'activeParticipantCount', cohort.active_participant_count" +
        ') ORDER BY cohort.starts_at, cohort.departure_id) AS departure_cohorts ' +
        ' FROM (' +
        ' SELECT assignment.departure_id, target.departure_reference, target.starts_at, ' +
        "count(*) FILTER (WHERE participant.status = 'ACTIVE')::integer AS active_participant_count " +
        ' FROM booking_participant_departure_assignments assignment ' +
        ' JOIN booking_participants participant ON participant.id = assignment.booking_participant_id ' +
        'AND participant.booking_id = assignment.booking_id ' +
        ' JOIN capacity_allocation_participants membership ON membership.assignment_id = assignment.id ' +
        "AND membership.status = 'ACTIVE' " +
        ' JOIN capacity_allocations allocation ON allocation.id = membership.capacity_allocation_id ' +
        "AND allocation.status = 'ACTIVE' AND allocation.departure_id = assignment.departure_id " +
        ' JOIN departures target ON target.id = assignment.departure_id ' +
        " WHERE assignment.booking_id = booking.id AND assignment.status = 'ACTIVE' " +
        ' GROUP BY assignment.departure_id, target.departure_reference, target.starts_at' +
        ') cohort' +
        ') cohort_departures ON TRUE',
      'INNER JOIN travel_products product ON product.id = booking.travel_product_id',
      "LEFT JOIN travel_product_revisions revision ON revision.id = product.published_revision_id AND revision.travel_product_id = product.id AND revision.publication_state = 'PUBLISHED'",
      'INNER JOIN payment_obligations obligation ON obligation.booking_id = booking.id',
      'LEFT JOIN payment_transactions payment ON payment.payment_obligation_id = obligation.id',
    ].join(' ');
    const args = [filters.q, filters.departureId, filters.from, filters.to];
    const [rows, totals] = await Promise.all([
      this.prisma.$queryRawUnsafe<BookingReadRow[]>(
        [
          'SELECT booking.id, booking.booking_reference AS "bookingReference", booking.status AS "bookingStatus",',
          'booking.confirmed_at AS "confirmedAt", booking.created_at AS "createdAt",',
          `booker.full_name AS "bookerName", booker.full_name_ciphertext AS "bookerNameCiphertext",`,
          "COALESCE(revision.content_snapshot->'content'->>'title', product.slug) AS \"tripTitle\",",
          'departure.departure_reference AS "departureReference",',
          'cohort_departures.departure_cohorts AS "departureCohorts",',
          'departure.starts_at AS "departureStartsAt", departure.ends_at AS "departureEndsAt",',
          'booking.participant_count AS "participantCount", obligation.payment_plan AS "paymentPlan",',
          'obligation.amount_due::text AS "bookingTotal",',
          'COALESCE(SUM(payment.amount), 0)::numeric(14,2)::text AS "paidAmount",',
          'GREATEST(obligation.amount_due - COALESCE(SUM(payment.amount), 0), 0)::numeric(14,2)::text AS "remainingAmount",',
          "CASE WHEN COALESCE(SUM(payment.amount), 0) >= obligation.amount_due THEN 'PAID'",
          "WHEN obligation.payment_plan = 'DEPOSIT_AND_BALANCE' AND COALESCE(SUM(payment.amount), 0) >= obligation.deposit_amount THEN 'DEPOSIT_PAID'",
          'ELSE \'PAYMENT_REVIEW\' END AS "paymentStatus"',
          joins,
          'WHERE ' + where,
          'GROUP BY booking.id, booker.full_name, booker.full_name_ciphertext, product.slug, revision.content_snapshot,',
          'departure.departure_reference, departure.starts_at, departure.ends_at,',
          'obligation.id, obligation.amount_due, obligation.deposit_amount, obligation.payment_plan, cohort_departures.departure_cohorts',
          'ORDER BY booking.confirmed_at DESC, booking.id DESC LIMIT $5::integer OFFSET $6::integer',
        ].join(' '),
        ...args,
        filters.limit,
        filters.offset,
      ),
      this.prisma.$queryRawUnsafe<Array<{ total: bigint }>>(
        ['SELECT count(DISTINCT booking.id)::bigint AS total', joins, 'WHERE ' + where].join(' '),
        ...args,
      ),
    ]);
    return {
      data: rows.map((row) => ({
        id: row.id,
        bookingReference: row.bookingReference,
        bookingStatus: row.bookingStatus,
        confirmedAt: row.confirmedAt,
        createdAt: row.createdAt,
        bookerName: row.bookerNameCiphertext
          ? this.pii.decrypt(row.bookerNameCiphertext, 'BOOKER_NAME')
          : row.bookerName,
        tripTitle: row.tripTitle,
        departureReference: row.departureReference,
        departureStartsAt: row.departureStartsAt,
        departureEndsAt: row.departureEndsAt,
        departureCohorts: row.departureCohorts,
        participantCount: row.participantCount,
        paymentType: row.paymentPlan === 'FULL' ? 'FULL' : 'DP',
        paymentStatus: row.paymentStatus,
        bookingTotal: row.bookingTotal,
        paidAmount: row.paidAmount,
        remainingAmount: row.remainingAmount,
      })),
      meta: { limit: filters.limit, offset: filters.offset, total: Number(totals[0]?.total ?? 0n) },
    };
  }

  private normalize(input: BookingReadFilters) {
    const date = (value: string | undefined, code: string) => {
      if (value === undefined) return null;
      const parsed = new Date(value);
      if (!Number.isFinite(parsed.getTime())) throw new BadRequestException({ code });
      return parsed;
    };
    if (input.departureId !== undefined && !UUID.test(input.departureId)) {
      throw new BadRequestException({ code: 'BOOKING_FILTER_DEPARTURE_INVALID' });
    }
    const from = date(input.from, 'BOOKING_FILTER_FROM_INVALID');
    const to = date(input.to, 'BOOKING_FILTER_TO_INVALID');
    if (from && to && from.getTime() > to.getTime()) {
      throw new BadRequestException({ code: 'BOOKING_FILTER_RANGE_INVALID' });
    }
    const q = input.q?.trim() || null;
    if (q !== null && q.length > 120)
      throw new BadRequestException({ code: 'BOOKING_FILTER_QUERY_INVALID' });
    const limit = input.limit === undefined ? 50 : Number(input.limit);
    const offset = input.offset === undefined ? 0 : Number(input.offset);
    if (
      !Number.isSafeInteger(limit) ||
      limit < 1 ||
      limit > 100 ||
      !Number.isSafeInteger(offset) ||
      offset < 0 ||
      offset > 1_000_000
    ) {
      throw new BadRequestException({ code: 'BOOKING_FILTER_PAGINATION_INVALID' });
    }
    return {
      q: q === null ? null : '%' + q.replace(/[\\%_]/g, (value) => '\\' + value) + '%',
      departureId: input.departureId ?? null,
      from,
      to,
      limit,
      offset,
    };
  }
}
