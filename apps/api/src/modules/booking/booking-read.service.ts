import { BadRequestException, Injectable } from '@nestjs/common';
import { PrismaService } from '@zirocraft/database';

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
  tripTitle: string;
  departureReference: string;
  departureStartsAt: Date;
  departureEndsAt: Date;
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
  constructor(private readonly prisma: PrismaService) {}

  async list(input: BookingReadFilters) {
    const filters = this.normalize(input);
    const where = [
      'booking.confirmed_at IS NOT NULL',
      '($1::text IS NULL OR booking.booking_reference ILIKE $1 OR booker.full_name ILIKE $1 OR product.slug ILIKE $1)',
      '($2::uuid IS NULL OR booking.departure_id = $2::uuid)',
      '($3::timestamptz IS NULL OR departure.starts_at >= $3::timestamptz)',
      '($4::timestamptz IS NULL OR departure.starts_at <= $4::timestamptz)',
    ].join(' AND ');
    const joins = [
      'FROM bookings booking',
      'INNER JOIN bookers booker ON booker.id = booking.booker_id',
      'INNER JOIN departures departure ON departure.id = booking.departure_id',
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
          'booker.full_name AS "bookerName",',
          'COALESCE(revision.content_snapshot->\'content\'->>\'title\', product.slug) AS "tripTitle",',
          'departure.departure_reference AS "departureReference",',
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
          'GROUP BY booking.id, booker.full_name, product.slug, revision.content_snapshot,',
          'departure.departure_reference, departure.starts_at, departure.ends_at,',
          'obligation.id, obligation.amount_due, obligation.deposit_amount, obligation.payment_plan',
          'ORDER BY booking.confirmed_at DESC, booking.id DESC LIMIT $5::integer OFFSET $6::integer',
        ].join(' '),
        ...args, filters.limit, filters.offset,
      ),
      this.prisma.$queryRawUnsafe<Array<{ total: bigint }>>(
        ['SELECT count(DISTINCT booking.id)::bigint AS total', joins, 'WHERE ' + where].join(' '),
        ...args,
      ),
    ]);
    return {
      data: rows.map(row => ({
        id: row.id,
        bookingReference: row.bookingReference,
        bookingStatus: row.bookingStatus,
        confirmedAt: row.confirmedAt,
        createdAt: row.createdAt,
        bookerName: row.bookerName,
        tripTitle: row.tripTitle,
        departureReference: row.departureReference,
        departureStartsAt: row.departureStartsAt,
        departureEndsAt: row.departureEndsAt,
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
    if (q !== null && q.length > 120) throw new BadRequestException({ code: 'BOOKING_FILTER_QUERY_INVALID' });
    const limit = input.limit === undefined ? 50 : Number(input.limit);
    const offset = input.offset === undefined ? 0 : Number(input.offset);
    if (!Number.isSafeInteger(limit) || limit < 1 || limit > 100
      || !Number.isSafeInteger(offset) || offset < 0 || offset > 1_000_000) {
      throw new BadRequestException({ code: 'BOOKING_FILTER_PAGINATION_INVALID' });
    }
    return {
      q: q === null ? null : '%' + q.replace(/[\\%_]/g, value => '\\' + value) + '%',
      departureId: input.departureId ?? null,
      from,
      to,
      limit,
      offset,
    };
  }
}
