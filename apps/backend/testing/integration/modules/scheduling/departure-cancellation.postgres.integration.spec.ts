import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { PrismaService } from '@zirocraft/database';
import { CapacityAllocationService } from '../../../../src/modules/scheduling/capacity-allocation.service.js';
import { DepartureCancellationService } from '../../../../src/modules/scheduling/departure-cancellation.service.js';

const enabled = Boolean(process.env.DATABASE_URL);
const ids = {
  actor: randomUUID(),
  product: randomUUID(),
  departure: randomUUID(),
};
const reference = (prefix: string) => prefix + '-' + ids.departure.replaceAll('-', '').slice(0, 12);
const idempotencyKey = 'departure-cancel-postgres-' + ids.departure;
const scope = 'admin.scheduling.departure.cancel:' + ids.actor;
const context = { requestId: 'departure-cancel-integration-' + ids.departure };

describe.skipIf(!enabled)('DepartureCancellationService PostgreSQL integration/concurrency', () => {
  const db = enabled ? new PrismaService() : (undefined as unknown as PrismaService);
  const service = new DepartureCancellationService(
    db,
    new CapacityAllocationService(),
    { record: async () => undefined } as never,
    { enqueue: async () => undefined } as never,
  );

  beforeAll(async () => {
    await db.$connect();
    await db.$transaction(async (tx) => {
      await tx.$executeRawUnsafe("SET LOCAL session_replication_role = 'replica'");
      await tx.$executeRawUnsafe(
        'INSERT INTO users (id, email, normalized_email, display_name, password_hash, status) ' +
          "VALUES ($1::uuid, $2, $2, 'Departure Cancellation Integration Actor', 'fixture-password-hash', 'ACTIVE')",
        ids.actor,
        'departure-cancel-' + ids.actor + '@example.invalid',
      );
      await tx.$executeRawUnsafe(
        'INSERT INTO travel_products (id, slug, participation_type, status, availability_status) ' +
          "VALUES ($1::uuid, $2, 'OPEN_TRIP', 'DRAFT', 'ON')",
        ids.product,
        'departure-cancel-' + ids.product,
      );
      await tx.$executeRawUnsafe(
        'INSERT INTO departures (id, departure_reference, travel_product_id, price_package_id, starts_at, ends_at, booking_opens_at, booking_closes_at, status, capacity_unit, capacity_total, capacity_allocated) ' +
          "VALUES ($1::uuid, $2, $3::uuid, NULL, clock_timestamp() + INTERVAL '10 days', clock_timestamp() + INTERVAL '11 days', clock_timestamp() - INTERVAL '1 day', clock_timestamp() + INTERVAL '5 days', 'PUBLISHED', 'PARTICIPANT', 5, 0)",
        ids.departure,
        reference('DCE-INT'),
        ids.product,
      );
      await tx.$executeRawUnsafe("SET LOCAL session_replication_role = 'origin'");
      await tx.$executeRawUnsafe('SET CONSTRAINTS ALL IMMEDIATE');
    });
  });

  afterAll(async () => {
    await db.$transaction(async (tx) => {
      await tx.$executeRawUnsafe("SET LOCAL session_replication_role = 'replica'");
      await tx.$executeRawUnsafe(
        'DELETE FROM idempotency_records WHERE scope = $1 AND idempotency_key = $2',
        scope,
        idempotencyKey,
      );
      await tx.$executeRawUnsafe(
        'DELETE FROM departure_cancellation_events WHERE departure_id = $1::uuid',
        ids.departure,
      );
      await tx.$executeRawUnsafe('DELETE FROM departures WHERE id = $1::uuid', ids.departure);
      await tx.$executeRawUnsafe('DELETE FROM travel_products WHERE id = $1::uuid', ids.product);
      await tx.$executeRawUnsafe('DELETE FROM users WHERE id = $1::uuid', ids.actor);
    });
    await db.$disconnect();
  });

  it('serializes concurrent cancellation requests and replays one durable result', async () => {
    const departures = await db.$queryRawUnsafe<Array<{ updated_at: Date }>>(
      'SELECT updated_at FROM departures WHERE id = $1::uuid',
      ids.departure,
    );
    const expectedUpdatedAt = departures[0]?.updated_at;
    expect(expectedUpdatedAt).toBeInstanceOf(Date);
    if (!expectedUpdatedAt) throw new Error('Departure fixture was not created');

    const input = {
      reasonCategory: 'WEATHER',
      reason: 'Weather conditions exceed the approved operating threshold.',
      expectedUpdatedAt: expectedUpdatedAt.toISOString(),
    };
    const results = await Promise.all([
      service.cancelDeparture(ids.departure, input, idempotencyKey, ids.actor, context),
      service.cancelDeparture(ids.departure, input, idempotencyKey, ids.actor, context),
    ]);

    expect(results[0]).toEqual(results[1]);
    expect(results[0]).toMatchObject({
      departureId: ids.departure,
      departureReference: reference('DCE-INT'),
      status: 'OPEN',
      participantCount: 0,
      remedies: [],
    });

    const persisted = await db.$queryRawUnsafe<
      Array<{ departure_status: string; event_count: number; idempotency_count: number }>
    >(
      'SELECT departure.status AS departure_status, ' +
        '(SELECT COUNT(*)::integer FROM departure_cancellation_events WHERE departure_id = departure.id) AS event_count, ' +
        '(SELECT COUNT(*)::integer FROM idempotency_records WHERE scope = $2 AND idempotency_key = $3) AS idempotency_count ' +
        'FROM departures departure WHERE departure.id = $1::uuid',
      ids.departure,
      scope,
      idempotencyKey,
    );
    expect(persisted[0]).toEqual({
      departure_status: 'CANCELLED',
      event_count: 1,
      idempotency_count: 1,
    });

    await expect(
      service.cancelDeparture(
        ids.departure,
        { ...input, reason: 'A different cancellation reason for conflict.' },
        idempotencyKey,
        ids.actor,
        context,
      ),
    ).rejects.toMatchObject({ response: { code: 'IDEMPOTENCY_CONFLICT' } });
  });
});
