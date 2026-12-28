import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { PrismaService } from '@zirocraft/database';
import { OutboxService } from '../../../../src/modules/outbox/outbox.service.js';
import { PaymentObligationService } from '../../../../src/modules/payment/payment-obligation.service.js';

const enabled = Boolean(process.env.DATABASE_URL);
const productId = randomUUID();
const departureId = randomUUID();
const packageId = randomUUID();
const meetingPointId = randomUUID();
const dpBookingId = randomUUID();
const fullBookingId = randomUUID();
const rollbackBookingId = randomUUID();
const bookingIds = [dpBookingId, fullBookingId, rollbackBookingId];

describe.skipIf(!enabled)('Booking transaction command ports PostgreSQL integration', () => {
  const db = enabled ? new PrismaService() : (undefined as unknown as PrismaService);
  const obligations = new PaymentObligationService();
  const outbox = new OutboxService();

  beforeAll(async () => {
    await db.$connect();
    await db.$transaction(async (tx) => {
      // Isolate this command-port test from unrelated Booker/Package/MeetingPoint
      // source setup; PaymentObligation still references a real Booking row.
      await tx.$executeRawUnsafe("SET LOCAL session_replication_role = 'replica'");
      await tx.$executeRawUnsafe(
        'INSERT INTO travel_products (id, slug, participation_type, status) VALUES ($1::uuid, $2, $3, $4)',
        productId,
        'booking-ports-' + productId,
        'OPEN_TRIP',
        'DRAFT',
      );
      await tx.$executeRawUnsafe(
        'INSERT INTO departures (id, departure_reference, travel_product_id, price_package_id, starts_at, ends_at, booking_opens_at, booking_closes_at, status, capacity_unit, capacity_total, capacity_allocated) ' +
          "VALUES ($1::uuid, $2, $3::uuid, NULL, clock_timestamp() + INTERVAL '2 days', clock_timestamp() + INTERVAL '3 days', clock_timestamp() - INTERVAL '1 day', clock_timestamp() + INTERVAL '1 day', 'PUBLISHED', 'PARTICIPANT', 10, 0)",
        departureId,
        'PORTS-' + productId.slice(0, 20),
        productId,
      );
      await tx.$executeRawUnsafe(
        'INSERT INTO bookings (id, booking_reference, booker_id, travel_product_id, departure_id, price_package_id, meeting_point_id, status, participation_type_snapshot, participant_count, currency, grand_total) VALUES ' +
          "($1::uuid, $2, $3::uuid, $4::uuid, $5::uuid, $6::uuid, $7::uuid, 'PENDING_PAYMENT', 'OPEN_TRIP', 2, 'IDR', 1000000), " +
          "($8::uuid, $9, $10::uuid, $4::uuid, $5::uuid, $6::uuid, $7::uuid, 'PENDING_PAYMENT', 'OPEN_TRIP', 2, 'IDR', 1000000), " +
          "($11::uuid, $12, $13::uuid, $4::uuid, $5::uuid, $6::uuid, $7::uuid, 'PENDING_PAYMENT', 'OPEN_TRIP', 2, 'IDR', 1000000)",
        dpBookingId,
        'BKG-DP-' + productId.slice(0, 8),
        randomUUID(),
        productId,
        departureId,
        packageId,
        meetingPointId,
        fullBookingId,
        'BKG-FULL-' + productId.slice(0, 8),
        randomUUID(),
        rollbackBookingId,
        'BKG-RB-' + productId.slice(0, 8),
        randomUUID(),
      );
    });
  });

  afterAll(async () => {
    await db.$transaction(async (tx) => {
      await tx.$executeRawUnsafe("SET LOCAL session_replication_role = 'replica'");
      await tx.$executeRawUnsafe(
        'DELETE FROM outbox_messages WHERE aggregate_id = ANY($1::uuid[])',
        bookingIds,
      );
      await tx.$executeRawUnsafe(
        'DELETE FROM payment_obligations WHERE booking_id = ANY($1::uuid[])',
        bookingIds,
      );
      await tx.$executeRawUnsafe('DELETE FROM bookings WHERE id = ANY($1::uuid[])', bookingIds);
      await tx.$executeRawUnsafe('DELETE FROM departures WHERE id = $1::uuid', departureId);
      await tx.$executeRawUnsafe('DELETE FROM travel_products WHERE id = $1::uuid', productId);
    });
    await db.$disconnect();
  });

  it('commits one DP obligation and its Outbox event in the same transaction', async () => {
    const key = 'booking.created:' + dpBookingId;
    const balanceDueAt = new Date('2027-01-01T00:00:00.000Z');
    const result = await db.$transaction(async (tx) => {
      const obligation = await obligations.create(tx, {
        bookingId: dpBookingId,
        obligationCode: 'OBL-DP-' + dpBookingId.slice(0, 8),
        currency: 'IDR',
        amountDue: '1000000',
        paymentPlan: 'DEPOSIT_AND_BALANCE',
        depositAmount: '500000',
        balanceDueAt,
      });
      const event = await outbox.enqueue(tx, {
        deduplicationKey: key,
        eventType: 'BOOKING_CREATED',
        eventVersion: 1,
        aggregateType: 'BOOKING',
        aggregateId: dpBookingId,
        payload: { bookingId: dpBookingId, currency: 'IDR', amountDue: '1000000' },
      });
      return { obligation, event };
    });

    const rows = await db.$queryRawUnsafe<
      Array<{
        status: string;
        payment_plan: string;
        amount_due: string;
        deposit_amount: string;
        balance_due_at: Date;
      }>
    >(
      'SELECT status, payment_plan, amount_due::text AS amount_due, deposit_amount::text AS deposit_amount, balance_due_at FROM payment_obligations WHERE id = $1::uuid',
      result.obligation.paymentObligationId,
    );
    const events = await db.$queryRawUnsafe<
      Array<{ status: string; event_type: string; payload: unknown }>
    >(
      'SELECT status, event_type, payload FROM outbox_messages WHERE id = $1::uuid',
      result.event.outboxMessageId,
    );

    expect(rows[0]).toMatchObject({
      status: 'UNPAID',
      payment_plan: 'DEPOSIT_AND_BALANCE',
      amount_due: '1000000.00',
      deposit_amount: '500000.00',
    });
    expect(rows[0]?.balance_due_at.toISOString()).toBe(balanceDueAt.toISOString());
    expect(events[0]).toMatchObject({
      status: 'PENDING',
      event_type: 'BOOKING_CREATED',
      payload: { bookingId: dpBookingId, currency: 'IDR', amountDue: '1000000' },
    });
  });

  it('creates a FULL obligation with no deposit and no balance deadline', async () => {
    const created = await db.$transaction((tx) =>
      obligations.create(tx, {
        bookingId: fullBookingId,
        obligationCode: 'OBL-FULL-' + fullBookingId.slice(0, 8),
        currency: 'IDR',
        amountDue: '1000000',
        paymentPlan: 'FULL',
        depositAmount: null,
        balanceDueAt: null,
      }),
    );
    const rows = await db.$queryRawUnsafe<
      Array<{
        payment_plan: string;
        deposit_amount: string | null;
        balance_due_at: Date | null;
      }>
    >(
      'SELECT payment_plan, deposit_amount::text AS deposit_amount, balance_due_at FROM payment_obligations WHERE id = $1::uuid',
      created.paymentObligationId,
    );
    expect(rows[0]).toEqual({
      payment_plan: 'FULL',
      deposit_amount: null,
      balance_due_at: null,
    });
  });

  it('enforces one PaymentObligation per Booking and unique Outbox deduplication keys', async () => {
    await expect(
      db.$transaction((tx) =>
        obligations.create(tx, {
          bookingId: dpBookingId,
          obligationCode: 'OBL-DUP-' + dpBookingId.slice(0, 8),
          currency: 'IDR',
          amountDue: '1000000',
          paymentPlan: 'FULL',
          depositAmount: null,
          balanceDueAt: null,
        }),
      ),
    ).rejects.toBeTruthy();

    await expect(
      db.$transaction((tx) =>
        outbox.enqueue(tx, {
          deduplicationKey: 'booking.created:' + dpBookingId,
          eventType: 'BOOKING_CREATED',
          eventVersion: 1,
          aggregateType: 'BOOKING',
          aggregateId: dpBookingId,
          payload: { bookingId: dpBookingId },
        }),
      ),
    ).rejects.toBeTruthy();
  });

  it('rolls back obligation and Outbox together when the surrounding Booking transaction fails', async () => {
    const key = 'booking.created:' + rollbackBookingId;
    await expect(
      db.$transaction(async (tx) => {
        await obligations.create(tx, {
          bookingId: rollbackBookingId,
          obligationCode: 'OBL-RB-' + rollbackBookingId.slice(0, 8),
          currency: 'IDR',
          amountDue: '1000000',
          paymentPlan: 'FULL',
          depositAmount: null,
          balanceDueAt: null,
        });
        await outbox.enqueue(tx, {
          deduplicationKey: key,
          eventType: 'BOOKING_CREATED',
          eventVersion: 1,
          aggregateType: 'BOOKING',
          aggregateId: rollbackBookingId,
          payload: { bookingId: rollbackBookingId },
        });
        throw new Error('booking transaction rollback sentinel');
      }),
    ).rejects.toThrow('booking transaction rollback sentinel');

    const obligationsAfter = await db.$queryRawUnsafe<Array<{ count: number }>>(
      'SELECT COUNT(*)::integer AS count FROM payment_obligations WHERE booking_id = $1::uuid',
      rollbackBookingId,
    );
    const eventsAfter = await db.$queryRawUnsafe<Array<{ count: number }>>(
      'SELECT COUNT(*)::integer AS count FROM outbox_messages WHERE deduplication_key = $1',
      key,
    );
    expect(obligationsAfter[0]?.count).toBe(0);
    expect(eventsAfter[0]?.count).toBe(0);
  });
});
