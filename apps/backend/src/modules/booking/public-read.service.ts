import { Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '@zirocraft/database';
import { PublicAccessGrantService } from '../public-access/grant.service.js';

type BookingIdRow = { id: string };
type PublicBookingSummaryRow = {
  bookingReference: string;
  bookingStatus: string;
  participantCount: number;
  currency: string;
  tripTitle: string;
  departureReference: string;
  departureStartsAt: Date;
  departureEndsAt: Date;
  meetingPoint: Record<string, unknown> | null;
  itinerary: unknown;
  packageSnapshot: Record<string, unknown> | null;
  paymentPlan: string | null;
  paymentStatus: string | null;
  amountDue: string | null;
  depositAmount: string | null;
  depositDueAt: Date | null;
  balanceDueAt: Date | null;
  paidAmount: string | null;
  remainingAmount: string | null;
};

@Injectable()
export class BookingPublicReadService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly publicAccess: PublicAccessGrantService,
  ) {}

  async summary(bookingReference: string, accessToken: string) {
    return this.prisma.$transaction(async (tx) => {
      const bookingRows = await tx.$queryRaw<BookingIdRow[]>`
        SELECT id::text AS id
        FROM bookings
        WHERE booking_reference = ${bookingReference}
        LIMIT 1
      `;
      const bookingId = bookingRows[0]?.id;
      if (
        !bookingId ||
        !(await this.publicAccess.validateBookingGrant(tx, bookingId, accessToken))
      ) {
        throw new NotFoundException({ code: 'BOOKING_NOT_FOUND' });
      }

      const rows = await tx.$queryRaw<PublicBookingSummaryRow[]>`
        SELECT booking.booking_reference AS "bookingReference",
          booking.status AS "bookingStatus", booking.participant_count AS "participantCount",
          booking.currency, booking.departure_id::text AS "departureId",
          COALESCE(
            price_snapshot.snapshot_data #>> '{sourceSnapshot,travelProduct,content,title}',
            product.slug
          ) AS "tripTitle",
          departure.departure_reference AS "departureReference",
          departure.starts_at AS "departureStartsAt", departure.ends_at AS "departureEndsAt",
          price_snapshot.snapshot_data #> '{sourceSnapshot,meetingPoint}' AS "meetingPoint",
          price_snapshot.snapshot_data #> '{sourceSnapshot,itinerary}' AS itinerary,
          price_snapshot.snapshot_data #> '{sourceSnapshot,selectedTier}' AS "packageSnapshot",
          payment_summary.payment_plan AS "paymentPlan", payment_summary.payment_status AS "paymentStatus",
          payment_summary.amount_due::text AS "amountDue",
          payment_summary.deposit_amount::text AS "depositAmount",
          payment_summary.deposit_due_at AS "depositDueAt", payment_summary.balance_due_at AS "balanceDueAt",
          payment_summary.paid_amount::text AS "paidAmount",
          payment_summary.remaining_amount::text AS "remainingAmount"
        FROM bookings booking
        INNER JOIN departures departure ON departure.id = booking.departure_id
        INNER JOIN travel_products product ON product.id = booking.travel_product_id
        LEFT JOIN booking_price_snapshots price_snapshot ON price_snapshot.booking_id = booking.id
        LEFT JOIN LATERAL (
          SELECT obligation.payment_plan, obligation.amount_due, obligation.deposit_amount,
            obligation.deposit_due_at, obligation.balance_due_at,
            COALESCE(SUM(payment.amount), 0)::numeric(14,2) AS paid_amount,
            GREATEST(obligation.amount_due - COALESCE(SUM(payment.amount), 0), 0)::numeric(14,2) AS remaining_amount,
            CASE
              WHEN COALESCE(SUM(payment.amount), 0) >= obligation.amount_due THEN 'PAID'
              WHEN obligation.payment_plan = 'DEPOSIT_AND_BALANCE'
                AND COALESCE(SUM(payment.amount), 0) >= obligation.deposit_amount THEN 'PARTIALLY_PAID'
              WHEN COALESCE(SUM(payment.amount), 0) > 0 THEN 'PARTIALLY_PAID'
              ELSE 'UNPAID'
            END AS payment_status
          FROM payment_obligations obligation
          LEFT JOIN payment_transactions payment ON payment.payment_obligation_id = obligation.id
          WHERE obligation.booking_id = booking.id
          GROUP BY obligation.id
        ) payment_summary ON TRUE
        WHERE booking.id = ${bookingId}::uuid
        LIMIT 1
      `;
      const row = rows[0];
      if (!row) throw new NotFoundException({ code: 'BOOKING_NOT_FOUND' });

      return {
        data: {
          bookingReference: row.bookingReference,
          bookingStatus: row.bookingStatus,
          participantCount: row.participantCount,
          currency: row.currency,
          trip: { title: row.tripTitle },
          departure: {
            reference: row.departureReference,
            startsAt: row.departureStartsAt,
            endsAt: row.departureEndsAt,
          },
          snapshot: {
            meetingPoint: row.meetingPoint,
            itinerary: row.itinerary,
            package: row.packageSnapshot,
          },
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
    });
  }
}
