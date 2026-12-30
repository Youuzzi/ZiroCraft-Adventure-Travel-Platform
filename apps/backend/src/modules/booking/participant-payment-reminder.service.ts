import { Injectable, ServiceUnavailableException } from '@nestjs/common';
import { PrismaService } from '@zirocraft/database';
import { AuditService } from '../identity-access/audit/audit.service.js';
import type { AuditRequestContext } from '../../common/request-context.js';
import { PaymentAllocationService, minorUnitsToMoney } from '../payment/allocation.service.js';
import { WhatsAppRecipientProtectionService } from '../whatsapp/recipient-protection.service.js';
import { ParticipantPiiEncryptionService } from './security/participant-pii-encryption.service.js';

type ReminderCandidate = {
  participantId: string;
  bookingId: string;
  departureId: string;
  participantReference: string;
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
    private readonly whatsappRecipients: WhatsAppRecipientProtectionService,
    private readonly pii: ParticipantPiiEncryptionService,
  ) {}

  async list(actorUserId: string, context: AuditRequestContext) {
    return this.prisma.$transaction(async (tx) => {
      const candidates = await tx.$queryRawUnsafe<ReminderCandidate[]>(
        'SELECT participant.id::text AS "participantId", booking.id::text AS "bookingId", ' +
          'departure.id::text AS "departureId", participant.participant_reference AS "participantReference", ' +
          'booking.booking_reference AS "bookingReference", departure.departure_reference AS "departureReference", ' +
          'departure.starts_at AS "departureStartsAt", ' +
          "(((assignment.balance_due_at AT TIME ZONE 'Asia/Jakarta')::date - 1)::timestamp + interval '23 hours 59 minutes') " +
          'AT TIME ZONE \'Asia/Jakarta\' AS "balanceDueAt", obligation.currency AS currency ' +
          'FROM booking_participant_departure_assignments assignment ' +
          'INNER JOIN booking_participants participant ON participant.id = assignment.booking_participant_id ' +
          "AND participant.booking_id = assignment.booking_id AND participant.status = 'ACTIVE' " +
          "INNER JOIN bookings booking ON booking.id = assignment.booking_id AND booking.status = 'CONFIRMED' " +
          "INNER JOIN payment_obligations obligation ON obligation.booking_id = booking.id AND obligation.payment_plan = 'DEPOSIT_AND_BALANCE' " +
          "INNER JOIN departures departure ON departure.id = assignment.departure_id AND departure.status = 'PUBLISHED' " +
          "INNER JOIN capacity_allocation_participants membership ON membership.assignment_id = assignment.id AND membership.status = 'ACTIVE' " +
          'INNER JOIN capacity_allocations allocation ON allocation.id = membership.capacity_allocation_id ' +
          "AND allocation.status = 'ACTIVE' AND allocation.departure_id = assignment.departure_id " +
          "WHERE assignment.status = 'ACTIVE' AND assignment.balance_due_at IS NOT NULL " +
          "AND (clock_timestamp() AT TIME ZONE 'Asia/Jakarta')::date >= " +
          "((assignment.balance_due_at AT TIME ZONE 'Asia/Jakarta')::date - 5) " +
          "AND (clock_timestamp() AT TIME ZONE 'Asia/Jakarta')::date <= " +
          "((assignment.balance_due_at AT TIME ZONE 'Asia/Jakarta')::date - 1) " +
          'ORDER BY assignment.balance_due_at ASC, departure.starts_at ASC, participant.id ASC LIMIT 1000',
      );

      const remainingByBooking = new Map<string, Map<string, bigint>>();
      for (const candidate of candidates) {
        if (!remainingByBooking.has(candidate.bookingId)) {
          const shares = await this.allocation.getRemainingActiveParticipantShares(
            tx,
            candidate.bookingId,
          );
          remainingByBooking.set(
            candidate.bookingId,
            new Map<string, bigint>(
              shares.map((share) => [share.participantId, share.amountMinor] as const),
            ),
          );
        }
      }

      const payableCandidates = candidates.filter(
        (candidate) =>
          (remainingByBooking.get(candidate.bookingId)?.get(candidate.participantId) ?? 0n) > 0n,
      );
      const piiRows =
        payableCandidates.length > 0
          ? await tx.$queryRawUnsafe<
              Array<{
                participantId: string;
                participantName: string | null;
                participantNameCiphertext: string | null;
                phoneCiphertext: string | null;
              }>
            >(
              'SELECT id::text AS "participantId", ' +
                'CASE WHEN full_name_ciphertext IS NULL THEN full_name ELSE NULL END AS "participantName", ' +
                'full_name_ciphertext AS "participantNameCiphertext", phone_ciphertext AS "phoneCiphertext" ' +
                "FROM booking_participants WHERE id = ANY($1::uuid[]) AND status = 'ACTIVE'",
              payableCandidates.map((candidate) => candidate.participantId),
            )
          : [];
      const piiByParticipant = new Map<
        string,
        {
          participantId: string;
          participantName: string | null;
          participantNameCiphertext: string | null;
          phoneCiphertext: string | null;
        }
      >(piiRows.map((row) => [row.participantId, row] as const));

      const data = payableCandidates.flatMap((candidate) => {
        const remaining =
          remainingByBooking.get(candidate.bookingId)?.get(candidate.participantId) ?? 0n;
        const pii = piiByParticipant.get(candidate.participantId);
        if (remaining <= 0n || !pii) return [];
        let participantName: string | null;
        try {
          participantName =
            pii.participantNameCiphertext != null
              ? this.pii.decrypt(pii.participantNameCiphertext, 'PARTICIPANT_NAME')
              : pii.participantName;
        } catch {
          throw new ServiceUnavailableException({ code: 'PARTICIPANT_PII_UNAVAILABLE' });
        }
        return [
          {
            participantId: candidate.participantId,
            participantReference: candidate.participantReference,
            participantName,
            phone: pii.phoneCiphertext ? this.whatsappRecipients.reveal(pii.phoneCiphertext) : null,
            bookingReference: candidate.bookingReference,
            departureReference: candidate.departureReference,
            departureStartsAt: candidate.departureStartsAt,
            balanceDueAt: candidate.balanceDueAt,
            remainingAmount: minorUnitsToMoney(remaining),
            currency: candidate.currency,
          },
        ];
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
          metadata: {
            purpose: 'H3_BALANCE_REMINDER',
            bookingReference: item.bookingReference,
            departureReference: item.departureReference,
          },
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
