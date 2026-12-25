import { Injectable } from '@nestjs/common';
import { PrismaService } from '@zirocraft/database';
import { AuditService } from '../identity-access/audit/audit.service.js';
import type { AuditRequestContext } from '../../common/request-context.js';
import { PaymentAllocationService, minorUnitsToMoney } from '../payment/payment-allocation.service.js';

type ReminderCandidate = {
  participantId: string;
  bookingId: string;
  departureId: string;
  participantReference: string;
  participantName: string;
  phone: string | null;
  bookingReference: string;
  departureReference: string;
  departureStartsAt: Date;
  balanceDueAt: Date;
  currency: string;
};

@Injectable()
export class ParticipantPaymentReminderService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly allocation: PaymentAllocationService,
    private readonly audit: AuditService,
  ) {}

  async list(actorUserId: string, context: AuditRequestContext) {
    return this.prisma.$transaction(async tx => {
      const candidates = await tx.$queryRawUnsafe<ReminderCandidate[]>(
        'SELECT participant.id::text AS "participantId", booking.id::text AS "bookingId", ' +
          'departure.id::text AS "departureId", participant.participant_reference AS "participantReference", ' +
          'participant.full_name AS "participantName", participant.phone AS phone, ' +
          'booking.booking_reference AS "bookingReference", departure.departure_reference AS "departureReference", ' +
          'departure.starts_at AS "departureStartsAt", assignment.balance_due_at AS "balanceDueAt", obligation.currency AS currency ' +
        'FROM booking_participant_departure_assignments assignment ' +
        'INNER JOIN booking_participants participant ON participant.id = assignment.booking_participant_id ' +
          'AND participant.booking_id = assignment.booking_id AND participant.status = \'ACTIVE\' ' +
        'INNER JOIN bookings booking ON booking.id = assignment.booking_id AND booking.status = \'CONFIRMED\' ' +
        'INNER JOIN payment_obligations obligation ON obligation.booking_id = booking.id AND obligation.payment_plan = \'DEPOSIT_AND_BALANCE\' ' +
        'INNER JOIN departures departure ON departure.id = assignment.departure_id AND departure.status = \'PUBLISHED\' ' +
        'INNER JOIN capacity_allocation_participants membership ON membership.assignment_id = assignment.id AND membership.status = \'ACTIVE\' ' +
        'INNER JOIN capacity_allocations allocation ON allocation.id = membership.capacity_allocation_id ' +
          'AND allocation.status = \'ACTIVE\' AND allocation.departure_id = assignment.departure_id ' +
        'WHERE assignment.status = \'ACTIVE\' AND assignment.balance_due_at IS NOT NULL ' +
          'AND (clock_timestamp() AT TIME ZONE \'Asia/Jakarta\')::date >= ' +
            '((assignment.balance_due_at AT TIME ZONE \'Asia/Jakarta\')::date - 5) ' +
          'AND (clock_timestamp() AT TIME ZONE \'Asia/Jakarta\')::date <= ' +
            '((assignment.balance_due_at AT TIME ZONE \'Asia/Jakarta\')::date - 1) ' +
        'ORDER BY assignment.balance_due_at ASC, departure.starts_at ASC, participant.id ASC LIMIT 1000',
      );

      const remainingByBooking = new Map<string, Map<string, bigint>>();
      for (const candidate of candidates) {
        if (!remainingByBooking.has(candidate.bookingId)) {
          const shares = await this.allocation.getRemainingActiveParticipantShares(tx, candidate.bookingId);
          remainingByBooking.set(candidate.bookingId, new Map(shares.map(share => [share.participantId, share.amountMinor])));
        }
      }

      const data = candidates.flatMap(candidate => {
        const remaining = remainingByBooking.get(candidate.bookingId)?.get(candidate.participantId) ?? 0n;
        if (remaining <= 0n) return [];
        return [{
          participantId: candidate.participantId,
          participantReference: candidate.participantReference,
          participantName: candidate.participantName,
          phone: candidate.phone,
          bookingReference: candidate.bookingReference,
          departureReference: candidate.departureReference,
          departureStartsAt: candidate.departureStartsAt,
          balanceDueAt: candidate.balanceDueAt,
          remainingAmount: minorUnitsToMoney(remaining),
          currency: candidate.currency,
        }];
      });

      for (const item of data) {
        await this.audit.record(tx, {
          actorType: 'HUMAN',
          actorUserId,
          action: 'PARTICIPANT_PII_REMINDER_LIST_READ',
          entityType: 'BOOKING_PARTICIPANT',
          entityId: item.participantId,
          outcome: 'SUCCESS',
          requestId: context.requestId,
          sourceIp: context.sourceIp,
          userAgent: context.userAgent,
          reason: 'Admin membuka data kontak peserta untuk pengingat pelunasan H-7 sampai H-3',
          metadata: { purpose: 'H3_BALANCE_REMINDER', bookingReference: item.bookingReference, departureReference: item.departureReference },
        });
      }

      return {
        data,
        meta: {
          count: data.length,
          truncated: candidates.length === 1000,
          window: 'H-7..H-3',
          timezone: 'Asia/Jakarta',
          requestId: context.requestId,
        },
      };
    });
  }
}
