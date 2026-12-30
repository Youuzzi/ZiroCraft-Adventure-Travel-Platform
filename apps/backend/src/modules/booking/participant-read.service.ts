import { BadRequestException, Injectable } from '@nestjs/common';
import { PrismaService } from '@zirocraft/database';
import { AuditService } from '../identity-access/audit/audit.service.js';
import type { AuditRequestContext } from '../../common/request-context.js';
import { PaymentAllocationService, minorUnitsToMoney } from '../payment/allocation.service.js';
import { WhatsAppRecipientProtectionService } from '../whatsapp/recipient-protection.service.js';
import { ParticipantPiiEncryptionService } from './security/participant-pii-encryption.service.js';

export type ParticipantReadFilters = {
  q?: string;
  departureId?: string;
  status?: string;
  limit?: string;
  offset?: string;
};

type ParticipantRow = {
  participantId: string;
  bookingId: string;
  participantReference: string;
  participantStatus: string;
  bookingReference: string;
  tripTitle: string;
  departureReference: string | null;
  departureStartsAt: Date | null;
  assignmentStatus: string | null;
  currency: string;
};

type ParticipantPiiRow = {
  participantId: string;
  participantName: string;
  participantNameCiphertext: string | null;
  phoneCiphertext?: string | null;
};

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const STATUSES = new Set(['ACTIVE', 'CANCELLED', 'FORFEITED']);

@Injectable()
export class ParticipantReadService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly allocation: PaymentAllocationService,
    private readonly audit: AuditService,
    private readonly whatsappRecipients: WhatsAppRecipientProtectionService,
    private readonly pii: ParticipantPiiEncryptionService,
  ) {}

  async list(
    actorUserId: string,
    includePii: boolean,
    input: ParticipantReadFilters,
    context: AuditRequestContext,
    options: { includePhone?: boolean } = {},
  ) {
    const includePhone = options.includePhone ?? true;
    const filters = this.normalize(input);
    return this.prisma.$transaction(async (tx) => {
      const joins = [
        'FROM booking_participants participant',
        'INNER JOIN bookings booking ON booking.id = participant.booking_id AND booking.confirmed_at IS NOT NULL',
        'LEFT JOIN LATERAL (SELECT assignment.departure_id, assignment.status AS assignment_status ' +
          'FROM booking_participant_departure_assignments assignment ' +
          'WHERE assignment.booking_id = booking.id AND assignment.booking_participant_id = participant.id ' +
          'ORDER BY assignment.assignment_sequence DESC LIMIT 1) current_assignment ON TRUE',
        'LEFT JOIN departures departure ON departure.id = current_assignment.departure_id',
        'INNER JOIN travel_products product ON product.id = booking.travel_product_id',
        "LEFT JOIN travel_product_revisions revision ON revision.id = product.published_revision_id AND revision.travel_product_id = product.id AND revision.publication_state = 'PUBLISHED'",
        'INNER JOIN payment_obligations obligation ON obligation.booking_id = booking.id',
      ].join(' ');
      const where = [
        '($1::text IS NULL OR participant.participant_reference ILIKE $1 OR booking.booking_reference ILIKE $1 ' +
          'OR departure.departure_reference ILIKE $1 OR ($4::boolean AND participant.full_name ILIKE $1))',
        '($2::uuid IS NULL OR EXISTS (SELECT 1 FROM booking_participant_departure_assignments filter_assignment ' +
          'WHERE filter_assignment.booking_participant_id = participant.id AND filter_assignment.booking_id = booking.id ' +
          'AND filter_assignment.departure_id = $2::uuid))',
        '($3::text IS NULL OR participant.status = $3)',
      ].join(' AND ');
      const args = [filters.q, filters.departureId, filters.status, includePii];
      const [rows, totals] = await Promise.all([
        tx.$queryRawUnsafe<ParticipantRow[]>(
          [
            'SELECT participant.id::text AS "participantId", booking.id::text AS "bookingId",',
            'participant.participant_reference AS "participantReference", participant.status AS "participantStatus",',
            'booking.booking_reference AS "bookingReference",',
            "COALESCE(revision.content_snapshot->'content'->>'title', product.slug) AS \"tripTitle\",",
            'departure.departure_reference AS "departureReference",',
            'departure.starts_at AS "departureStartsAt", current_assignment.assignment_status AS "assignmentStatus",',
            'obligation.currency AS currency',
            joins,
            'WHERE ' + where,
            'ORDER BY departure.starts_at ASC NULLS LAST, booking.booking_reference ASC, participant.participant_reference ASC',
            'LIMIT $5::integer OFFSET $6::integer',
          ].join(' '),
          ...args,
          filters.limit,
          filters.offset,
        ),
        tx.$queryRawUnsafe<Array<{ total: bigint }>>(
          ['SELECT count(*)::bigint AS total', joins, 'WHERE ' + where].join(' '),
          ...args,
        ),
      ]);

      const remainingByBooking = new Map<string, Map<string, bigint>>();
      for (const row of rows) {
        if (row.participantStatus !== 'ACTIVE' || remainingByBooking.has(row.bookingId)) continue;
        const shares = await this.allocation.getRemainingActiveParticipantShares(tx, row.bookingId);
        remainingByBooking.set(
          row.bookingId,
          new Map(shares.map((share) => [share.participantId, share.amountMinor] as const)),
        );
      }

      const piiRows =
        includePii && rows.length > 0
          ? await tx.$queryRawUnsafe<ParticipantPiiRow[]>(
              'SELECT id::text AS "participantId", full_name AS "participantName", ' +
                'full_name_ciphertext AS "participantNameCiphertext" ' +
                (includePhone ? ', phone_ciphertext AS "phoneCiphertext" ' : '') +
                'FROM booking_participants WHERE id = ANY($1::uuid[])',
              rows.map((row) => row.participantId),
            )
          : [];
      const piiById = new Map(piiRows.map((row) => [row.participantId, row] as const));

      const data = rows.map((row) => {
        const remaining =
          row.participantStatus === 'ACTIVE'
            ? (remainingByBooking.get(row.bookingId)?.get(row.participantId) ?? 0n)
            : null;
        const pii = piiById.get(row.participantId);
        return {
          participantId: row.participantId,
          participantReference: row.participantReference,
          participantStatus: row.participantStatus,
          bookingReference: row.bookingReference,
          tripTitle: row.tripTitle,
          departureReference: row.departureReference,
          departureStartsAt: row.departureStartsAt,
          assignmentStatus: row.assignmentStatus,
          participantName: pii
            ? pii.participantNameCiphertext
              ? this.pii.decrypt(pii.participantNameCiphertext, 'PARTICIPANT_NAME')
              : pii.participantName
            : null,
          ...(includePhone
            ? {
                phone: pii?.phoneCiphertext
                  ? this.whatsappRecipients.reveal(pii.phoneCiphertext)
                  : null,
              }
            : {}),
          remainingAmount: remaining === null ? null : minorUnitsToMoney(remaining),
          paymentStatus:
            remaining === null ? 'NOT_COLLECTIBLE' : remaining > 0n ? 'BALANCE_DUE' : 'PAID',
          currency: row.currency,
        };
      });

      if (includePii) {
        for (const row of data) {
          await this.audit.record(tx, {
            actorType: 'HUMAN',
            actorUserId,
            action: 'PARTICIPANT_PII_WORKSPACE_READ',
            entityType: 'BOOKING_PARTICIPANT',
            entityId: row.participantId,
            outcome: 'SUCCESS',
            requestId: context.requestId,
            sourceIp: context.sourceIp,
            userAgent: context.userAgent,
            reason: includePhone
              ? 'Admin membuka nama/kontak peserta melalui Participants workspace'
              : 'Admin membuka nama peserta untuk konteks pembayaran',
            metadata: {
              purpose: includePhone
                ? 'PARTICIPANTS_WORKSPACE'
                : 'PAYMENT_PARTICIPANT_NAME_LOOKUP',
              bookingReference: row.bookingReference,
              departureReference: row.departureReference,
            },
          });
        }
      }

      return {
        data,
        meta: {
          limit: filters.limit,
          offset: filters.offset,
          total: Number(totals[0]?.total ?? 0n),
          includesParticipantNames: includePii,
          includesContactDetails: includePii && includePhone,
          requestId: context.requestId,
        },
      };
    });
  }

  private normalize(input: ParticipantReadFilters) {
    const q = input.q?.trim() || null;
    if (q !== null && q.length > 120)
      throw new BadRequestException({ code: 'PARTICIPANT_FILTER_QUERY_INVALID' });
    if (input.departureId !== undefined && !UUID.test(input.departureId)) {
      throw new BadRequestException({ code: 'PARTICIPANT_FILTER_DEPARTURE_INVALID' });
    }
    if (input.status !== undefined && !STATUSES.has(input.status)) {
      throw new BadRequestException({ code: 'PARTICIPANT_FILTER_STATUS_INVALID' });
    }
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
      throw new BadRequestException({ code: 'PARTICIPANT_FILTER_PAGINATION_INVALID' });
    }
    return {
      q: q === null ? null : '%' + q.replace(/[\\%_]/g, (value) => '\\' + value) + '%',
      departureId: input.departureId ?? null,
      status: input.status ?? null,
      limit,
      offset,
    };
  }
}
