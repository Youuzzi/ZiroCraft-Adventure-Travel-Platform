import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { PrismaService } from '@zirocraft/database';
import { CapacityAllocationService } from '../../../../src/modules/scheduling/capacity-allocation.service.js';

const enabled = Boolean(process.env.DATABASE_URL);
const productId = randomUUID();
const packageId = randomUUID();
const meetingPointId = randomUUID();
const departureRaceId = randomUUID();
const departureReleaseId = randomUUID();
const departureRollbackId = randomUUID();
const bookingRaceOneId = randomUUID();
const bookingRaceTwoId = randomUUID();
const bookingReleaseId = randomUUID();
const releaseParticipantId = randomUUID();
const releaseAssignmentId = randomUUID();
const bookingRollbackId = randomUUID();

describe.skipIf(!enabled)('CapacityAllocationService PostgreSQL integration', () => {
  const db = enabled ? new PrismaService() : (undefined as unknown as PrismaService);
  const service = new CapacityAllocationService();

  beforeAll(async () => {
    await db.$connect();
    await db.$transaction(async (tx) => {
      // Fixtures bypass unrelated source FKs; command paths retain real
      // Booking/Departure allocation FKs and all allocation constraints.
      await tx.$executeRawUnsafe("SET LOCAL session_replication_role = 'replica'");
      await tx.$executeRawUnsafe(
        'INSERT INTO travel_products (id, slug, participation_type, status) VALUES ($1::uuid, $2, $3, $4)',
        productId,
        'capacity-' + productId,
        'OPEN_TRIP',
        'DRAFT',
      );
      await tx.$executeRawUnsafe(
        'INSERT INTO departures (id, departure_reference, travel_product_id, price_package_id, starts_at, ends_at, booking_opens_at, booking_closes_at, status, capacity_unit, capacity_total, capacity_allocated) VALUES ' +
          "($1::uuid, $2, $3::uuid, NULL, clock_timestamp() + INTERVAL '2 days', clock_timestamp() + INTERVAL '3 days', clock_timestamp() - INTERVAL '1 day', clock_timestamp() + INTERVAL '1 day', 'PUBLISHED', 'PARTICIPANT', 1, 0), " +
          "($4::uuid, $5, $3::uuid, NULL, clock_timestamp() + INTERVAL '2 days', clock_timestamp() + INTERVAL '3 days', clock_timestamp() - INTERVAL '1 day', clock_timestamp() + INTERVAL '1 day', 'PUBLISHED', 'PARTICIPANT', 4, 0), " +
          "($6::uuid, $7, $3::uuid, NULL, clock_timestamp() + INTERVAL '2 days', clock_timestamp() + INTERVAL '3 days', clock_timestamp() - INTERVAL '1 day', clock_timestamp() + INTERVAL '1 day', 'PUBLISHED', 'PARTICIPANT', 3, 0)",
        departureRaceId,
        'CAP-RACE-' + productId.slice(0, 12),
        productId,
        departureReleaseId,
        'CAP-REL-' + productId.slice(0, 12),
        departureRollbackId,
        'CAP-ROLL-' + productId.slice(0, 12),
      );
      await tx.$executeRawUnsafe(
        'INSERT INTO bookings (id, booking_reference, booker_id, travel_product_id, departure_id, price_package_id, meeting_point_id, status, participation_type_snapshot, participant_count, currency, grand_total) VALUES ' +
          "($1::uuid, $2, $3::uuid, $4::uuid, $5::uuid, $6::uuid, $7::uuid, 'PENDING_PAYMENT', 'OPEN_TRIP', 1, 'IDR', 100000), " +
          "($8::uuid, $9, $10::uuid, $4::uuid, $5::uuid, $6::uuid, $7::uuid, 'PENDING_PAYMENT', 'OPEN_TRIP', 1, 'IDR', 100000), " +
          "($11::uuid, $12, $13::uuid, $4::uuid, $14::uuid, $6::uuid, $7::uuid, 'PENDING_PAYMENT', 'OPEN_TRIP', 3, 'IDR', 300000), " +
          "($15::uuid, $16, $17::uuid, $4::uuid, $18::uuid, $6::uuid, $7::uuid, 'PENDING_PAYMENT', 'OPEN_TRIP', 1, 'IDR', 100000)",
        bookingRaceOneId,
        'BKG-RACE-1-' + productId.slice(0, 8),
        randomUUID(),
        productId,
        departureRaceId,
        packageId,
        meetingPointId,
        bookingRaceTwoId,
        'BKG-RACE-2-' + productId.slice(0, 8),
        randomUUID(),
        bookingReleaseId,
        'BKG-REL-' + productId.slice(0, 8),
        randomUUID(),
        departureReleaseId,
        bookingRollbackId,
        'BKG-ROLL-' + productId.slice(0, 8),
        randomUUID(),
        departureRollbackId,
      );
      await tx.$executeRawUnsafe(
        "INSERT INTO booking_participants (id, participant_reference, booking_id, full_name, status) VALUES ($1::uuid, $2, $3::uuid, $4, 'ACTIVE')",
        releaseParticipantId,
        'PAX-CAP-' + productId.slice(0, 8),
        bookingReleaseId,
        'Capacity Release Participant',
      );
      await tx.$executeRawUnsafe(
        "INSERT INTO booking_participant_departure_assignments (id, booking_id, booking_participant_id, departure_id, assignment_sequence, status) VALUES ($1::uuid, $2::uuid, $3::uuid, $4::uuid, 1, 'ACTIVE')",
        releaseAssignmentId,
        bookingReleaseId,
        releaseParticipantId,
        departureReleaseId,
      );
    });
  });

  afterAll(async () => {
    await db.$transaction(async (tx) => {
      await tx.$executeRawUnsafe("SET LOCAL session_replication_role = 'replica'");
      await tx.$executeRawUnsafe(
        'DELETE FROM capacity_allocations WHERE booking_id = ANY($1::uuid[])',
        [bookingRaceOneId, bookingRaceTwoId, bookingReleaseId, bookingRollbackId],
      );
      await tx.$executeRawUnsafe(
        'DELETE FROM capacity_allocation_participants WHERE booking_id = $1::uuid',
        bookingReleaseId,
      );
      await tx.$executeRawUnsafe(
        'DELETE FROM booking_participant_departure_assignments WHERE booking_id = $1::uuid',
        bookingReleaseId,
      );
      await tx.$executeRawUnsafe(
        'DELETE FROM booking_participants WHERE booking_id = $1::uuid',
        bookingReleaseId,
      );
      await tx.$executeRawUnsafe('DELETE FROM bookings WHERE id = ANY($1::uuid[])', [
        bookingRaceOneId,
        bookingRaceTwoId,
        bookingReleaseId,
        bookingRollbackId,
      ]);
      await tx.$executeRawUnsafe('DELETE FROM departures WHERE id = ANY($1::uuid[])', [
        departureRaceId,
        departureReleaseId,
        departureRollbackId,
      ]);
      await tx.$executeRawUnsafe('DELETE FROM travel_products WHERE id = $1::uuid', productId);
    });
    await db.$disconnect();
  });

  it('serializes concurrent last-capacity reservations without over-allocation', async () => {
    const results = await Promise.allSettled([
      db.$transaction((tx) =>
        service.reserve(tx, {
          departureId: departureRaceId,
          bookingId: bookingRaceOneId,
          participantCount: 1,
          capacityUnit: 'PARTICIPANT',
        }),
      ),
      db.$transaction((tx) =>
        service.reserve(tx, {
          departureId: departureRaceId,
          bookingId: bookingRaceTwoId,
          participantCount: 1,
          capacityUnit: 'PARTICIPANT',
        }),
      ),
    ]);

    expect(results.filter((result) => result.status === 'fulfilled')).toHaveLength(1);
    const rejected = results.find((result) => result.status === 'rejected');
    expect(rejected?.status === 'rejected' ? rejected.reason : null).toMatchObject({
      response: { code: 'DEPARTURE_CAPACITY_UNAVAILABLE' },
    });

    const departures = await db.$queryRawUnsafe<Array<{ capacity_allocated: number }>>(
      'SELECT capacity_allocated FROM departures WHERE id = $1::uuid',
      departureRaceId,
    );
    const allocations = await db.$queryRawUnsafe<Array<{ count: number }>>(
      "SELECT COUNT(*)::integer AS count FROM capacity_allocations WHERE departure_id = $1::uuid AND status = 'ACTIVE'",
      departureRaceId,
    );
    expect(departures[0]?.capacity_allocated).toBe(1);
    expect(allocations[0]?.count).toBe(1);
  });

  it('releases once and keeps the Departure counter equal to the active ledger', async () => {
    const reserved = await db.$transaction((tx) =>
      service.reserve(tx, {
        departureId: departureReleaseId,
        bookingId: bookingReleaseId,
        participantCount: 1,
        capacityUnit: 'PARTICIPANT',
      }),
    );
    expect(reserved.capacityUnits).toBe(1);
    await db.$executeRawUnsafe(
      "INSERT INTO capacity_allocation_participants (capacity_allocation_id, booking_id, booking_participant_id, assignment_id, status, allocated_at) VALUES ($1::uuid, $2::uuid, $3::uuid, $4::uuid, 'ACTIVE', clock_timestamp())",
      reserved.allocationId,
      bookingReleaseId,
      releaseParticipantId,
      releaseAssignmentId,
    );

    await expect(
      db.$transaction((tx) =>
        service.release(tx, {
          departureId: departureReleaseId,
          bookingId: bookingReleaseId,
          allocationSequence: 1,
        }),
      ),
    ).resolves.toEqual({ released: true, capacityUnits: 1 });

    await expect(
      db.$transaction((tx) =>
        service.release(tx, {
          departureId: departureReleaseId,
          bookingId: bookingReleaseId,
          allocationSequence: 1,
        }),
      ),
    ).resolves.toEqual({ released: false, capacityUnits: 0 });

    const departures = await db.$queryRawUnsafe<Array<{ capacity_allocated: number }>>(
      'SELECT capacity_allocated FROM departures WHERE id = $1::uuid',
      departureReleaseId,
    );
    const allocations = await db.$queryRawUnsafe<Array<{ status: string; capacity_units: number }>>(
      'SELECT status, capacity_units FROM capacity_allocations WHERE booking_id = $1::uuid AND allocation_sequence = 1',
      bookingReleaseId,
    );
    expect(departures[0]?.capacity_allocated).toBe(0);
    expect(allocations[0]).toEqual({ status: 'RELEASED', capacity_units: 0 });
  });

  it('rolls back the Departure counter when allocation insertion violates uniqueness', async () => {
    await db.$transaction(async (tx) => {
      await tx.$executeRawUnsafe(
        'UPDATE departures SET capacity_allocated = 1 WHERE id = $1::uuid',
        departureRollbackId,
      );
      await tx.$executeRawUnsafe(
        "INSERT INTO capacity_allocations (departure_id, booking_id, allocation_sequence, capacity_units, participant_count, status, allocated_at) VALUES ($1::uuid, $2::uuid, 1, 1, 1, 'ACTIVE', clock_timestamp())",
        departureRollbackId,
        bookingRollbackId,
      );
    });

    await expect(
      db.$transaction((tx) =>
        service.reserve(tx, {
          departureId: departureRollbackId,
          bookingId: bookingRollbackId,
          participantCount: 1,
          capacityUnit: 'PARTICIPANT',
          allocationSequence: 1,
        }),
      ),
    ).rejects.toBeTruthy();

    const departures = await db.$queryRawUnsafe<Array<{ capacity_allocated: number }>>(
      'SELECT capacity_allocated FROM departures WHERE id = $1::uuid',
      departureRollbackId,
    );
    const allocations = await db.$queryRawUnsafe<Array<{ count: number }>>(
      "SELECT COUNT(*)::integer AS count FROM capacity_allocations WHERE booking_id = $1::uuid AND status = 'ACTIVE'",
      bookingRollbackId,
    );
    expect(departures[0]?.capacity_allocated).toBe(1);
    expect(allocations[0]?.count).toBe(1);
  });
});
