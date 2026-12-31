import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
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

type BookingDetailRow = {
  id: string;
  bookingReference: string;
  bookingStatus: string;
  participationType: string;
  confirmedAt: Date | null;
  createdAt: Date;
  participantCount: number;
  currency: string;
  tripSlug: string;
  tripTitle: string;
  participants: Array<{
    participantReference: string;
    status: string;
    currentDepartureReference: string | null;
    currentDepartureStartsAt: string | null;
  }>;
  departureReference: string;
  departureStartsAt: Date;
  departureEndsAt: Date;
  sourceSnapshot: Record<string, unknown> | null;
  priceCurrency: string | null;
  subtotal: string | null;
  discountTotal: string | null;
  feeTotal: string | null;
  taxTotal: string | null;
  grandTotal: string | null;
  priceLines: Array<{
    type: string;
    description: string;
    quantity: string;
    unitAmount: string;
    lineTotal: string;
  }>;
  refundPolicyCode: string | null;
  refundPolicyVersion: number | null;
  refundRules: Record<string, unknown> | null;
  refundPolicyCapturedAt: Date | null;
  paymentPlan: string | null;
  paymentStatus: string | null;
  amountDue: string | null;
  depositAmount: string | null;
  depositDueAt: Date | null;
  balanceDueAt: Date | null;
  paidAmount: string | null;
  remainingAmount: string | null;
};

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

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

  async detail(bookingId: string) {
    if (!UUID.test(bookingId)) throw new BadRequestException({ code: 'BOOKING_ID_INVALID' });

    const rows = await this.prisma.$queryRawUnsafe<BookingDetailRow[]>(
      [
        'SELECT booking.id::text AS id, booking.booking_reference AS "bookingReference",',
        'booking.status AS "bookingStatus", booking.participation_type_snapshot AS "participationType",',
        'booking.confirmed_at AS "confirmedAt", booking.created_at AS "createdAt",',
        'booking.participant_count AS "participantCount", booking.currency, product.slug AS "tripSlug",',
        'departure.departure_reference AS "departureReference", departure.starts_at AS "departureStartsAt",',
        'departure.ends_at AS "departureEndsAt",',
        'price_snapshot.snapshot_data->\'sourceSnapshot\' AS "sourceSnapshot",',
        'COALESCE(price_snapshot.snapshot_data #>> \'{sourceSnapshot,travelProduct,content,title}\', product.slug) AS "tripTitle",',
        'price_snapshot.currency AS "priceCurrency", price_snapshot.subtotal::text AS subtotal,',
        'price_snapshot.discount_total::text AS "discountTotal", price_snapshot.fee_total::text AS "feeTotal",',
        'price_snapshot.tax_total::text AS "taxTotal", price_snapshot.grand_total::text AS "grandTotal",',
        'COALESCE(price_lines.items, \'[]\'::jsonb) AS "priceLines",',
        "COALESCE(participant_summary.items, '[]'::jsonb) AS participants,",
        'refund_snapshot.policy_code_snapshot AS "refundPolicyCode",',
        'refund_snapshot.policy_version_snapshot AS "refundPolicyVersion",',
        'refund_snapshot.rules_snapshot AS "refundRules", refund_snapshot.captured_at AS "refundPolicyCapturedAt",',
        'payment_summary.payment_plan AS "paymentPlan", payment_summary.status AS "paymentStatus",',
        'payment_summary.amount_due::text AS "amountDue", payment_summary.deposit_amount::text AS "depositAmount",',
        'payment_summary.deposit_due_at AS "depositDueAt", payment_summary.balance_due_at AS "balanceDueAt",',
        'payment_summary.paid_amount::text AS "paidAmount", payment_summary.remaining_amount::text AS "remainingAmount"',
        'FROM bookings booking',
        'INNER JOIN departures departure ON departure.id = booking.departure_id',
        'INNER JOIN travel_products product ON product.id = booking.travel_product_id',
        'LEFT JOIN booking_price_snapshots price_snapshot ON price_snapshot.booking_id = booking.id',
        'LEFT JOIN booking_refund_policy_snapshots refund_snapshot ON refund_snapshot.booking_id = booking.id',
        'LEFT JOIN LATERAL (',
        '  SELECT jsonb_agg(jsonb_build_object(',
        "    'type', line.line_type, 'description', line.description, 'quantity', line.quantity::text,",
        "    'unitAmount', line.unit_amount::text, 'lineTotal', line.line_total::text",
        '  ) ORDER BY line.id) AS items',
        '  FROM booking_price_snapshot_lines line WHERE line.booking_id = booking.id',
        ') price_lines ON TRUE',
        'LEFT JOIN LATERAL (',
        '  SELECT jsonb_agg(jsonb_build_object(',
        "    'participantReference', participant.participant_reference, 'status', participant.status,",
        "    'currentDepartureReference', active_departure.departure_reference,",
        "    'currentDepartureStartsAt', active_departure.starts_at",
        '  ) ORDER BY active_departure.starts_at NULLS LAST, participant.participant_reference) AS items',
        '  FROM booking_participants participant',
        '  LEFT JOIN LATERAL (',
        '    SELECT assignment.departure_id',
        '    FROM booking_participant_departure_assignments assignment',
        '    WHERE assignment.booking_id = booking.id AND assignment.booking_participant_id = participant.id',
        "      AND assignment.status = 'ACTIVE'",
        '    ORDER BY assignment.assignment_sequence DESC LIMIT 1',
        '  ) active_assignment ON TRUE',
        '  LEFT JOIN departures active_departure ON active_departure.id = active_assignment.departure_id',
        '  WHERE participant.booking_id = booking.id',
        ') participant_summary ON TRUE',
        'LEFT JOIN LATERAL (',
        '  SELECT obligation.payment_plan, obligation.status, obligation.amount_due, obligation.deposit_amount,',
        '    obligation.deposit_due_at, obligation.balance_due_at,',
        '    COALESCE(SUM(payment.amount), 0)::numeric(14,2) AS paid_amount,',
        '    GREATEST(obligation.amount_due - COALESCE(SUM(payment.amount), 0), 0)::numeric(14,2) AS remaining_amount',
        '  FROM payment_obligations obligation',
        '  LEFT JOIN payment_transactions payment ON payment.payment_obligation_id = obligation.id',
        '  WHERE obligation.booking_id = booking.id',
        '  GROUP BY obligation.id',
        ') payment_summary ON TRUE',
        'WHERE booking.id = $1::uuid AND booking.confirmed_at IS NOT NULL',
        'LIMIT 1',
      ].join(' '),
      bookingId,
    );
    const row = rows[0];
    if (!row) throw new NotFoundException({ code: 'BOOKING_NOT_FOUND' });

    return {
      data: {
        id: row.id,
        bookingReference: row.bookingReference,
        bookingStatus: row.bookingStatus,
        participationType: row.participationType,
        confirmedAt: row.confirmedAt,
        createdAt: row.createdAt,
        participantCount: row.participantCount,
        currency: row.currency,
        trip: { slug: row.tripSlug, title: row.tripTitle },
        participants: row.participants,
        departure: {
          reference: row.departureReference,
          startsAt: row.departureStartsAt,
          endsAt: row.departureEndsAt,
        },
        priceSnapshot: row.priceCurrency
          ? {
              currency: row.priceCurrency,
              subtotal: row.subtotal,
              discountTotal: row.discountTotal,
              feeTotal: row.feeTotal,
              taxTotal: row.taxTotal,
              grandTotal: row.grandTotal,
              source: row.sourceSnapshot,
              lines: row.priceLines,
            }
          : null,
        refundPolicySnapshot: row.refundPolicyCode
          ? {
              code: row.refundPolicyCode,
              version: row.refundPolicyVersion,
              rules: row.refundRules,
              capturedAt: row.refundPolicyCapturedAt,
            }
          : null,
        payment: row.paymentPlan
          ? {
              plan: row.paymentPlan,
              status: row.paymentStatus,
              amountDue: row.amountDue,
              depositAmount: row.depositAmount,
              depositDueAt: row.depositDueAt,
              balanceDueAt: row.balanceDueAt,
              paidAmount: row.paidAmount,
              remainingAmount: row.remainingAmount,
            }
          : null,
      },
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
