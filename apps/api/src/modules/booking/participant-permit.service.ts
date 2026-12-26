import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from "@nestjs/common";
import { createHash, randomUUID } from "node:crypto";
import { PrismaService } from "@zirocraft/database";
import type { AuditRequestContext } from "../../common/request-context.js";
import { AuditService } from "../identity-access/audit/audit.service.js";
import type { RecordParticipantPermitCodeDto } from "./participant-permit.dto.js";
import { ParticipantPiiEncryptionService } from "./security/participant-pii-encryption.service.js";

type PermitRow = {
  departureId: string;
  departureReference: string;
  departureStartsAt: Date;
  participantId: string | null;
  participantReference: string | null;
  bookingReference: string | null;
  hikingBookingCodeCiphertext: string | null;
  updatedAt: string | null;
};

function requestHash(value: unknown): string {
  return createHash("sha256")
    .update(JSON.stringify(value) ?? "null")
    .digest("hex");
}

@Injectable()
export class ParticipantPermitService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
    private readonly pii: ParticipantPiiEncryptionService,
  ) {}

  async list(
    departureId: string,
    actorUserId: string,
    context: AuditRequestContext,
  ) {
    return this.prisma.$transaction(async (tx) => {
      const rows = await tx.$queryRaw<PermitRow[]>`
        SELECT departure.id::text AS "departureId",
          departure.departure_reference AS "departureReference",
          departure.starts_at AS "departureStartsAt",
          eligible."participantId", eligible."participantReference",
          eligible."bookingReference", eligible."hikingBookingCodeCiphertext", eligible."updatedAt"
        FROM departures departure
        LEFT JOIN LATERAL (
          SELECT participant.id::text AS "participantId",
            participant.participant_reference AS "participantReference",
            booking.booking_reference AS "bookingReference",
            participant.hiking_booking_code_ciphertext AS "hikingBookingCodeCiphertext",
            to_char(participant.updated_at AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.US"Z"') AS "updatedAt"
          FROM booking_participant_departure_assignments assignment
          INNER JOIN booking_participants participant
            ON participant.id = assignment.booking_participant_id
            AND participant.booking_id = assignment.booking_id
            AND participant.status = 'ACTIVE'
          INNER JOIN bookings booking
            ON booking.id = assignment.booking_id
            AND booking.status = 'CONFIRMED'
            AND booking.confirmed_at IS NOT NULL
          INNER JOIN capacity_allocation_participants membership
            ON membership.assignment_id = assignment.id
            AND membership.booking_id = assignment.booking_id
            AND membership.booking_participant_id = participant.id
            AND membership.status = 'ACTIVE'
          INNER JOIN capacity_allocations allocation
            ON allocation.id = membership.capacity_allocation_id
            AND allocation.booking_id = assignment.booking_id
            AND allocation.departure_id = assignment.departure_id
            AND allocation.status = 'ACTIVE'
          WHERE assignment.departure_id = departure.id
            AND assignment.status = 'ACTIVE'
          ORDER BY booking.booking_reference, participant.participant_reference
        ) eligible ON TRUE
        WHERE departure.id = ${departureId}::uuid
        ORDER BY eligible."bookingReference" NULLS FIRST, eligible."participantReference" NULLS FIRST
      `;
      const first = rows[0];
      if (!first) throw new NotFoundException({ code: "DEPARTURE_NOT_FOUND" });

      const participants = rows
        .filter(
          (
            row,
          ): row is PermitRow & {
            participantId: string;
            participantReference: string;
            bookingReference: string;
            updatedAt: string;
          } =>
            Boolean(
              row.participantId &&
              row.participantReference &&
              row.bookingReference &&
              row.updatedAt,
            ),
        )
        .map((row) => {
          const hikingBookingCode = row.hikingBookingCodeCiphertext
            ? this.pii.decrypt(row.hikingBookingCodeCiphertext, "PERMIT_CODE")
            : null;
          return {
            participantId: row.participantId,
            participantReference: row.participantReference,
            bookingReference: row.bookingReference,
            hikingBookingCode,
            updatedAt: row.updatedAt,
            recorded: hikingBookingCode !== null && hikingBookingCode.trim().length > 0,
          };
        });

      for (const participant of participants) {
        await this.audit.record(tx, {
          actorType: "HUMAN",
          actorUserId,
          action: "PARTICIPANT_PERMIT_WORKSPACE_READ",
          entityType: "BOOKING_PARTICIPANT",
          entityId: participant.participantId,
          outcome: "SUCCESS",
          requestId: context.requestId,
          sourceIp: context.sourceIp,
          userAgent: context.userAgent,
          reason: "Admin membuka pencatatan kode izin peserta pada Departure",
          metadata: {
            departureId,
            bookingReference: participant.bookingReference,
            participantReference: participant.participantReference,
            purpose: "PARTICIPANT_PERMIT_WORKSPACE",
          },
        });
      }

      return {
        departure: {
          id: first.departureId,
          departureReference: first.departureReference,
          startsAt: first.departureStartsAt,
        },
        participants: participants.map((participant) => ({
          participantReference: participant.participantReference,
          bookingReference: participant.bookingReference,
          hikingBookingCode: participant.hikingBookingCode,
          updatedAt: participant.updatedAt,
          recorded: participant.recorded,
        })),
      };
    });
  }

  async recordCode(
    departureId: string,
    participantReference: string,
    input: RecordParticipantPermitCodeDto,
    rawIdempotencyKey: string | undefined,
    actorUserId: string,
    context: AuditRequestContext,
  ): Promise<{ operationId: string }> {
    const code = input.hikingBookingCode.trim();
    const expectedUpdatedAt = input.expectedUpdatedAt;
    const encryptedCode = this.pii.encrypt(code, "PERMIT_CODE");
    if (
      !participantReference ||
      participantReference.trim() !== participantReference ||
      participantReference.length > 40 ||
      !code ||
      code.length > 100 ||
      !Number.isFinite(new Date(expectedUpdatedAt).getTime())
    ) {
      throw new BadRequestException({
        code: "PARTICIPANT_PERMIT_INPUT_INVALID",
      });
    }
    const key = rawIdempotencyKey?.trim();
    if (!key || key.length > 200) {
      throw new BadRequestException({ code: "IDEMPOTENCY_KEY_REQUIRED" });
    }
    const scope = `participant.permit.update:${departureId}:${participantReference}`;
    const canonical = {
      departureId,
      participantReference,
      code,
      expectedUpdatedAt,
    };
    const operationId = randomUUID();

    return this.prisma.$transaction(async (tx) => {
      const claim = await tx.$queryRaw<
        Array<{ request_hash: string; response_reference: string }>
      >`
        INSERT INTO idempotency_records (id, scope, idempotency_key, request_hash, response_reference, created_at)
        VALUES (${randomUUID()}::uuid, ${scope}, ${key}, ${requestHash(canonical)}, ${operationId}::uuid, NOW())
        ON CONFLICT (scope, idempotency_key) DO NOTHING
        RETURNING request_hash, response_reference::text AS response_reference
      `;
      if (!claim[0]) {
        const existing = await tx.$queryRaw<
          Array<{ request_hash: string; response_reference: string }>
        >`
          SELECT request_hash, response_reference::text AS response_reference
          FROM idempotency_records WHERE scope = ${scope} AND idempotency_key = ${key}
          FOR UPDATE
        `;
        if (
          !existing[0] ||
          existing[0].request_hash !== requestHash(canonical)
        ) {
          throw new ConflictException({ code: "IDEMPOTENCY_CONFLICT" });
        }
        return { operationId: existing[0].response_reference };
      }

      const departure = await tx.$queryRaw<Array<{ id: string }>>`
        SELECT id::text AS id FROM departures WHERE id = ${departureId}::uuid FOR UPDATE
      `;
      if (!departure[0])
        throw new NotFoundException({ code: "DEPARTURE_NOT_FOUND" });
      const participant = await tx.$queryRaw<
        Array<{
          id: string;
          participant_reference: string;
          booking_reference: string;
        }>
      >`
        SELECT participant.id::text AS id,
          participant.participant_reference,
          booking.booking_reference
        FROM booking_participant_departure_assignments assignment
        INNER JOIN booking_participants participant
          ON participant.id = assignment.booking_participant_id
          AND participant.booking_id = assignment.booking_id
          AND participant.status = 'ACTIVE'
        INNER JOIN bookings booking
          ON booking.id = assignment.booking_id
          AND booking.status = 'CONFIRMED'
          AND booking.confirmed_at IS NOT NULL
        INNER JOIN capacity_allocation_participants membership
          ON membership.assignment_id = assignment.id
          AND membership.booking_id = assignment.booking_id
          AND membership.booking_participant_id = participant.id
          AND membership.status = 'ACTIVE'
        INNER JOIN capacity_allocations allocation
          ON allocation.id = membership.capacity_allocation_id
          AND allocation.booking_id = assignment.booking_id
          AND allocation.departure_id = assignment.departure_id
          AND allocation.status = 'ACTIVE'
        WHERE assignment.departure_id = ${departureId}::uuid
          AND participant.participant_reference = ${participantReference}
          AND assignment.status = 'ACTIVE'
        FOR UPDATE OF booking, participant, assignment, allocation, membership
      `;
      const current = participant[0];
      if (!current)
        throw new NotFoundException({
          code: "PARTICIPANT_NOT_IN_DEPARTURE_SCOPE",
        });

      const updated = await tx.$queryRaw<Array<{ updated_at: Date }>>`
        UPDATE booking_participants
        SET hiking_booking_code_ciphertext = ${encryptedCode}, updated_at = clock_timestamp()
        WHERE id = ${current.id}::uuid AND updated_at = ${expectedUpdatedAt}::timestamptz
        RETURNING updated_at
      `;
      if (!updated[0])
        throw new ConflictException({
          code: "PARTICIPANT_PERMIT_VERSION_CONFLICT",
        });

      await this.audit.record(tx, {
        actorType: "HUMAN",
        actorUserId,
        action: "PARTICIPANT_PERMIT_CODE_RECORDED",
        entityType: "BOOKING_PARTICIPANT",
        entityId: current.id,
        outcome: "SUCCESS",
        requestId: context.requestId,
        sourceIp: context.sourceIp,
        userAgent: context.userAgent,
        reason: "Admin mencatat atau memperbarui kode izin resmi peserta",
        metadata: {
          departureId,
          bookingReference: current.booking_reference,
          participantReference: current.participant_reference,
          codeRecorded: true,
        },
      });
      return { operationId };
    });
  }
}
