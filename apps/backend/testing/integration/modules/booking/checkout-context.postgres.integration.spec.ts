import { randomUUID } from 'node:crypto';
import type { Response } from 'express';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { PrismaService } from '@zirocraft/database';
import type { ApiRequest } from '../../../../src/common/request-context.js';
import { AuditService } from '../../../../src/modules/identity-access/audit/audit.service.js';
import { CsrfTokenService } from '../../../../src/modules/identity-access/security/csrf-token.service.js';
import { DeparturePublicService } from '../../../../src/modules/scheduling/departure-public.service.js';
import { CheckoutContextService } from '../../../../src/modules/booking/checkout-context.service.js';

const enabled = Boolean(process.env.DATABASE_URL);
const originalPublicKey = process.env.PUBLIC_ACCESS_TOKEN_HMAC_KEY;
const originalCsrfKey = process.env.CSRF_HMAC_KEY;

describe.skipIf(!enabled)('CheckoutContextService PostgreSQL integration', () => {
  const db = enabled ? new PrismaService() : (undefined as unknown as PrismaService);
  const productId = randomUUID();
  const departureId = randomUUID();
  const packageId = randomUUID();
  const departureReference = 'CTX-' + productId.replaceAll('-', '').slice(0, 20);
  const contextIds: string[] = [];
  const idempotencyKeys: string[] = [];
  let service: CheckoutContextService;
  const departureReader = {
    get: vi.fn().mockResolvedValue({
      data: {
        participationType: 'OPEN_TRIP',
        capacityUnit: 'PARTICIPANT',
        capacityAvailable: 10,
        packages: [{ pricePackageId: packageId }],
      },
    }),
    hasEligibleParticipantCount: vi.fn().mockResolvedValue(true),
  };

  beforeAll(async () => {
    process.env.PUBLIC_ACCESS_TOKEN_HMAC_KEY = Buffer.alloc(32, 31).toString('base64');
    process.env.CSRF_HMAC_KEY = Buffer.alloc(32, 47).toString('base64');
    await db.$connect();
    service = new CheckoutContextService(
      db,
      departureReader as unknown as DeparturePublicService,
      new AuditService(),
      new CsrfTokenService(),
    );
    await db.$transaction(async (tx) => {
      await tx.$executeRawUnsafe("SET LOCAL session_replication_role = 'replica'");
      await tx.$executeRawUnsafe(
        'INSERT INTO travel_products (id, slug, participation_type, status) VALUES ($1::uuid, $2, $3, $4)',
        productId,
        'checkout-context-' + productId.replaceAll('-', ''),
        'OPEN_TRIP',
        'DRAFT',
      );
      await tx.$executeRawUnsafe(
        'INSERT INTO departures (id, departure_reference, travel_product_id, price_package_id, ' +
          'starts_at, ends_at, booking_opens_at, booking_closes_at, status, capacity_unit, capacity_total, capacity_allocated) ' +
          "VALUES ($1::uuid, $2, $3::uuid, NULL, clock_timestamp() + INTERVAL '2 days', " +
          "clock_timestamp() + INTERVAL '3 days', clock_timestamp() - INTERVAL '1 day', " +
          "clock_timestamp() + INTERVAL '1 day', $4, $5, 10, 0)",
        departureId,
        departureReference,
        productId,
        'DRAFT',
        'PARTICIPANT',
      );
    });
  });

  afterAll(async () => {
    if (enabled) {
      await db.$transaction(async (tx) => {
        await tx.$executeRawUnsafe("SET LOCAL session_replication_role = 'replica'");
        await tx.$executeRawUnsafe(
          'DELETE FROM checkout_participant_slots WHERE checkout_context_id = ANY($1::uuid[])',
          contextIds,
        );
        await tx.$executeRawUnsafe(
          'DELETE FROM public_checkout_contexts WHERE id = ANY($1::uuid[])',
          contextIds,
        );
        await tx.$executeRawUnsafe(
          'DELETE FROM idempotency_records WHERE scope = $1 AND idempotency_key = ANY($2::text[])',
          'public.checkout.context.create',
          idempotencyKeys,
        );
        await tx.$executeRawUnsafe(
          'DELETE FROM audit_events WHERE entity_id = ANY($1::uuid[])',
          contextIds,
        );
        await tx.$executeRawUnsafe('DELETE FROM departures WHERE id = $1::uuid', departureId);
        await tx.$executeRawUnsafe('DELETE FROM travel_products WHERE id = $1::uuid', productId);
      });
      await db.$disconnect();
    }
    if (originalPublicKey === undefined) delete process.env.PUBLIC_ACCESS_TOKEN_HMAC_KEY;
    else process.env.PUBLIC_ACCESS_TOKEN_HMAC_KEY = originalPublicKey;
    if (originalCsrfKey === undefined) delete process.env.CSRF_HMAC_KEY;
    else process.env.CSRF_HMAC_KEY = originalCsrfKey;
  });

  async function setTripAvailability(status: 'ON' | 'OFF') {
    await db.$transaction(async (tx) => {
      await tx.$executeRawUnsafe("SET LOCAL session_replication_role = 'replica'");
      await tx.$executeRawUnsafe(
        'UPDATE travel_products SET availability_status = $2, availability_reason = $3 WHERE id = $1::uuid',
        productId,
        status,
        status === 'OFF' ? 'Penutupan akses kawasan' : null,
      );
    });
  }

  function requestContext(): ApiRequest {
    return {
      requestId: randomUUID(),
      ip: '127.0.0.1',
      get: (name: string) =>
        name.toLowerCase() === 'user-agent' ? 'checkout-context-integration' : undefined,
    } as unknown as ApiRequest;
  }

  function responseContext() {
    const headers: Record<string, string> = {};
    const response = {
      setHeader: (name: string, value: string) => {
        headers[name.toLowerCase()] = value;
        return response;
      },
    } as unknown as Response;
    return { response, headers };
  }

  it('persists only the token hash and participant slots without reserving capacity', async () => {
    const key = 'context-create-' + randomUUID();
    idempotencyKeys.push(key);
    const before = await db.$queryRawUnsafe<Array<{ capacity_allocated: number }>>(
      'SELECT capacity_allocated FROM departures WHERE id = $1::uuid',
      departureId,
    );
    const { response, headers } = responseContext();
    const result = await service.create(
      {
        checkoutKind: 'OPEN_TRIP_BOOKING',
        departureId,
        participantCount: 3,
      },
      key,
      requestContext(),
      response,
    );
    contextIds.push(result.contextId);

    expect(result.participantSlots).toHaveLength(3);
    expect(result.participantSlots.map((slot) => slot.slotNumber)).toEqual([1, 2, 3]);
    expect(result.csrfToken).toMatch(/^[A-Za-z0-9_-]{40,100}$/);
    expect(headers['set-cookie']).toContain('HttpOnly');
    expect(headers['set-cookie']).toContain('SameSite=Lax');

    const persisted = await db.$queryRawUnsafe<
      Array<{ context_token_hash: Buffer; status: string }>
    >(
      'SELECT context_token_hash, status FROM public_checkout_contexts WHERE id = $1::uuid',
      result.contextId,
    );
    expect(persisted[0]?.status).toBe('ACTIVE');
    expect(persisted[0]?.context_token_hash).toHaveLength(32);
    expect(Buffer.from(persisted[0]!.context_token_hash).toString('base64url')).not.toBe(
      headers['set-cookie']?.split(';')[0]?.split('=').slice(1).join('='),
    );

    const slots = await db.$queryRawUnsafe<Array<{ slot_number: number }>>(
      'SELECT slot_number FROM checkout_participant_slots WHERE checkout_context_id = $1::uuid ORDER BY slot_number',
      result.contextId,
    );
    expect(slots.map((slot) => slot.slot_number)).toEqual([1, 2, 3]);
    const after = await db.$queryRawUnsafe<Array<{ capacity_allocated: number }>>(
      'SELECT capacity_allocated FROM departures WHERE id = $1::uuid',
      departureId,
    );
    expect(after[0]?.capacity_allocated).toBe(before[0]?.capacity_allocated);
  });

  it('locks the active context and its exact participant slots for Booking finalization', async () => {
    const item = {
      kind: 'OPEN_TRIP_BOOKING' as const,
      departureId,
      participantCount: 3,
    };
    const key = 'context-lock-' + randomUUID();
    idempotencyKeys.push(key);
    const { response, headers } = responseContext();
    const created = await service.create(
      {
        checkoutKind: item.kind,
        departureId: item.departureId,
        participantCount: item.participantCount,
      },
      key,
      requestContext(),
      response,
    );
    contextIds.push(created.contextId);

    const cookiePair = headers['set-cookie']!.split(';')[0]!;
    const token = decodeURIComponent(cookiePair.slice(cookiePair.indexOf('=') + 1));
    const slotIds = created.participantSlots.map((slot) => slot.checkoutParticipantSlotId);
    const locked = await db.$transaction((tx) =>
      service.lockForBooking(
        tx,
        token,
        item.kind,
        item.departureId,
        item.participantCount,
        slotIds,
      ),
    );

    expect(locked.contextId).toBe(created.contextId);
    expect(locked.status).toBe('ACTIVE');
    expect(locked.participantSlots.map((slot) => slot.checkoutParticipantSlotId)).toEqual(slotIds);
    await expect(
      db.$transaction((tx) =>
        service.lockForBooking(tx, token, item.kind, item.departureId, item.participantCount, [
          randomUUID(),
          ...slotIds.slice(1),
        ]),
      ),
    ).rejects.toMatchObject({ response: { code: 'CHECKOUT_CONTEXT_SLOTS_NOT_USABLE' } });
  });

  it('blocks checkout-context creation and active-context finalization while the Trip is OFF', async () => {
    const key = 'context-trip-off-' + randomUUID();
    idempotencyKeys.push(key);
    await setTripAvailability('OFF');
    await expect(
      service.create(
        {
          checkoutKind: 'OPEN_TRIP_BOOKING',
          departureId,
          participantCount: 2,
        },
        key,
        requestContext(),
        responseContext().response,
      ),
    ).rejects.toMatchObject({
      response: { code: 'DEPARTURE_NOT_FOUND' },
    });
    const persisted = await db.$queryRawUnsafe<Array<{ count: number }>>(
      'SELECT COUNT(*)::integer AS count FROM idempotency_records WHERE scope = $1 AND idempotency_key = $2',
      'public.checkout.context.create',
      key,
    );
    expect(persisted[0]?.count).toBe(0);

    await setTripAvailability('ON');
    const createKey = 'context-off-lock-' + randomUUID();
    idempotencyKeys.push(createKey);
    const createResponse = responseContext();
    const created = await service.create(
      {
        checkoutKind: 'OPEN_TRIP_BOOKING',
        departureId,
        participantCount: 2,
      },
      createKey,
      requestContext(),
      createResponse.response,
    );
    contextIds.push(created.contextId);
    const cookiePair = createResponse.headers['set-cookie']!.split(';')[0]!;
    const token = decodeURIComponent(cookiePair.slice(cookiePair.indexOf('=') + 1));
    const slotIds = created.participantSlots.map((slot) => slot.checkoutParticipantSlotId);

    await setTripAvailability('OFF');
    await expect(
      db.$transaction((tx) =>
        service.lockForBooking(tx, token, 'OPEN_TRIP_BOOKING', departureId, 2, slotIds),
      ),
    ).rejects.toMatchObject({ response: { code: 'DEPARTURE_NOT_FOUND' } });
    await setTripAvailability('ON');
  });

  it('rejects a participant count that has no published package tier before persisting context', async () => {
    const key = 'context-tier-' + randomUUID();
    idempotencyKeys.push(key);
    departureReader.hasEligibleParticipantCount.mockResolvedValueOnce(false);

    await expect(
      service.create(
        {
          checkoutKind: 'OPEN_TRIP_BOOKING',
          departureId,
          participantCount: 3,
        },
        key,
        requestContext(),
        responseContext().response,
      ),
    ).rejects.toMatchObject({
      response: { code: 'DEPARTURE_PARTICIPANT_COUNT_UNAVAILABLE' },
    });

    expect(departureReader.hasEligibleParticipantCount).toHaveBeenCalledWith(
      departureId,
      [packageId],
      3,
    );
    const persisted = await db.$queryRawUnsafe<Array<{ count: number }>>(
      'SELECT COUNT(*)::integer AS count FROM idempotency_records WHERE scope = $1 AND idempotency_key = $2',
      'public.checkout.context.create',
      key,
    );
    expect(persisted[0]?.count).toBe(0);
  });

  it('replays one context for concurrent identical idempotency requests', async () => {
    const key = 'context-race-' + randomUUID();
    idempotencyKeys.push(key);
    const body = { checkoutKind: 'OPEN_TRIP_BOOKING' as const, departureId, participantCount: 2 };
    const firstResponse = responseContext();
    const secondResponse = responseContext();
    const [first, second] = await Promise.all([
      service.create(body, key, requestContext(), firstResponse.response),
      service.create(body, key, requestContext(), secondResponse.response),
    ]);
    contextIds.push(first.contextId, second.contextId);
    expect(first.contextId).toBe(second.contextId);
    expect(first.participantSlots).toEqual(second.participantSlots);
    expect(firstResponse.headers['set-cookie']?.split(';')[0]).toBe(
      secondResponse.headers['set-cookie']?.split(';')[0],
    );
    const rows = await db.$queryRawUnsafe<Array<{ count: bigint }>>(
      'SELECT count(*) AS count FROM public_checkout_contexts WHERE id = $1::uuid',
      first.contextId,
    );
    expect(Number(rows[0]?.count)).toBe(1);
  });

  it('rejects an idempotency key reused with a different payload', async () => {
    const key = 'context-mismatch-' + randomUUID();
    idempotencyKeys.push(key);
    const first = await service.create(
      {
        checkoutKind: 'OPEN_TRIP_BOOKING',
        departureId,
        participantCount: 1,
      },
      key,
      requestContext(),
      responseContext().response,
    );
    contextIds.push(first.contextId);
    await expect(
      service.create(
        {
          checkoutKind: 'OPEN_TRIP_BOOKING',
          departureId,
          participantCount: 2,
        },
        key,
        requestContext(),
        responseContext().response,
      ),
    ).rejects.toMatchObject({
      response: { code: 'IDEMPOTENCY_KEY_REUSED' },
    });
  });

  it('rolls back context, slots and idempotency when audit persistence fails', async () => {
    const key = 'context-rollback-' + randomUUID();
    idempotencyKeys.push(key);
    const failing = new CheckoutContextService(
      db,
      departureReader as unknown as DeparturePublicService,
      {
        record: vi.fn().mockRejectedValue(new Error('audit unavailable')),
      } as unknown as AuditService,
      new CsrfTokenService(),
    );
    await expect(
      failing.create(
        {
          checkoutKind: 'OPEN_TRIP_BOOKING',
          departureId,
          participantCount: 2,
        },
        key,
        requestContext(),
        responseContext().response,
      ),
    ).rejects.toThrow('audit unavailable');
    const rows = await db.$queryRawUnsafe<Array<{ count: bigint }>>(
      'SELECT count(*) AS count FROM idempotency_records ' +
        'WHERE scope = $1 AND idempotency_key = $2',
      'public.checkout.context.create',
      key,
    );
    expect(Number(rows[0]?.count)).toBe(0);
  });
});
