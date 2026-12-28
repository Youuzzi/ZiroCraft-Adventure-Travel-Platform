import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { PrismaService } from "@zirocraft/database";
import { DepartureManifestService } from "../../../../../src/modules/operations/departure-manifest/departure-manifest.service.js";

const enabled = Boolean(process.env.DATABASE_URL);
const ids = {
  product: randomUUID(),
  pricePackage: randomUUID(),
  meetingPoint: randomUUID(),
  departure: randomUUID(),
  otherDeparture: randomUUID(),
  unrelatedDeparture: randomUUID(),
  confirmedBooking: randomUUID(),
  pendingBooking: randomUUID(),
  rescheduledBooking: randomUUID(),
  crossDepartureBooking: randomUUID(),
  rescheduleRequest: randomUUID(),
  eligible: randomUUID(),
  forfeited: randomUUID(),
  releasedAssignment: randomUUID(),
  releasedParticipantAllocation: randomUUID(),
  releasedCapacityAllocation: randomUUID(),
  crossDeparture: randomUUID(),
  rescheduled: randomUUID(),
  pending: randomUUID(),
  eligibleAssignment: randomUUID(),
  forfeitedAssignment: randomUUID(),
  releasedAssignmentId: randomUUID(),
  releasedParticipantAssignment: randomUUID(),
  releasedCapacityAllocationAssignment: randomUUID(),
  crossDepartureAssignment: randomUUID(),
  rescheduledSourceAssignment: randomUUID(),
  rescheduledTargetAssignment: randomUUID(),
  pendingAssignment: randomUUID(),
  eligibleAllocation: randomUUID(),
  forfeitedAllocation: randomUUID(),
  releasedAssignmentAllocation: randomUUID(),
  releasedParticipantAllocationId: randomUUID(),
  releasedCapacityAllocationId: randomUUID(),
  crossDepartureAllocation: randomUUID(),
  rescheduledSourceAllocation: randomUUID(),
  rescheduledTargetAllocation: randomUUID(),
  pendingAllocation: randomUUID(),
  crossDepartureParentAllocation: randomUUID(),
  eligibleAllocationParticipant: randomUUID(),
  forfeitedAllocationParticipant: randomUUID(),
  releasedAssignmentAllocationParticipant: randomUUID(),
  releasedParticipantAllocationParticipant: randomUUID(),
  releasedCapacityAllocationParticipant: randomUUID(),
  crossDepartureAllocationParticipant: randomUUID(),
  rescheduledSourceAllocationParticipant: randomUUID(),
  rescheduledTargetAllocationParticipant: randomUUID(),
  pendingAllocationParticipant: randomUUID(),
  booker: randomUUID(),
};
const suffix = ids.departure.replaceAll("-", "").slice(0, 12);
const reference = (prefix: string, index: number) =>
  `${prefix}-${suffix}-${index}`;

describe.skipIf(!enabled)(
  "DepartureManifestService PostgreSQL integration",
  () => {
    const db = enabled
      ? new PrismaService()
      : (undefined as unknown as PrismaService);
    const audit = { record: async () => undefined };
    const recipients = { reveal: () => "+6281234567890" };
    const service = new DepartureManifestService(
      db,
      audit as never,
      recipients as never,
    );

    beforeAll(async () => {
      await db.$connect();
      await db.$transaction(async (tx) => {
        await tx.$executeRawUnsafe(
          "SET LOCAL session_replication_role = 'replica'",
        );
        await tx.$executeRawUnsafe(
          "INSERT INTO bookers (id, full_name, email, phone) VALUES ($1::uuid, 'Manifest Fixture Booker', $2, '+6281234567000')",
          ids.booker,
          `manifest-${suffix}@example.invalid`,
        );
        await tx.$executeRawUnsafe(
          "INSERT INTO travel_products (id, slug, participation_type, status, availability_status) VALUES ($1::uuid, $2, 'OPEN_TRIP', 'DRAFT', 'ON')",
          ids.product,
          `manifest-fixture-${suffix}`,
        );
        await tx.$executeRawUnsafe(
          "INSERT INTO price_packages (id, travel_product_id, code, name, pricing_mode, pricing_unit, min_participants, max_participants, base_amount, currency, is_public, is_active, valid_from) " +
            "VALUES ($1::uuid, $2::uuid, 'A', 'Manifest Fixture Package', 'TIERED', 'PER_PARTICIPANT', 1, 10, 100000, 'IDR', TRUE, TRUE, NOW() - INTERVAL '1 day')",
          ids.pricePackage,
          ids.product,
        );
        await tx.$executeRawUnsafe(
          "INSERT INTO meeting_points (id, code, name, address, is_active) VALUES ($1::uuid, $2, 'Manifest Fixture Meeting Point', 'Bekasi', TRUE)",
          ids.meetingPoint,
          `MP-MAN-${suffix}`,
        );
        await tx.$executeRawUnsafe(
          "INSERT INTO departures (id, departure_reference, travel_product_id, starts_at, ends_at, booking_opens_at, booking_closes_at, status, capacity_unit, capacity_total, capacity_allocated) " +
            "VALUES ($1::uuid, $2, $3::uuid, '2027-01-20T01:00:00Z', '2027-01-20T08:00:00Z', '2026-12-01T00:00:00Z', '2027-01-19T00:00:00Z', 'PUBLISHED', 'PARTICIPANT', 20, 6), " +
            "($4::uuid, $5, $3::uuid, '2027-02-20T01:00:00Z', '2027-02-20T08:00:00Z', '2026-12-01T00:00:00Z', '2027-02-19T00:00:00Z', 'PUBLISHED', 'PARTICIPANT', 20, 2), " +
            "($6::uuid, $7, $3::uuid, '2027-03-20T01:00:00Z', '2027-03-20T08:00:00Z', '2026-12-01T00:00:00Z', '2027-03-19T00:00:00Z', 'PUBLISHED', 'PARTICIPANT', 20, 1)",
          ids.departure,
          reference("DEP-MAN", 1),
          ids.product,
          ids.otherDeparture,
          reference("DEP-MAN", 2),
          ids.unrelatedDeparture,
          reference("DEP-MAN", 3),
        );
        await tx.$executeRawUnsafe(
          "INSERT INTO bookings (id, booking_reference, booker_id, travel_product_id, departure_id, price_package_id, meeting_point_id, status, participation_type_snapshot, participant_count, currency, grand_total, confirmed_at) " +
            "VALUES ($1::uuid, $2, $3::uuid, $4::uuid, $5::uuid, $6::uuid, $7::uuid, 'CONFIRMED', 'OPEN_TRIP', 5, 'IDR', 500000.00, NOW()), " +
            "($8::uuid, $9, $3::uuid, $4::uuid, $5::uuid, $6::uuid, $7::uuid, 'PENDING_PAYMENT', 'OPEN_TRIP', 1, 'IDR', 100000.00, NULL), " +
            "($10::uuid, $11, $3::uuid, $4::uuid, $5::uuid, $6::uuid, $7::uuid, 'CONFIRMED', 'OPEN_TRIP', 1, 'IDR', 100000.00, NOW()), " +
            "($12::uuid, $13, $3::uuid, $4::uuid, $5::uuid, $6::uuid, $7::uuid, 'CONFIRMED', 'OPEN_TRIP', 1, 'IDR', 100000.00, NOW())",
          ids.confirmedBooking,
          reference("NUN-B-MAN", 1),
          ids.booker,
          ids.product,
          ids.departure,
          ids.pricePackage,
          ids.meetingPoint,
          ids.pendingBooking,
          reference("NUN-B-MAN", 2),
          ids.rescheduledBooking,
          reference("NUN-B-MAN", 3),
          ids.crossDepartureBooking,
          reference("NUN-B-MAN", 4),
        );
        await tx.$executeRawUnsafe(
          "INSERT INTO booking_participants (id, participant_reference, booking_id, full_name, status) VALUES " +
            "($1::uuid, $9, $17::uuid, 'Eligible Manifest Participant', 'ACTIVE'), " +
            "($2::uuid, $10, $17::uuid, 'Forfeited Manifest Participant', 'FORFEITED'), " +
            "($3::uuid, $11, $17::uuid, 'Released Assignment Participant', 'ACTIVE'), " +
            "($4::uuid, $12, $17::uuid, 'Released Allocation Participant', 'ACTIVE'), " +
            "($5::uuid, $13, $17::uuid, 'Released Capacity Allocation Participant', 'ACTIVE'), " +
            "($6::uuid, $14, $20::uuid, 'Cross Departure Participant', 'ACTIVE'), " +
            "($7::uuid, $15, $19::uuid, 'Rescheduled Manifest Participant', 'ACTIVE'), " +
            "($8::uuid, $16, $18::uuid, 'Pending Booking Participant', 'ACTIVE')",
          ids.eligible,
          ids.forfeited,
          ids.releasedAssignment,
          ids.releasedParticipantAllocation,
          ids.releasedCapacityAllocation,
          ids.crossDeparture,
          ids.rescheduled,
          ids.pending,
          reference("NUN-P-MAN", 1),
          reference("NUN-P-MAN", 2),
          reference("NUN-P-MAN", 3),
          reference("NUN-P-MAN", 4),
          reference("NUN-P-MAN", 5),
          reference("NUN-P-MAN", 6),
          reference("NUN-P-MAN", 7),
          reference("NUN-P-MAN", 8),
          ids.confirmedBooking,
          ids.pendingBooking,
          ids.rescheduledBooking,
          ids.crossDepartureBooking,
        );
        const participantRows = [
          [
            ids.eligible,
            ids.eligibleAssignment,
            ids.eligibleAllocation,
            ids.eligibleAllocationParticipant,
            "ACTIVE",
            "ACTIVE",
          ],
          [
            ids.forfeited,
            ids.forfeitedAssignment,
            ids.eligibleAllocation,
            ids.forfeitedAllocationParticipant,
            "ACTIVE",
            "ACTIVE",
          ],
          [
            ids.releasedAssignment,
            ids.releasedAssignmentId,
            ids.eligibleAllocation,
            ids.releasedAssignmentAllocationParticipant,
            "RELEASED",
            "ACTIVE",
          ],
          [
            ids.releasedParticipantAllocation,
            ids.releasedParticipantAssignment,
            ids.eligibleAllocation,
            ids.releasedParticipantAllocationParticipant,
            "ACTIVE",
            "RELEASED",
          ],
          [
            ids.releasedCapacityAllocation,
            ids.releasedCapacityAllocationAssignment,
            ids.releasedCapacityAllocationId,
            ids.releasedCapacityAllocationParticipant,
            "ACTIVE",
            "ACTIVE",
          ],
          [
            ids.crossDeparture,
            ids.crossDepartureAssignment,
            ids.crossDepartureParentAllocation,
            ids.crossDepartureAllocationParticipant,
            "ACTIVE",
            "ACTIVE",
          ],
          [
            ids.pending,
            ids.pendingAssignment,
            ids.pendingAllocation,
            ids.pendingAllocationParticipant,
            "ACTIVE",
            "ACTIVE",
          ],
        ] as const;
        for (const [
          participantId,
          assignmentId,
          allocationId,
          allocationParticipantId,
          assignmentStatus,
          participantAllocationStatus,
        ] of participantRows) {
          const bookingId = participantId === ids.pending
            ? ids.pendingBooking
            : participantId === ids.crossDeparture
              ? ids.crossDepartureBooking
              : ids.confirmedBooking;
          await tx.$executeRawUnsafe(
            "INSERT INTO booking_participant_departure_assignments (id, booking_id, booking_participant_id, departure_id, assignment_sequence, status, released_at) " +
              "VALUES ($1::uuid, $2::uuid, $3::uuid, $4::uuid, 1, $5::varchar, CASE WHEN $5::varchar = 'RELEASED' THEN NOW() ELSE NULL END)",
            assignmentId,
            bookingId,
            participantId,
            participantId === ids.crossDeparture ? ids.unrelatedDeparture : ids.departure,
            assignmentStatus,
          );
          await tx.$executeRawUnsafe(
            "INSERT INTO capacity_allocation_participants (id, capacity_allocation_id, booking_id, booking_participant_id, assignment_id, status, released_at) " +
              "VALUES ($1::uuid, $2::uuid, $3::uuid, $4::uuid, $5::uuid, $6::varchar, CASE WHEN $6::varchar = 'RELEASED' THEN NOW() ELSE NULL END)",
            allocationParticipantId,
            allocationId,
            bookingId,
            participantId,
            assignmentId,
            participantAllocationStatus,
          );
        }
        await tx.$executeRawUnsafe(
          "INSERT INTO capacity_allocations (id, departure_id, booking_id, allocation_sequence, capacity_units, participant_count, status, allocated_at, released_at) " +
            "VALUES ($1::uuid, $3::uuid, $4::uuid, 1, 5, 5, 'ACTIVE', NOW(), NULL), " +
            "($2::uuid, $3::uuid, $5::uuid, 1, 1, 1, 'ACTIVE', NOW(), NULL), " +
            "($6::uuid, $3::uuid, $4::uuid, 2, 0, 1, 'RELEASED', NOW(), NOW()), " +
            "($7::uuid, $8::uuid, $9::uuid, 1, 1, 1, 'ACTIVE', NOW(), NULL)",
          ids.eligibleAllocation,
          ids.pendingAllocation,
          ids.departure,
          ids.confirmedBooking,
          ids.pendingBooking,
          ids.releasedCapacityAllocationId,
          ids.crossDepartureParentAllocation,
          ids.unrelatedDeparture,
          ids.crossDepartureBooking,
        );
        await tx.$executeRawUnsafe(
          "INSERT INTO booking_reschedule_requests (id, booking_id, request_reference, scope_type, channel, request_received_at, requester_verified_at, target_departure_id, status, reason, created_by_user_id) " +
            "VALUES ($1::uuid, $2::uuid, $3, 'PARTICIPANTS', 'WHATSAPP', NOW(), NOW(), $4::uuid, 'EXECUTED', 'Manifest reschedule fixture', $5::uuid)",
          ids.rescheduleRequest,
          ids.rescheduledBooking,
          reference("NUN-R-MAN", 1),
          ids.otherDeparture,
          randomUUID(),
        );
        await tx.$executeRawUnsafe(
          "INSERT INTO booking_participant_departure_assignments (id, booking_id, booking_participant_id, departure_id, assignment_sequence, status, released_at, reschedule_request_id) " +
            "VALUES ($1::uuid, $3::uuid, $2::uuid, $4::uuid, 1, 'RELEASED', NOW(), NULL), " +
            "($5::uuid, $3::uuid, $2::uuid, $6::uuid, 2, 'ACTIVE', NULL, $7::uuid)",
          ids.rescheduledSourceAssignment,
          ids.rescheduled,
          ids.rescheduledBooking,
          ids.departure,
          ids.rescheduledTargetAssignment,
          ids.otherDeparture,
          ids.rescheduleRequest,
        );
        await tx.$executeRawUnsafe(
          "INSERT INTO capacity_allocations (id, departure_id, booking_id, allocation_sequence, capacity_units, participant_count, status, allocated_at, released_at) " +
            "VALUES ($1::uuid, $3::uuid, $4::uuid, 1, 0, 1, 'RELEASED', NOW(), NOW()), " +
            "($2::uuid, $5::uuid, $4::uuid, 2, 1, 1, 'ACTIVE', NOW(), NULL)",
          ids.rescheduledSourceAllocation,
          ids.rescheduledTargetAllocation,
          ids.departure,
          ids.rescheduledBooking,
          ids.otherDeparture,
        );
        await tx.$executeRawUnsafe(
          "INSERT INTO capacity_allocation_participants (id, capacity_allocation_id, booking_id, booking_participant_id, assignment_id, status, released_at) " +
            "VALUES ($1::uuid, $3::uuid, $4::uuid, $2::uuid, $5::uuid, 'RELEASED', NOW()), " +
            "($6::uuid, $7::uuid, $4::uuid, $2::uuid, $8::uuid, 'ACTIVE', NULL)",
          ids.rescheduledSourceAllocationParticipant,
          ids.rescheduled,
          ids.rescheduledSourceAllocation,
          ids.rescheduledBooking,
          ids.rescheduledSourceAssignment,
          ids.rescheduledTargetAllocationParticipant,
          ids.rescheduledTargetAllocation,
          ids.rescheduledTargetAssignment,
        );
        await tx.$executeRawUnsafe(
          "SET LOCAL session_replication_role = 'origin'",
        );
      });
    });

    afterAll(async () => {
      if (!enabled) return;
      await db.$transaction(async (tx) => {
        await tx.$executeRawUnsafe(
          "SET LOCAL session_replication_role = 'replica'",
        );
        await tx.$executeRawUnsafe(
          "DELETE FROM capacity_allocation_participants WHERE id = ANY($1::uuid[])",
          [
            ids.eligibleAllocationParticipant,
            ids.forfeitedAllocationParticipant,
            ids.releasedAssignmentAllocationParticipant,
            ids.releasedParticipantAllocationParticipant,
            ids.crossDepartureAllocationParticipant,
            ids.pendingAllocationParticipant,
            ids.releasedCapacityAllocationParticipant,
            ids.rescheduledSourceAllocationParticipant,
            ids.rescheduledTargetAllocationParticipant,
          ],
        );
        await tx.$executeRawUnsafe(
          "DELETE FROM booking_participant_departure_assignments WHERE id = ANY($1::uuid[])",
          [
            ids.eligibleAssignment,
            ids.forfeitedAssignment,
            ids.releasedAssignmentId,
            ids.releasedParticipantAssignment,
            ids.crossDepartureAssignment,
            ids.pendingAssignment,
            ids.releasedCapacityAllocationAssignment,
            ids.rescheduledSourceAssignment,
            ids.rescheduledTargetAssignment,
          ],
        );
        await tx.$executeRawUnsafe(
          "DELETE FROM booking_reschedule_requests WHERE id = $1::uuid",
          ids.rescheduleRequest,
        );
        await tx.$executeRawUnsafe(
          "DELETE FROM capacity_allocations WHERE id = ANY($1::uuid[])",
          [
            ids.eligibleAllocation,
            ids.forfeitedAllocation,
            ids.releasedAssignmentAllocation,
            ids.releasedParticipantAllocationId,
            ids.crossDepartureAllocation,
            ids.pendingAllocation,
            ids.releasedCapacityAllocationId,
            ids.crossDepartureParentAllocation,
            ids.rescheduledSourceAllocation,
            ids.rescheduledTargetAllocation,
          ],
        );
        await tx.$executeRawUnsafe(
          "DELETE FROM booking_participants WHERE id = ANY($1::uuid[])",
          [
            ids.eligible,
            ids.forfeited,
            ids.releasedAssignment,
            ids.releasedParticipantAllocation,
            ids.releasedCapacityAllocation,
            ids.crossDeparture,
            ids.rescheduled,
            ids.pending,
          ],
        );
        await tx.$executeRawUnsafe(
          "DELETE FROM bookings WHERE id = ANY($1::uuid[])",
          [ids.confirmedBooking, ids.pendingBooking, ids.rescheduledBooking, ids.crossDepartureBooking],
        );
        await tx.$executeRawUnsafe(
          "DELETE FROM departures WHERE id = ANY($1::uuid[])",
          [ids.departure, ids.otherDeparture, ids.unrelatedDeparture],
        );
        await tx.$executeRawUnsafe(
          "DELETE FROM price_packages WHERE id = $1::uuid",
          ids.pricePackage,
        );
        await tx.$executeRawUnsafe(
          "DELETE FROM meeting_points WHERE id = $1::uuid",
          ids.meetingPoint,
        );
        await tx.$executeRawUnsafe(
          "DELETE FROM bookers WHERE id = $1::uuid",
          ids.booker,
        );
        await tx.$executeRawUnsafe(
          "DELETE FROM travel_products WHERE id = $1::uuid",
          ids.product,
        );
        await tx.$executeRawUnsafe(
          "SET LOCAL session_replication_role = 'origin'",
        );
      });
      await db.$disconnect();
    });

    it("returns only confirmed active participants with matching active assignments and allocations, then reflects status changes", async () => {
      const initial = await service.read(ids.departure, ids.booker, {
        requestId: "manifest-postgres-test",
      });
      expect(initial.registeredCount).toBe(1);
      expect(
        initial.participants.map((row) => row.participantReference),
      ).toEqual([reference("NUN-P-MAN", 1)]);
      const target = await service.read(ids.otherDeparture, ids.booker, {
        requestId: "manifest-postgres-reschedule-test",
      });
      expect(target.registeredCount).toBe(1);
      expect(
        target.participants.map((row) => row.participantReference),
      ).toEqual([reference("NUN-P-MAN", 7)]);

      await db.$transaction(async (tx) => {
        await tx.$executeRaw`UPDATE capacity_allocation_participants SET status = 'RELEASED', released_at = NOW() WHERE id = ${ids.eligibleAllocationParticipant}::uuid`;
        await tx.$executeRaw`UPDATE capacity_allocations SET capacity_units = capacity_units - 1 WHERE id = ${ids.eligibleAllocation}::uuid AND status = 'ACTIVE'`;
        await tx.$executeRaw`UPDATE booking_participant_departure_assignments SET status = 'RELEASED', released_at = NOW() WHERE id = ${ids.eligibleAssignment}::uuid`;
        await tx.$executeRaw`UPDATE booking_participants SET status = 'FORFEITED' WHERE id = ${ids.eligible}::uuid`;
      });
      const afterForfeiture = await service.read(ids.departure, ids.booker, {
        requestId: "manifest-postgres-test",
      });
      expect(afterForfeiture.registeredCount).toBe(0);
      expect(afterForfeiture.participants).toEqual([]);
    });
  },
);
