import { Injectable, NotFoundException, ServiceUnavailableException } from '@nestjs/common';
import { PrismaService } from '@zirocraft/database';
import { AuditService } from '../../identity-access/audit/audit.service.js';
import type { AuditRequestContext } from '../../../common/request-context.js';
import { WhatsAppRecipientProtectionService } from '../../whatsapp/recipient-protection.service.js';
import { ParticipantPiiEncryptionService } from '../../booking/security/participant-pii-encryption.service.js';

type ManifestRow = {
  departureId: string;
  departureReference: string;
  departureStartsAt: Date;
  departureStatus: string;
  bookingReference: string | null;
  participantReference: string | null;
  participantId: string | null;
  fullName: string | null;
  fullNameCiphertext: string | null;
  phoneCiphertext: string | null;
  intakeComplete: boolean | null;
};

export type DepartureManifest = {
  departure: {
    id: string;
    departureReference: string;
    startsAt: Date;
    status: string;
  };
  registeredCount: number;
  participants: Array<{
    bookingReference: string;
    participantReference: string;
    fullName: string;
    phoneMasked: string | null;
    intakeComplete: boolean;
  }>;
};

@Injectable()
export class DepartureManifestService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
    private readonly recipients: WhatsAppRecipientProtectionService,
    private readonly pii: ParticipantPiiEncryptionService,
  ) {}

  async read(
    departureId: string,
    actorUserId: string,
    context: AuditRequestContext,
  ): Promise<DepartureManifest> {
    return this.prisma.$transaction(async (tx) => {
      const rows = await tx.$queryRaw<ManifestRow[]>`
        SELECT
          departure.id::text AS "departureId",
          departure.departure_reference AS "departureReference",
          departure.starts_at AS "departureStartsAt",
          departure.status AS "departureStatus",
          eligible.booking_reference AS "bookingReference",
          eligible.participant_reference AS "participantReference",
          eligible.id::text AS "participantId",
          eligible.full_name AS "fullName",
          eligible.full_name_ciphertext AS "fullNameCiphertext",
          eligible.phone_ciphertext AS "phoneCiphertext",
          eligible."intakeComplete"
        FROM departures departure
        LEFT JOIN LATERAL (
          SELECT
            booking.booking_reference,
            participant.participant_reference,
            participant.id AS id,
            CASE
              WHEN participant.full_name_ciphertext IS NULL THEN participant.full_name
              ELSE NULL
            END AS full_name,
            participant.full_name_ciphertext AS full_name_ciphertext,
            participant.phone_ciphertext AS phone_ciphertext,
            (
              booking.checkout_intake_version IN (1, 2)
              AND participant.intake_schema_version = booking.checkout_intake_version
              AND participant.checkout_participant_slot_id IS NOT NULL
              AND participant.identity_reference_ciphertext IS NOT NULL
              AND octet_length(participant.identity_reference_ciphertext) > 0
              AND participant.phone IS NULL
              AND participant.phone_ciphertext IS NOT NULL
              AND length(btrim(participant.phone_ciphertext)) > 0
              AND participant.phone_lookup_hash ~ '^[0-9a-f]{64}$'
              AND participant.phone_masked IS NOT NULL
              AND ((participant.date_of_birth_ciphertext IS NOT NULL AND octet_length(participant.date_of_birth_ciphertext) > 0) OR participant.date_of_birth IS NOT NULL)
              AND ((participant.gender_code_ciphertext IS NOT NULL AND octet_length(participant.gender_code_ciphertext) > 0) OR participant.gender_code IN ('MALE', 'FEMALE'))
              AND ((participant.emergency_contact_name_ciphertext IS NOT NULL AND octet_length(participant.emergency_contact_name_ciphertext) > 0) OR btrim(COALESCE(participant.emergency_contact_name, '')) <> '')
              AND ((participant.emergency_contact_relationship_ciphertext IS NOT NULL AND octet_length(participant.emergency_contact_relationship_ciphertext) > 0) OR btrim(COALESCE(participant.emergency_contact_relationship, '')) <> '')
              AND ((participant.emergency_contact_phone_ciphertext IS NOT NULL AND octet_length(participant.emergency_contact_phone_ciphertext) > 0) OR btrim(COALESCE(participant.emergency_contact_phone, '')) <> '')
              AND (
                (booking.checkout_intake_version = 1
                  AND participant.registered_address_ciphertext IS NOT NULL
                  AND octet_length(participant.registered_address_ciphertext) > 0)
                OR (booking.checkout_intake_version = 2
                  AND price_snapshot.id IS NOT NULL
                  AND (COALESCE((price_snapshot.snapshot_data #>>
                    '{sourceSnapshot,travelProduct,participantRequirements,registeredAddressRequired}')::boolean, FALSE) = FALSE
                    OR (participant.registered_address_ciphertext IS NOT NULL
                      AND octet_length(participant.registered_address_ciphertext) > 0)))
              )
            ) AS "intakeComplete"
          FROM booking_participant_departure_assignments assignment
          INNER JOIN booking_participants participant
            ON participant.id = assignment.booking_participant_id
            AND participant.booking_id = assignment.booking_id
            AND participant.status = 'ACTIVE'
          INNER JOIN bookings booking
            ON booking.id = assignment.booking_id
            AND booking.status = 'CONFIRMED'
            AND booking.confirmed_at IS NOT NULL
          INNER JOIN capacity_allocation_participants allocation_participant
            ON allocation_participant.assignment_id = assignment.id
            AND allocation_participant.booking_id = assignment.booking_id
            AND allocation_participant.booking_participant_id = participant.id
            AND allocation_participant.status = 'ACTIVE'
          INNER JOIN capacity_allocations allocation
            ON allocation.id = allocation_participant.capacity_allocation_id
            AND allocation.booking_id = assignment.booking_id
            AND allocation.departure_id = assignment.departure_id
            AND allocation.status = 'ACTIVE'
          LEFT JOIN booking_price_snapshots price_snapshot
            ON price_snapshot.booking_id = booking.id
          WHERE assignment.departure_id = departure.id
            AND assignment.status = 'ACTIVE'
          ORDER BY booking.booking_reference, participant.participant_reference
        ) eligible ON TRUE
        WHERE departure.id = ${departureId}::uuid
        ORDER BY eligible.booking_reference NULLS FIRST, eligible.participant_reference NULLS FIRST
      `;
      const first = rows[0];
      if (!first) throw new NotFoundException({ code: 'DEPARTURE_NOT_FOUND' });

      const participants: DepartureManifest['participants'] = [];
      for (const row of rows) {
        if (
          !row.participantId ||
          !row.bookingReference ||
          !row.participantReference ||
          !(row.fullNameCiphertext != null || row.fullName)
        )
          continue;
        let fullName: string;
        let phoneMasked: string | null = null;
        try {
          fullName =
            row.fullNameCiphertext != null
              ? this.pii.decrypt(row.fullNameCiphertext, 'PARTICIPANT_NAME')
              : row.fullName!;
        } catch {
          throw new ServiceUnavailableException({
            code: 'MANIFEST_PII_UNAVAILABLE',
          });
        }
        if (row.phoneCiphertext != null) {
          try {
            const phone = this.recipients.reveal(row.phoneCiphertext);
            const digits = phone.replace(/\D/g, '');
            phoneMasked = digits.length >= 4 ? `••••${digits.slice(-4)}` : null;
          } catch {
            throw new ServiceUnavailableException({
              code: 'MANIFEST_CONTACT_UNAVAILABLE',
            });
          }
        }
        participants.push({
          bookingReference: row.bookingReference,
          participantReference: row.participantReference,
          fullName,
          phoneMasked,
          intakeComplete: row.intakeComplete === true,
        });
        await this.audit.record(tx, {
          actorType: 'HUMAN',
          actorUserId,
          action: 'OPERATIONS_DEPARTURE_MANIFEST_READ',
          entityType: 'BOOKING_PARTICIPANT',
          entityId: row.participantId,
          outcome: 'SUCCESS',
          requestId: context.requestId,
          sourceIp: context.sourceIp,
          userAgent: context.userAgent,
          reason: 'Admin membuka nama dan kontak tersamarkan pada manifest Departure',
          metadata: {
            departureId,
            bookingReference: row.bookingReference,
            participantReference: row.participantReference,
            purpose: 'DEPARTURE_MANIFEST',
          },
        });
      }

      return {
        departure: {
          id: first.departureId,
          departureReference: first.departureReference,
          startsAt: first.departureStartsAt,
          status: first.departureStatus,
        },
        registeredCount: participants.length,
        participants,
      };
    });
  }
}
