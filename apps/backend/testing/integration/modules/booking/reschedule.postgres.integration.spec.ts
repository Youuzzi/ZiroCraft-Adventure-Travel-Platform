import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { PrismaService } from '@zirocraft/database';
import { BookingRescheduleService } from '../../../../src/modules/booking/reschedule.service.js';
import { CapacityAllocationService } from '../../../../src/modules/scheduling/capacity-allocation.service.js';

const enabled = Boolean(process.env.DATABASE_URL);
const ids = {
  actor: randomUUID(),
  booker: randomUUID(),
  product: randomUUID(),
  productRevision: randomUUID(),
  package: randomUUID(),
  meetingPoint: randomUUID(),
  sourceDeparture: randomUUID(),
  targetDeparture: randomUUID(),
  booking: randomUUID(),
  participant: randomUUID(),
  obligation: randomUUID(),
  sourceAssignment: randomUUID(),
  sourceAllocation: randomUUID(),
  depositTransaction: randomUUID(),
  balanceTransaction: randomUUID(),
};
const reference = (prefix: string) => prefix + '-' + ids.booking.replaceAll('-', '').slice(0, 12);
const earlyCreateKey = 'reschedule-early-create-integration-' + ids.booking;
const createKey = 'reschedule-create-integration-' + ids.booking;
const executeKey = 'reschedule-execute-integration-' + ids.booking;
const DAY_MS = 86_400_000;
const sourceDepartureStartsAt = new Date(Date.now() + 10 * DAY_MS);
const targetDepartureStartsAt = new Date(sourceDepartureStartsAt.getTime() + 5 * DAY_MS);
const CREATE_SCOPE = 'admin.booking.reschedule.create';
const EXECUTE_SCOPE = 'admin.booking.reschedule.execute';

describe.skipIf(!enabled)('Booking reschedule PostgreSQL integration/concurrency', () => {
  const db = enabled ? new PrismaService() : (undefined as unknown as PrismaService);
  const payments = { getRemainingActiveParticipantShares: async () => [] };
  const capacity = new CapacityAllocationService();
  const audit = { record: async () => undefined };
  const outbox = { enqueue: async () => undefined };
  const service = new BookingRescheduleService(
    db,
    payments as never,
    capacity,
    audit as never,
    outbox as never,
  );

  beforeAll(async () => {
    await db.$connect();
    await db.$transaction(async (tx) => {
      await tx.$executeRawUnsafe("SET LOCAL session_replication_role = 'replica'");
      await tx.$executeRawUnsafe(
        'INSERT INTO users (id, email, normalized_email, display_name, password_hash, status) ' +
          "VALUES ($1::uuid, $2, $2, 'Reschedule Integration Actor', 'fixture-password-hash', 'ACTIVE')",
        ids.actor,
        'reschedule-fixture-' + ids.actor + '@example.invalid',
      );
      await tx.$executeRawUnsafe(
        'INSERT INTO bookers (id, full_name, email, phone) VALUES ($1::uuid, $2, $3, $4)',
        ids.booker,
        'Reschedule Fixture Booker',
        'reschedule-booker-' + ids.booker + '@example.invalid',
        '+628123456789',
      );
      await tx.$executeRawUnsafe(
        'INSERT INTO travel_products (id, slug, participation_type, status, availability_status) ' +
          "VALUES ($1::uuid, $2, 'OPEN_TRIP', 'DRAFT', 'ON')",
        ids.product,
        'reschedule-fixture-' + ids.product,
      );
      await tx.$executeRawUnsafe(
        'INSERT INTO travel_product_revisions (id, travel_product_id, revision_number, content_snapshot, publication_state, published_at) ' +
          "VALUES ($1::uuid, $2::uuid, 1, $3::jsonb, 'PUBLISHED', NOW())",
        ids.productRevision,
        ids.product,
        JSON.stringify({ version: 1, title: 'Reschedule integration fixture' }),
      );
      await tx.$executeRawUnsafe(
        "UPDATE travel_products SET status = 'PUBLISHED', published_revision_id = $2::uuid WHERE id = $1::uuid",
        ids.product,
        ids.productRevision,
      );
      await tx.$executeRawUnsafe(
        'INSERT INTO departures (id, departure_reference, travel_product_id, price_package_id, starts_at, ends_at, booking_opens_at, booking_closes_at, status, capacity_unit, capacity_total, capacity_allocated) ' +
          "VALUES ($1::uuid, $2, $3::uuid, $4::uuid, $7::timestamptz, $8::timestamptz, $9::timestamptz, $10::timestamptz, 'PUBLISHED', 'PARTICIPANT', 5, 1), " +
          "($5::uuid, $6, $3::uuid, $4::uuid, $11::timestamptz, $12::timestamptz, $9::timestamptz, $13::timestamptz, 'PUBLISHED', 'PARTICIPANT', 5, 0)",
        ids.sourceDeparture,
        reference('RS-SOURCE'),
        ids.product,
        ids.package,
        ids.targetDeparture,
        reference('RS-TARGET'),
        sourceDepartureStartsAt,
        new Date(sourceDepartureStartsAt.getTime() + DAY_MS),
        new Date(Date.now() - 30 * DAY_MS),
        new Date(sourceDepartureStartsAt.getTime() - DAY_MS),
        targetDepartureStartsAt,
        new Date(targetDepartureStartsAt.getTime() + DAY_MS),
        new Date(targetDepartureStartsAt.getTime() - DAY_MS),
      );
      await tx.$executeRawUnsafe(
        'INSERT INTO departure_meeting_points (departure_id, travel_product_id, meeting_point_id, price_package_id, price_adjustment, currency) ' +
          "VALUES ($1::uuid, $3::uuid, $4::uuid, $5::uuid, 0.00, 'IDR'), ($2::uuid, $3::uuid, $4::uuid, $5::uuid, 0.00, 'IDR')",
        ids.sourceDeparture,
        ids.targetDeparture,
        ids.product,
        ids.meetingPoint,
        ids.package,
      );
      await tx.$executeRawUnsafe(
        'INSERT INTO bookings (id, booking_reference, booker_id, travel_product_id, departure_id, price_package_id, meeting_point_id, status, participation_type_snapshot, participant_count, currency, grand_total, checkout_intake_version, data_attested_by_booker, data_attested_at, attestation_text_version, confirmed_at, created_at) ' +
          "VALUES ($1::uuid, $2, $3::uuid, $4::uuid, $5::uuid, $6::uuid, $7::uuid, 'CONFIRMED', 'OPEN_TRIP', 1, 'IDR', 500000.00, 0, FALSE, NULL, NULL, '2026-12-01T00:00:00Z', '2026-12-01T00:00:00Z')",
        ids.booking,
        reference('NUN-B'),
        ids.booker,
        ids.product,
        ids.sourceDeparture,
        ids.package,
        ids.meetingPoint,
      );
      await tx.$executeRawUnsafe(
        'INSERT INTO booking_participants (id, participant_reference, booking_id, full_name, status) ' +
          "VALUES ($1::uuid, $2, $3::uuid, 'Reschedule Fixture Participant', 'ACTIVE')",
        ids.participant,
        reference('NUN-P'),
        ids.booking,
      );
      await tx.$executeRawUnsafe(
        'INSERT INTO payment_obligations (id, booking_id, obligation_code, currency, amount_due, payment_plan, deposit_amount, balance_due_at, status) ' +
          "VALUES ($1::uuid, $2::uuid, $3, 'IDR', 500000.00, 'DEPOSIT_AND_BALANCE', 250000.00, '2027-01-17T02:00:00Z', 'PAID')",
        ids.obligation,
        ids.booking,
        reference('OBL'),
      );
      await tx.$executeRawUnsafe(
        'INSERT INTO payment_transactions (id, transaction_reference, payment_obligation_id, booking_id, payment_stage, amount, currency, received_at) ' +
          "VALUES ($1::uuid, $2, $3::uuid, $4::uuid, 'DEPOSIT', 250000.00, 'IDR', '2026-12-01T03:00:00Z'), " +
          "($5::uuid, $6, $3::uuid, $4::uuid, 'BALANCE', 250000.00, 'IDR', '2026-12-02T03:00:00Z')",
        ids.depositTransaction,
        reference('PT-DP'),
        ids.obligation,
        ids.booking,
        ids.balanceTransaction,
        reference('PT-BAL'),
      );
      await tx.$executeRawUnsafe(
        'INSERT INTO payment_transaction_participant_allocations (payment_transaction_id, booking_id, booking_participant_id, payment_stage, allocated_amount, currency, allocation_algorithm, allocation_version) ' +
          "VALUES ($1::uuid, $2::uuid, $3::uuid, 'DEPOSIT', 250000.00, 'IDR', 'LARGEST_REMAINDER', 1), " +
          "($4::uuid, $2::uuid, $3::uuid, 'BALANCE', 250000.00, 'IDR', 'LARGEST_REMAINDER', 1)",
        ids.depositTransaction,
        ids.booking,
        ids.participant,
        ids.balanceTransaction,
      );
      await tx.$executeRawUnsafe(
        'INSERT INTO booking_participant_departure_assignments (id, booking_id, booking_participant_id, departure_id, assignment_sequence, status, assigned_at) ' +
          "VALUES ($1::uuid, $2::uuid, $3::uuid, $4::uuid, 1, 'ACTIVE', '2026-12-01T00:00:00Z')",
        ids.sourceAssignment,
        ids.booking,
        ids.participant,
        ids.sourceDeparture,
      );
      await tx.$executeRawUnsafe(
        'INSERT INTO capacity_allocations (id, departure_id, booking_id, allocation_sequence, capacity_units, participant_count, status, allocated_at) ' +
          "VALUES ($1::uuid, $2::uuid, $3::uuid, 1, 1, 1, 'ACTIVE', '2026-12-01T00:00:00Z')",
        ids.sourceAllocation,
        ids.sourceDeparture,
        ids.booking,
      );
      await tx.$executeRawUnsafe(
        'INSERT INTO capacity_allocation_participants (capacity_allocation_id, booking_id, booking_participant_id, assignment_id, status, allocated_at) ' +
          "VALUES ($1::uuid, $2::uuid, $3::uuid, $4::uuid, 'ACTIVE', '2026-12-01T00:00:00Z')",
        ids.sourceAllocation,
        ids.booking,
        ids.participant,
        ids.sourceAssignment,
      );
      await tx.$executeRawUnsafe("SET LOCAL session_replication_role = 'origin'");
      await tx.$executeRawUnsafe('SET CONSTRAINTS ALL IMMEDIATE');
    });
  });

  afterAll(async () => {
    await db.$transaction(async (tx) => {
      await tx.$executeRawUnsafe("SET LOCAL session_replication_role = 'replica'");
      await tx.$executeRawUnsafe(
        'DELETE FROM idempotency_records WHERE scope = ANY($1::varchar[]) AND idempotency_key = ANY($2::varchar[])',
        [CREATE_SCOPE, EXECUTE_SCOPE],
        [earlyCreateKey, createKey, executeKey],
      );
      await tx.$executeRawUnsafe(
        'DELETE FROM booking_reschedule_request_participants WHERE booking_id = $1::uuid',
        ids.booking,
      );
      await tx.$executeRawUnsafe(
        'DELETE FROM booking_reschedule_requests WHERE booking_id = $1::uuid',
        ids.booking,
      );
      await tx.$executeRawUnsafe(
        'DELETE FROM capacity_allocation_participants WHERE booking_id = $1::uuid',
        ids.booking,
      );
      await tx.$executeRawUnsafe(
        'DELETE FROM capacity_allocations WHERE booking_id = $1::uuid',
        ids.booking,
      );
      await tx.$executeRawUnsafe(
        'DELETE FROM booking_participant_departure_assignments WHERE booking_id = $1::uuid',
        ids.booking,
      );
      await tx.$executeRawUnsafe(
        'DELETE FROM payment_transaction_participant_allocations WHERE booking_id = $1::uuid',
        ids.booking,
      );
      await tx.$executeRawUnsafe(
        'DELETE FROM payment_transactions WHERE booking_id = $1::uuid',
        ids.booking,
      );
      await tx.$executeRawUnsafe(
        'DELETE FROM payment_obligations WHERE booking_id = $1::uuid',
        ids.booking,
      );
      await tx.$executeRawUnsafe(
        'DELETE FROM booking_participants WHERE booking_id = $1::uuid',
        ids.booking,
      );
      await tx.$executeRawUnsafe('DELETE FROM bookings WHERE id = $1::uuid', ids.booking);
      await tx.$executeRawUnsafe(
        'DELETE FROM departure_meeting_points WHERE departure_id = ANY($1::uuid[])',
        [ids.sourceDeparture, ids.targetDeparture],
      );
      await tx.$executeRawUnsafe('DELETE FROM departures WHERE id = ANY($1::uuid[])', [
        ids.sourceDeparture,
        ids.targetDeparture,
      ]);
      await tx.$executeRawUnsafe(
        'DELETE FROM travel_product_revisions WHERE travel_product_id = $1::uuid',
        ids.product,
      );
      await tx.$executeRawUnsafe('DELETE FROM travel_products WHERE id = $1::uuid', ids.product);
      await tx.$executeRawUnsafe('DELETE FROM bookers WHERE id = $1::uuid', ids.booker);
      await tx.$executeRawUnsafe('DELETE FROM users WHERE id = $1::uuid', ids.actor);
    });
    await db.$disconnect();
  });

  it('records a participant as blocked when the WhatsApp request was received earlier than H-14', async () => {
    const receivedAt = new Date(Date.now() - 5 * DAY_MS);
    const created = await service.createRequest(
      ids.booking,
      {
        participantReferences: [reference('NUN-P')],
        targetDepartureId: ids.targetDeparture,
        requestReceivedAt: receivedAt.toISOString(),
        requesterVerified: true,
        reason: 'Customer request was received outside the approved reschedule window.',
      },
      earlyCreateKey,
      ids.actor,
      { requestId: 'reschedule-early-window-integration' },
    );

    expect(created).toMatchObject({
      status: 'REJECTED',
      participants: [
        {
          participantReference: reference('NUN-P'),
          status: 'BLOCKED',
          reason: 'RESCHEDULE_REQUEST_OUTSIDE_ALLOWED_WINDOW',
        },
      ],
    });
    const stored = await db.$queryRawUnsafe<
      Array<{ request_window: string; status: string; blocked_reason: string }>
    >(
      'SELECT request_window, status, blocked_reason FROM booking_reschedule_request_participants WHERE booking_id = $1::uuid',
      ids.booking,
    );
    expect(stored).toEqual([
      {
        request_window: 'REJECTED',
        status: 'BLOCKED',
        blocked_reason: 'RESCHEDULE_REQUEST_OUTSIDE_ALLOWED_WINDOW',
      },
    ]);
  });

  it('moves the participant and capacity atomically, and replays concurrent execute requests without duplicate assignment', async () => {
    const created = await service.createRequest(
      ids.booking,
      {
        participantReferences: [reference('NUN-P')],
        targetDepartureId: ids.targetDeparture,
        requestReceivedAt: new Date(Date.now() - 60_000).toISOString(),
        requesterVerified: true,
        reason: 'Customer requests a schedule change through WhatsApp.',
      },
      createKey,
      ids.actor,
      { requestId: 'reschedule-create-integration' },
    );
    expect(created).toMatchObject({
      status: 'READY',
      participants: [{ participantReference: reference('NUN-P'), status: 'ELIGIBLE' }],
    });

    const requestReference = created.rescheduleRequestReference;
    if (typeof requestReference !== 'string' || requestReference.length === 0) {
      throw new Error('Reschedule create response did not include a valid request reference.');
    }
    const executionResults = await Promise.allSettled([
      service.executeRequest(ids.booking, requestReference, executeKey, ids.actor, {
        requestId: 'reschedule-execute-integration-1',
      }),
      service.executeRequest(ids.booking, requestReference, executeKey, ids.actor, {
        requestId: 'reschedule-execute-integration-2',
      }),
    ]);
    expect(executionResults.map((result) => result.status)).toEqual(['fulfilled', 'fulfilled']);
    if (executionResults[0].status !== 'fulfilled' || executionResults[1].status !== 'fulfilled')
      return;
    const executions = [executionResults[0].value, executionResults[1].value];
    expect(executions[0]).toEqual(executions[1]);
    expect(executions[0]).toMatchObject({
      status: 'EXECUTED',
      participants: [
        {
          participantReference: reference('NUN-P'),
          status: 'EXECUTED',
          targetDepartureId: ids.targetDeparture,
        },
      ],
    });

    const assignments = await db.$queryRawUnsafe<
      Array<{ assignment_sequence: number; departure_id: string; status: string }>
    >(
      'SELECT assignment_sequence, departure_id::text AS departure_id, status FROM booking_participant_departure_assignments ' +
        'WHERE booking_id = $1::uuid ORDER BY assignment_sequence',
      ids.booking,
    );
    expect(assignments).toEqual([
      { assignment_sequence: 1, departure_id: ids.sourceDeparture, status: 'RELEASED' },
      { assignment_sequence: 2, departure_id: ids.targetDeparture, status: 'ACTIVE' },
    ]);

    const departures = await db.$queryRawUnsafe<Array<{ id: string; capacity_allocated: number }>>(
      'SELECT id::text AS id, capacity_allocated FROM departures WHERE id = ANY($1::uuid[]) ORDER BY id',
      [ids.sourceDeparture, ids.targetDeparture],
    );
    expect(departures).toHaveLength(2);
    expect(departures.find((item) => item.id === ids.sourceDeparture)?.capacity_allocated).toBe(0);
    expect(departures.find((item) => item.id === ids.targetDeparture)?.capacity_allocated).toBe(1);

    const memberships = await db.$queryRawUnsafe<Array<{ departure_id: string; status: string }>>(
      'SELECT allocation.departure_id::text AS departure_id, membership.status ' +
        'FROM capacity_allocation_participants membership JOIN capacity_allocations allocation ON allocation.id = membership.capacity_allocation_id ' +
        'WHERE membership.booking_id = $1::uuid ORDER BY allocation.departure_id',
      ids.booking,
    );
    expect(memberships).toHaveLength(2);
    expect(memberships).toEqual(
      expect.arrayContaining([
        { departure_id: ids.sourceDeparture, status: 'RELEASED' },
        { departure_id: ids.targetDeparture, status: 'ACTIVE' },
      ]),
    );

    const requestRows = await db.$queryRawUnsafe<Array<{ status: string }>>(
      'SELECT status FROM booking_reschedule_requests WHERE booking_id = $1::uuid',
      ids.booking,
    );
    expect(requestRows.map((item) => item.status)).toEqual(
      expect.arrayContaining(['REJECTED', 'EXECUTED']),
    );
  });
});
