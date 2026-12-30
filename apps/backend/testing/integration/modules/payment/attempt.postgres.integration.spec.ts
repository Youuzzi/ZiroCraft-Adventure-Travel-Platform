import { createHash, randomUUID } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { PrismaService } from '@zirocraft/database';
import { PaymentObligationService } from '../../../../src/modules/payment/obligation.service.js';
import { PaymentAllocationService } from '../../../../src/modules/payment/allocation.service.js';
import { PaymentReadService } from '../../../../src/modules/payment/payment-read.service.js';
import { AuditService } from '../../../../src/modules/identity-access/audit/audit.service.js';

const enabled = Boolean(process.env.DATABASE_URL);
const productId = randomUUID();
const departureId = randomUUID();
const bookingId = randomUUID();
const bookerId = randomUUID();
const participantId = randomUUID();
const secondParticipantId = randomUUID();

describe.skipIf(!enabled)('PaymentAttempt persistence PostgreSQL integration', () => {
  const db = enabled ? new PrismaService() : (undefined as unknown as PrismaService);
  const obligations = new PaymentObligationService();
  const allocations = new PaymentAllocationService();
  const paymentRead = enabled
    ? new PaymentReadService(db, allocations, {
        record: async () => undefined,
      } as unknown as AuditService)
    : (undefined as unknown as PaymentReadService);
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
      await tx.$executeRawUnsafe(
        "INSERT INTO booking_participants (id, participant_reference, booking_id, full_name, status) VALUES ($1::uuid, $2, $3::uuid, 'Synthetic Integration Participant One', 'ACTIVE'), ($4::uuid, $5, $3::uuid, 'Synthetic Integration Participant Two', 'ACTIVE')",
        participantId,
        'NUN-P-PAY-' + participantId.slice(0, 8),
        bookingId,
        secondParticipantId,
        'NUN-P-PAY-' + secondParticipantId.slice(0, 8),
      );
      const snapshotId = randomUUID();
      await tx.$executeRawUnsafe(
        "INSERT INTO booking_price_snapshots (id, booking_id, currency, subtotal, grand_total, snapshot_data) VALUES ($1::uuid, $2::uuid, 'IDR', 1000000, 1000000, '{\"schemaVersion\":1,\"sourceSnapshot\":{\"travelProduct\":{\"content\":{\"title\":\"Immutable Snapshot Trip\"}},\"package\":{\"name\":\"Immutable Snapshot Package\"},\"departure\":{\"startsAt\":\"2027-01-01T00:00:00.000Z\"}}}'::jsonb)",
        snapshotId,
        bookingId,
      );
      await tx.$executeRawUnsafe(
        "INSERT INTO booking_price_snapshot_lines (id, price_snapshot_id, booking_id, participant_id, allocation_scope, line_type, description, quantity, unit_amount, line_total) VALUES ($1::uuid, $2::uuid, $3::uuid, $4::uuid, 'PARTICIPANT', 'PACKAGE', 'Synthetic participant one line', 1, 1, 1), ($5::uuid, $2::uuid, $3::uuid, $6::uuid, 'PARTICIPANT', 'PACKAGE', 'Synthetic participant two line', 1, 2, 2), ($7::uuid, $2::uuid, $3::uuid, NULL, 'BOOKING_SHARED', 'FEE', 'Synthetic shared line', 1, 999997, 999997)",
        randomUUID(),
        snapshotId,
        bookingId,
        participantId,
        randomUUID(),
        secondParticipantId,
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
        'DELETE FROM payment_transaction_participant_allocations WHERE booking_id = $1::uuid',
        bookingId,
      );
      await tx.$executeRawUnsafe(
        'DELETE FROM payment_transactions WHERE booking_id = $1::uuid',
        bookingId,
      );
      await tx.$executeRawUnsafe(
        'DELETE FROM payment_attempts WHERE payment_obligation_id = $1::uuid',
        paymentObligationId,
      );
      await tx.$executeRawUnsafe(
        'DELETE FROM payment_obligations WHERE booking_id = $1::uuid',
        bookingId,
      );
      await tx.$executeRawUnsafe(
        'DELETE FROM booking_price_snapshot_lines WHERE booking_id = $1::uuid',
        bookingId,
      );
      await tx.$executeRawUnsafe(
        'DELETE FROM booking_price_snapshots WHERE booking_id = $1::uuid',
        bookingId,
      );
      await tx.$executeRawUnsafe(
        'DELETE FROM booking_participants WHERE booking_id = $1::uuid',
        bookingId,
      );
      await tx.$executeRawUnsafe('DELETE FROM bookings WHERE id = $1::uuid', bookingId);
      await tx.$executeRawUnsafe('DELETE FROM departures WHERE id = $1::uuid', departureId);
      await tx.$executeRawUnsafe('DELETE FROM travel_products WHERE id = $1::uuid', productId);
    });
    await db.$disconnect();
  });

  it(
    'persists a Midtrans attempt bound to the obligation, stage, amount and currency',
    async () => {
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
    },
  );

  it(
    'reads obligation and multi-participant allocation without writing payment records',
    async () => {
      const before = await db.$queryRawUnsafe<Array<{ total: bigint }>>(
        'SELECT COUNT(*)::bigint AS total FROM payment_transactions WHERE booking_id = $1::uuid',
        bookingId,
      );
      const obligation = await paymentRead.obligationDetail(paymentObligationId, bookerId, {
        requestId: 'payment-read-pg-test',
      });
      const allocation = await paymentRead.bookingAllocations(bookingId, bookerId, {
        requestId: 'payment-read-pg-test',
      });
      const after = await db.$queryRawUnsafe<Array<{ total: bigint }>>(
        'SELECT COUNT(*)::bigint AS total FROM payment_transactions WHERE booking_id = $1::uuid',
        bookingId,
      );
      expect(obligation.data).toMatchObject({
        amountDue: '1000000.00',
        recognizedPaid: '0.00',
        collectibleOutstanding: '1000000',
      });
      expect(allocation.meta).toMatchObject({
        bookingReference: 'BKG-PAY-' + productId.slice(0, 8),
        tripTitle: 'Immutable Snapshot Trip',
        packageName: 'Immutable Snapshot Package',
        bookingTotal: '1000000.00',
      });
      expect(allocation.meta.departureStartsAt).toEqual(new Date('2027-01-01T00:00:00.000Z'));
      expect(allocation.data).toHaveLength(2);
      expect(allocation.data).toEqual(
        expect.arrayContaining([
          expect.objectContaining({
            participantReference: 'NUN-P-PAY-' + participantId.slice(0, 8),
            amountDue: '333333',
            paidAmount: '0',
            remainingAmount: '333333',
          }),
          expect.objectContaining({
            participantReference: 'NUN-P-PAY-' + secondParticipantId.slice(0, 8),
            amountDue: '666667',
            paidAmount: '0',
            remainingAmount: '666667',
          }),
        ]),
      );
      expect(after[0]?.total).toBe(before[0]?.total);
    },
  );

  it(
    'reads a recognized transaction and its participant ledger without exposing PII or writing',
    async () => {
      const transactionId = randomUUID();
      const reference = 'PAY-READ-' + transactionId.slice(0, 8);
      await db.$transaction(async (tx) => {
        await tx.$executeRawUnsafe(
          "INSERT INTO payment_transactions (id, transaction_reference, payment_obligation_id, booking_id, payment_stage, amount, currency, provider_reference, received_at) VALUES ($1::uuid, $2, $3::uuid, $4::uuid, 'FULL', 1000000, 'IDR', $5, clock_timestamp())",
          transactionId,
          reference,
          paymentObligationId,
          bookingId,
          'MIDTRANS-READ-' + transactionId.slice(0, 8),
        );
        await tx.$executeRawUnsafe(
          "INSERT INTO payment_transaction_participant_allocations (payment_transaction_id, booking_id, booking_participant_id, payment_stage, allocated_amount, currency, allocation_algorithm, allocation_version) VALUES ($1::uuid, $2::uuid, $3::uuid, 'FULL', 333333, 'IDR', 'LARGEST_REMAINDER', 1), ($1::uuid, $2::uuid, $4::uuid, 'FULL', 666667, 'IDR', 'LARGEST_REMAINDER', 1)",
          transactionId,
          bookingId,
          participantId,
          secondParticipantId,
        );
      });
      const list = await paymentRead.listTransactions(
        { bookingId, page: '1', pageSize: '20' },
        bookerId,
        { requestId: 'payment-read-pg-test' },
      );
      const detail = await paymentRead.transactionDetail(transactionId, bookerId, {
        requestId: 'payment-read-pg-test',
      });
      expect(list.data).toEqual(
        expect.arrayContaining([
          expect.objectContaining({
            transactionReference: reference,
            recognitionStatus: 'RECOGNIZED',
          }),
        ]),
      );
      expect(detail.data).toMatchObject({
        transactionReference: reference,
        recognitionStatus: 'RECOGNIZED',
        allocations: expect.arrayContaining([
          expect.objectContaining({
            participantReference: 'NUN-P-PAY-' + participantId.slice(0, 8),
            allocatedAmount: '333333.00',
            netAllocated: '333333.00',
          }),
          expect.objectContaining({
            participantReference: 'NUN-P-PAY-' + secondParticipantId.slice(0, 8),
            allocatedAmount: '666667.00',
            netAllocated: '666667.00',
          }),
        ]),
      });
      expect(JSON.stringify(detail.data)).not.toContain('Synthetic Integration Participant One');
      expect(JSON.stringify(detail.data)).not.toContain('Synthetic Integration Participant Two');
    },
  );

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

  it(
    'serializes concurrent duplicate Midtrans event keys and rejects payload conflicts',
    async () => {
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
          if (existing[0]) {
            return existing[0].request_hash === payloadHash ? 'DUPLICATE' : 'CONFLICT';
          }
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
    },
  );

  it(
    'rejects unknown attempt lifecycle statuses and non-allowlisted provider display data',
    async () => {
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
    },
  );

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
