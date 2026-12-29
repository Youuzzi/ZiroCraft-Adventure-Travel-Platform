import { createHash, randomUUID } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { PrismaService } from '@zirocraft/database';
import { PaymentObligationService } from '../../../../src/modules/payment/payment-obligation.service.js';

const enabled = Boolean(process.env.DATABASE_URL);
const productId = randomUUID();
const departureId = randomUUID();
const bookingId = randomUUID();
const bookerId = randomUUID();

describe.skipIf(!enabled)('PaymentAttempt persistence PostgreSQL integration', () => {
  const db = enabled ? new PrismaService() : (undefined as unknown as PrismaService);
  const obligations = new PaymentObligationService();
  let paymentObligationId = '';

  beforeAll(async () => {
    await db.$connect();
    await db.$transaction(async (tx) => {
      await tx.$executeRawUnsafe("SET LOCAL session_replication_role = 'replica'");
      await tx.$executeRawUnsafe(
        'INSERT INTO travel_products (id, slug, participation_type, status) VALUES ($1::uuid, $2, $3, $4)',
        productId,
        'payment-attempt-' + productId,
        'OPEN_TRIP',
        'DRAFT',
      );
      await tx.$executeRawUnsafe(
        'INSERT INTO departures (id, departure_reference, travel_product_id, price_package_id, starts_at, ends_at, booking_opens_at, booking_closes_at, status, capacity_unit, capacity_total, capacity_allocated) ' +
          "VALUES ($1::uuid, $2, $3::uuid, NULL, clock_timestamp() + INTERVAL '2 days', clock_timestamp() + INTERVAL '3 days', clock_timestamp() - INTERVAL '1 day', clock_timestamp() + INTERVAL '1 day', 'PUBLISHED', 'PARTICIPANT', 10, 0)",
        departureId,
        'PAY-' + productId.slice(0, 20),
        productId,
      );
      await tx.$executeRawUnsafe(
        "INSERT INTO bookings (id, booking_reference, booker_id, travel_product_id, departure_id, price_package_id, meeting_point_id, status, participation_type_snapshot, participant_count, currency, grand_total) VALUES ($1::uuid, $2, $3::uuid, $4::uuid, $5::uuid, $6::uuid, $7::uuid, 'PENDING_PAYMENT', 'OPEN_TRIP', 2, 'IDR', 1000000)",
        bookingId,
        'BKG-PAY-' + productId.slice(0, 8),
        bookerId,
        productId,
        departureId,
        randomUUID(),
        randomUUID(),
      );
    });
    const obligation = await db.$transaction((tx) =>
      obligations.create(tx, {
        bookingId,
        obligationCode: 'OBL-PAY-' + bookingId.slice(0, 8),
        currency: 'IDR',
        amountDue: '1000000',
        paymentPlan: 'DEPOSIT_AND_BALANCE',
        depositAmount: '500000',
        balanceDueAt: new Date('2027-01-01T00:00:00.000Z'),
      }),
    );
    paymentObligationId = obligation.paymentObligationId;
  });

  afterAll(async () => {
    await db.$transaction(async (tx) => {
      await tx.$executeRawUnsafe("SET LOCAL session_replication_role = 'replica'");
      await tx.$executeRawUnsafe(
        'DELETE FROM payment_attempts WHERE payment_obligation_id = $1::uuid',
        paymentObligationId,
      );
      await tx.$executeRawUnsafe(
        'DELETE FROM payment_obligations WHERE booking_id = $1::uuid',
        bookingId,
      );
      await tx.$executeRawUnsafe('DELETE FROM bookings WHERE id = $1::uuid', bookingId);
      await tx.$executeRawUnsafe('DELETE FROM departures WHERE id = $1::uuid', departureId);
      await tx.$executeRawUnsafe('DELETE FROM travel_products WHERE id = $1::uuid', productId);
    });
    await db.$disconnect();
  });

  it('persists a Midtrans attempt bound to the obligation, stage, amount and currency', async () => {
    const attemptId = randomUUID();
    const orderReference = 'NUN-' + attemptId.replaceAll('-', '');
    await db.$executeRawUnsafe(
      "INSERT INTO payment_attempts (id, payment_obligation_id, payment_stage, attempt_number, provider, provider_order_reference, amount, currency, status) VALUES ($1::uuid, $2::uuid, 'DEPOSIT', 1, 'MIDTRANS', $3, 500000.00, 'IDR', 'PENDING')",
      attemptId,
      paymentObligationId,
      orderReference,
    );
    const rows = await db.$queryRawUnsafe<
      Array<{
        payment_stage: string;
        attempt_number: number;
        provider: string;
        amount: string;
        currency: string;
        status: string;
      }>
    >(
      'SELECT payment_stage, attempt_number, provider, amount::text AS amount, currency, status FROM payment_attempts WHERE id = $1::uuid',
      attemptId,
    );
    expect(rows[0]).toEqual({
      payment_stage: 'DEPOSIT',
      attempt_number: 1,
      provider: 'MIDTRANS',
      amount: '500000.00',
      currency: 'IDR',
      status: 'PENDING',
    });
  });

  it('rejects a duplicate provider order reference across attempts', async () => {
    const firstId = randomUUID();
    const secondId = randomUUID();
    const orderReference = 'NUN-DUP-' + firstId.replaceAll('-', '');
    await db.$executeRawUnsafe(
      "INSERT INTO payment_attempts (id, payment_obligation_id, payment_stage, attempt_number, provider, provider_order_reference, amount, currency, status) VALUES ($1::uuid, $2::uuid, 'DEPOSIT', 10, 'MIDTRANS', $3, 500000.00, 'IDR', 'PENDING')",
      firstId,
      paymentObligationId,
      orderReference,
    );
    await expect(
      db.$executeRawUnsafe(
        "INSERT INTO payment_attempts (id, payment_obligation_id, payment_stage, attempt_number, provider, provider_order_reference, amount, currency, status) VALUES ($1::uuid, $2::uuid, 'BALANCE', 11, 'MIDTRANS', $3, 500000.00, 'IDR', 'PENDING')",
        secondId,
        paymentObligationId,
        orderReference,
      ),
    ).rejects.toBeTruthy();
  });

  it('rejects duplicate attempt numbers for the same obligation and stage', async () => {
    const firstId = randomUUID();
    const secondId = randomUUID();
    const orderReference = 'NUN-SEQ-' + firstId.replaceAll('-', '');
    await db.$executeRawUnsafe(
      "INSERT INTO payment_attempts (id, payment_obligation_id, payment_stage, attempt_number, provider, provider_order_reference, amount, currency, status) VALUES ($1::uuid, $2::uuid, 'FULL', 20, 'MIDTRANS', $3, 1000000.00, 'IDR', 'PENDING')",
      firstId,
      paymentObligationId,
      orderReference,
    );
    await expect(
      db.$executeRawUnsafe(
        "INSERT INTO payment_attempts (id, payment_obligation_id, payment_stage, attempt_number, provider, provider_order_reference, amount, currency, status) VALUES ($1::uuid, $2::uuid, 'FULL', 20, 'MIDTRANS', $3, 1000000.00, 'IDR', 'PENDING')",
        secondId,
        paymentObligationId,
        'NUN-SEQ-' + secondId.replaceAll('-', ''),
      ),
    ).rejects.toBeTruthy();
  });

  it('enforces unique provider transaction references across attempts', async () => {
    const firstId = randomUUID();
    const secondId = randomUUID();
    const transactionReference = 'MIDTRANS-TX-' + firstId.replaceAll('-', '');
    await db.$executeRawUnsafe(
      "INSERT INTO payment_attempts (id, payment_obligation_id, payment_stage, attempt_number, provider, provider_order_reference, provider_transaction_reference, amount, currency, status) VALUES ($1::uuid, $2::uuid, 'FULL', 40, 'MIDTRANS', $3, $4, 1000000.00, 'IDR', 'PENDING')",
      firstId,
      paymentObligationId,
      'NUN-TX-' + firstId.replaceAll('-', ''),
      transactionReference,
    );
    await expect(
      db.$executeRawUnsafe(
        "INSERT INTO payment_attempts (id, payment_obligation_id, payment_stage, attempt_number, provider, provider_order_reference, provider_transaction_reference, amount, currency, status) VALUES ($1::uuid, $2::uuid, 'BALANCE', 41, 'MIDTRANS', $3, $4, 500000.00, 'IDR', 'PENDING')",
        secondId,
        paymentObligationId,
        'NUN-TX-' + secondId.replaceAll('-', ''),
        transactionReference,
      ),
    ).rejects.toBeTruthy();
  });

  it('serializes concurrent duplicate Midtrans event keys and rejects payload conflicts', async () => {
    const scope = 'midtrans.notification';
    const eventKey = createHash('sha256')
      .update('midtrans-event-' + randomUUID())
      .digest('hex');
    const requestHash = createHash('sha256')
      .update('same-normalized-provider-payload')
      .digest('hex');
    const conflictHash = createHash('sha256')
      .update('different-normalized-provider-payload')
      .digest('hex');

    async function processEvent(
      payloadHash: string,
    ): Promise<'CREATED' | 'DUPLICATE' | 'CONFLICT'> {
      return db.$transaction(async (tx) => {
        await tx.$queryRawUnsafe<Array<{ locked: number }>>(
          'SELECT 1::integer AS locked FROM (SELECT pg_advisory_xact_lock(hashtextextended($1, 0))) AS advisory_lock',
          scope + ':' + eventKey,
        );
        const existing = await tx.$queryRawUnsafe<Array<{ request_hash: string }>>(
          'SELECT request_hash FROM idempotency_records WHERE scope = $1 AND idempotency_key = $2 FOR UPDATE',
          scope,
          eventKey,
        );
        if (existing[0]) return existing[0].request_hash === payloadHash ? 'DUPLICATE' : 'CONFLICT';
        await tx.$executeRawUnsafe(
          'INSERT INTO idempotency_records (scope, idempotency_key, request_hash, response_reference, response_snapshot, expires_at) ' +
            'VALUES ($1, $2, $3, $4::uuid, NULL, NULL)',
          scope,
          eventKey,
          payloadHash,
          bookingId,
        );
        await new Promise((resolve) => setTimeout(resolve, 75));
        return 'CREATED';
      });
    }

    try {
      const results = await Promise.all([processEvent(requestHash), processEvent(requestHash)]);
      expect(results.sort()).toEqual(['CREATED', 'DUPLICATE']);
      await expect(processEvent(conflictHash)).resolves.toBe('CONFLICT');
      const rows = await db.$queryRawUnsafe<Array<{ count: number }>>(
        'SELECT count(*)::integer AS count FROM idempotency_records WHERE scope = $1 AND idempotency_key = $2',
        scope,
        eventKey,
      );
      expect(rows[0]?.count).toBe(1);
    } finally {
      await db.$executeRawUnsafe(
        'DELETE FROM idempotency_records WHERE scope = $1 AND idempotency_key = $2',
        scope,
        eventKey,
      );
    }
  });

  it('rejects unknown attempt lifecycle statuses and non-allowlisted provider display data', async () => {
    await expect(
      db.$executeRawUnsafe(
        "INSERT INTO payment_attempts (payment_obligation_id, payment_stage, attempt_number, provider, provider_order_reference, amount, currency, status) VALUES ($1::uuid, 'FULL', 50, 'MIDTRANS', $2, 1000000.00, 'IDR', 'CREATED')",
        paymentObligationId,
        'NUN-STATUS-' + randomUUID().replaceAll('-', ''),
      ),
    ).rejects.toBeTruthy();
    await expect(
      db.$executeRawUnsafe(
        "INSERT INTO payment_attempts (payment_obligation_id, payment_stage, attempt_number, provider, provider_order_reference, amount, currency, status, provider_display_data) VALUES ($1::uuid, 'FULL', 51, 'MIDTRANS', $2, 1000000.00, 'IDR', 'PENDING', '{\"rawPayload\":true}'::jsonb)",
        paymentObligationId,
        'NUN-DISPLAY-' + randomUUID().replaceAll('-', ''),
      ),
    ).rejects.toBeTruthy();
  });

  it('rejects provider identities other than the V1 Midtrans provider', async () => {
    await expect(
      db.$executeRawUnsafe(
        "INSERT INTO payment_attempts (payment_obligation_id, payment_stage, attempt_number, provider, provider_order_reference, amount, currency, status) VALUES ($1::uuid, 'FULL', 30, 'OTHER', $2, 1000000.00, 'IDR', 'PENDING')",
        paymentObligationId,
        'NUN-OTHER-' + randomUUID().replaceAll('-', ''),
      ),
    ).rejects.toBeTruthy();
  });
});
