import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { PrismaService } from '@zirocraft/database';
import { AuditService } from '../../../../src/modules/identity-access/audit/audit.service.js';
import { OutboxService } from '../../../../src/modules/outbox/outbox.service.js';
import { PublicAccessGrantService } from '../../../../src/modules/public-access/public-access-grant.service.js';
import { CapacityAllocationService } from '../../../../src/modules/scheduling/capacity-allocation.service.js';
import { MidtransService } from '../../../../src/modules/payment/midtrans.service.js';
import { PaymentAllocationService } from '../../../../src/modules/payment/payment-allocation.service.js';
import { PaymentAttemptService } from '../../../../src/modules/payment/payment-attempt.service.js';

describe('PaymentAttemptService Midtrans notification boundary', () => {
  let midtrans: {
    verifyNotificationSignature: ReturnType<typeof vi.fn>;
    getTransactionStatus: ReturnType<typeof vi.fn>;
  };
  let service: PaymentAttemptService;

  beforeEach(() => {
    midtrans = {
      verifyNotificationSignature: vi.fn(),
      getTransactionStatus: vi.fn(),
    };
    const audit = { record: vi.fn().mockResolvedValue(undefined) };
    const prisma = {
      $transaction: vi.fn(async (callback: (tx: object) => Promise<unknown>) => callback({})),
    };
    service = new PaymentAttemptService(
      prisma as unknown as PrismaService,
      midtrans as unknown as MidtransService,
      {} as PaymentAllocationService,
      {} as PublicAccessGrantService,
      audit as unknown as AuditService,
      {} as OutboxService,
      {} as CapacityAllocationService,
    );
  });

  it('rejects invalid signatures before querying provider status', async () => {
    midtrans.verifyNotificationSignature.mockReturnValue(false);
    await expect(
      service.handleNotification({ order_id: 'NUN-ORDER' } as never, 'request-1'),
    ).rejects.toMatchObject({
      response: { code: 'MIDTRANS_NOTIFICATION_SIGNATURE_INVALID' },
    });
    expect(midtrans.getTransactionStatus).not.toHaveBeenCalled();
  });

  it('takes a transaction-scoped event lock before reading the webhook idempotency row', async () => {
    const queries: Array<{ sql: string; args: unknown[] }> = [];
    const tx = {
      $queryRawUnsafe: vi.fn(async (sql: string, ...args: unknown[]) => {
        queries.push({ sql, args });
        if (sql.includes('pg_advisory_xact_lock')) return [{ locked: 1 }];
        return [];
      }),
    };
    const prisma = {
      $transaction: vi.fn(async (callback: (transaction: typeof tx) => Promise<unknown>) =>
        callback(tx),
      ),
    };
    const provider = {
      verifyNotificationSignature: vi.fn().mockReturnValue(true),
      getTransactionStatus: vi.fn().mockResolvedValue({
        order_id: 'NUN-CONCURRENT-EVENT',
        transaction_id: 'MIDTRANS-CONCURRENT-EVENT',
        transaction_status: 'settlement',
        status_code: '200',
        gross_amount: '500000.00',
        currency: 'IDR',
        transaction_time: '2026-12-25 10:00:00',
        settlement_time: '2026-12-25 10:01:00',
      }),
    };
    const paymentService = new PaymentAttemptService(
      prisma as unknown as PrismaService,
      provider as unknown as MidtransService,
      {} as PaymentAllocationService,
      {} as PublicAccessGrantService,
      { record: vi.fn() } as unknown as AuditService,
      {} as OutboxService,
      {} as CapacityAllocationService,
    );

    await expect(
      paymentService.handleNotification(
        { order_id: 'NUN-CONCURRENT-EVENT' } as never,
        'request-concurrent-event',
      ),
    ).rejects.toMatchObject({ response: { code: 'PAYMENT_ATTEMPT_NOT_FOUND' } });
    expect(queries[0]?.sql).toContain('pg_advisory_xact_lock');
    expect(queries[0]?.args[0]).toMatch(/^midtrans\.notification:/);
    expect(queries[1]?.sql).toContain('WHERE attempt.provider_order_reference = $1 LIMIT 1');
  });

  it('acknowledges a signed notification when Midtrans has no transaction status yet', async () => {
    midtrans.verifyNotificationSignature.mockReturnValue(true);
    midtrans.getTransactionStatus.mockResolvedValue(null);
    await expect(
      service.handleNotification({ order_id: 'NUN-ORDER' } as never, 'request-2'),
    ).resolves.toEqual({
      accepted: true,
      outcome: 'STATUS_NOT_AVAILABLE',
    });
  });

  it.each([
    {
      stage: 'DEPOSIT',
      paymentPlan: 'DEPOSIT_AND_BALANCE',
      amount: '500000.00',
      paidAmount: '500000.00',
    },
    {
      stage: 'FULL',
      paymentPlan: 'FULL',
      amount: '1000000.00',
      paidAmount: '1000000.00',
    },
  ])(
    'confirms a Booking after a verified Midtrans $stage settlement',
    async ({ stage, paymentPlan, amount, paidAmount }) => {
      const bookingId = '00000000-0000-4000-8000-000000000021';
      const obligationId = '00000000-0000-4000-8000-000000000022';
      const attemptId = '00000000-0000-4000-8000-000000000023';
      const paymentTransactionId = '00000000-0000-4000-8000-000000000024';
      const queries: Array<{ sql: string; args: unknown[] }> = [];
      const tx = {
        $queryRawUnsafe: vi.fn(async (sql: string, ...args: unknown[]) => {
          queries.push({ sql, args });
          if (sql.includes('pg_advisory_xact_lock')) return [{ locked: 1 }];
          if (sql.includes('FROM payment_attempts attempt JOIN payment_obligations obligation')) {
            return [
              {
                id: attemptId,
                payment_obligation_id: obligationId,
                booking_id: bookingId,
                booking_participant_id: null,
                departure_id: '00000000-0000-4000-8000-000000000025',
                balance_due_at: null,
              },
            ];
          }
          if (sql.includes('FROM bookings WHERE id = $1::uuid FOR UPDATE')) {
            return [
              {
                id: bookingId,
                status: 'PENDING_PAYMENT',
                departure_id: '00000000-0000-4000-8000-000000000025',
              },
            ];
          }
          if (sql.includes('FROM payment_obligations WHERE id = $1::uuid FOR UPDATE')) {
            return [
              {
                id: obligationId,
                booking_id: bookingId,
                currency: 'IDR',
                amount_due: '1000000.00',
                payment_plan: paymentPlan,
                deposit_amount: stage === 'DEPOSIT' ? '500000.00' : null,
                balance_due_at: null,
                status: 'UNPAID',
              },
            ];
          }
          if (sql.includes('FROM payment_attempts WHERE id = $1::uuid FOR UPDATE')) {
            return [
              {
                id: attemptId,
                booking_id: bookingId,
                booking_participant_id: null,
                payment_stage: stage,
                amount,
                currency: 'IDR',
                status: 'PENDING',
                provider_transaction_reference: null,
                provider_display_data: null,
                provider_expires_at: null,
                attempt_number: 1,
              },
            ];
          }
          if (sql.includes('provider_transaction_reference = $1 AND id <>')) return [];
          if (
            sql.includes(
              'FROM payment_transactions WHERE payment_obligation_id = $1::uuid AND payment_stage = $2',
            )
          )
            return [];
          if (sql.includes('INSERT INTO payment_transactions'))
            return [{ id: paymentTransactionId }];
          if (sql.includes('COALESCE(SUM(amount), 0)::numeric(14,2)::text AS paid_amount')) {
            return [{ paid_amount: paidAmount }];
          }
          return [];
        }),
      };
      const prisma = {
        $transaction: vi.fn(async (callback: (transaction: typeof tx) => Promise<unknown>) =>
          callback(tx),
        ),
      };
      const audit = { record: vi.fn().mockResolvedValue(undefined) };
      const outbox = {
        enqueue: vi.fn().mockResolvedValue({ outboxMessageId: 'outbox-1' }),
      };
      const allocation = { allocate: vi.fn().mockResolvedValue(undefined) };
      const provider = {
        verifyNotificationSignature: vi.fn().mockReturnValue(true),
        getTransactionStatus: vi.fn().mockResolvedValue({
          order_id: 'NUN-INITIAL-' + stage,
          transaction_id: 'MIDTRANS-TX-' + stage,
          transaction_status: 'settlement',
          status_code: '200',
          gross_amount: amount,
          currency: 'IDR',
          transaction_time: '2026-12-26 10:00:00',
          settlement_time: '2026-12-26 10:01:00',
        }),
      };
      const paymentService = new PaymentAttemptService(
        prisma as unknown as PrismaService,
        provider as unknown as MidtransService,
        allocation as unknown as PaymentAllocationService,
        {} as PublicAccessGrantService,
        audit as unknown as AuditService,
        outbox as unknown as OutboxService,
        {} as CapacityAllocationService,
      );

      await expect(
        paymentService.handleNotification(
          { order_id: 'NUN-INITIAL-' + stage } as never,
          'request-' + stage,
        ),
      ).resolves.toMatchObject({
        outcome: 'PAYMENT_TRANSACTION_RECOGNIZED',
        status: 'SETTLED',
      });

      const confirmation = queries.find((query) =>
        query.sql.includes("UPDATE bookings SET status = 'CONFIRMED'"),
      );
      expect(confirmation?.args[0]).toBe(bookingId);
      expect(confirmation?.args[1]).toBeInstanceOf(Date);
      expect(queries.some((query) => query.sql.includes("'MIDTRANS_PAYMENT_VERIFIED'"))).toBe(true);
      expect(allocation.allocate).toHaveBeenCalledWith(
        tx,
        expect.objectContaining({
          bookingId,
          paymentStage: stage,
          amount,
          currency: 'IDR',
        }),
      );
      expect(outbox.enqueue).toHaveBeenCalledWith(
        tx,
        expect.objectContaining({
          eventType: 'BOOKING_CONFIRMED',
          payload: expect.objectContaining({ paymentStage: stage }),
        }),
      );
    },
  );

  it('recognizes a BALANCE settlement by provider timestamp when the webhook arrives after H-3', async () => {
    const deadline = new Date('2026-12-24T12:00:00+07:00');
    const queries: Array<{ sql: string; args: unknown[] }> = [];
    const attemptId = '00000000-0000-4000-8000-000000000011';
    const bookingId = '00000000-0000-4000-8000-000000000012';
    const obligationId = '00000000-0000-4000-8000-000000000013';
    const paymentTransactionId = '00000000-0000-4000-8000-000000000014';
    const tx = {
      $queryRawUnsafe: vi.fn(async (sql: string, ...args: unknown[]) => {
        queries.push({ sql, args });
        if (sql.includes('pg_advisory_xact_lock')) return [{ locked: 1 }];
        if (sql.includes('WHERE attempt.provider_order_reference = $1 LIMIT 1')) {
          return [
            {
              id: attemptId,
              payment_obligation_id: obligationId,
              booking_id: bookingId,
              booking_participant_id: null,
              departure_id: '00000000-0000-4000-8000-000000000015',
              balance_due_at: deadline,
            },
          ];
        }
        if (sql.includes('FROM bookings WHERE id = $1::uuid FOR UPDATE')) {
          return [
            {
              id: bookingId,
              status: 'CONFIRMED',
              departure_id: '00000000-0000-4000-8000-000000000015',
            },
          ];
        }
        if (sql.includes('FROM payment_obligations WHERE id = $1::uuid FOR UPDATE')) {
          return [
            {
              id: obligationId,
              amount_due: '1000000.00',
              status: 'PARTIALLY_PAID',
              balance_due_at: deadline,
            },
          ];
        }
        if (sql.includes('FROM payment_attempts WHERE id = $1::uuid FOR UPDATE')) {
          return [
            {
              id: attemptId,
              booking_id: bookingId,
              booking_participant_id: null,
              payment_stage: 'BALANCE',
              amount: '500000.00',
              currency: 'IDR',
              status: 'PENDING',
              provider_transaction_reference: null,
              provider_display_data: null,
              provider_expires_at: null,
            },
          ];
        }
        if (sql.includes('provider_transaction_reference = $1 AND id <>')) return [];
        if (
          sql.includes(
            'FROM payment_transactions WHERE payment_obligation_id = $1::uuid AND payment_stage = $2',
          )
        )
          return [];
        if (sql.includes('INSERT INTO payment_transactions')) return [{ id: paymentTransactionId }];
        if (sql.includes('COALESCE(SUM(amount), 0)::numeric(14,2)::text AS paid_amount')) {
          return [{ paid_amount: '1000000.00' }];
        }
        return [];
      }),
    };
    const prisma = {
      $transaction: vi.fn(async (callback: (transaction: typeof tx) => Promise<unknown>) =>
        callback(tx),
      ),
    };
    const allocation = { allocate: vi.fn().mockResolvedValue(undefined) };
    const outbox = { enqueue: vi.fn().mockResolvedValue({ outboxMessageId: 'outbox-1' }) };
    const audit = { record: vi.fn().mockResolvedValue(undefined) };
    const provider = {
      verifyNotificationSignature: vi.fn().mockReturnValue(true),
      getTransactionStatus: vi.fn().mockResolvedValue({
        order_id: 'NUN-BALANCE-BEFORE-CUTOFF',
        transaction_id: 'MIDTRANS-BALANCE-BEFORE-CUTOFF',
        transaction_status: 'settlement',
        status_code: '200',
        gross_amount: '500000.00',
        currency: 'IDR',
        transaction_time: '2026-12-24 11:58:00',
        settlement_time: '2026-12-24 11:59:00',
      }),
    };
    const paymentService = new PaymentAttemptService(
      prisma as unknown as PrismaService,
      provider as unknown as MidtransService,
      allocation as unknown as PaymentAllocationService,
      {} as PublicAccessGrantService,
      audit as unknown as AuditService,
      outbox as unknown as OutboxService,
      {} as CapacityAllocationService,
    );

    const result = await paymentService.handleNotification(
      { order_id: 'NUN-BALANCE-BEFORE-CUTOFF' } as never,
      'request-delayed-webhook-before-cutoff',
    );

    expect(result).toMatchObject({ outcome: 'PAYMENT_TRANSACTION_RECOGNIZED', status: 'SETTLED' });
    expect(queries.some((query) => query.sql.includes('INSERT INTO payment_transactions'))).toBe(
      true,
    );
    expect(queries.some((query) => query.sql.includes('INSERT INTO payment_exceptions'))).toBe(
      false,
    );
    expect(allocation.allocate).toHaveBeenCalledWith(
      tx,
      expect.objectContaining({
        paymentTransactionId,
        bookingId,
        paymentStage: 'BALANCE',
        amount: '500000.00',
        currency: 'IDR',
      }),
    );
    expect(
      queries.some((query) => query.sql.includes("UPDATE payment_attempts SET status = 'SETTLED'")),
    ).toBe(true);
  });

  it('routes a BALANCE settlement received after the H-3 deadline to PaymentException', async () => {
    const deadline = new Date('2026-12-24T12:00:00+07:00');
    const queries: Array<{ sql: string; args: unknown[] }> = [];
    const tx = {
      $queryRawUnsafe: vi.fn(async (sql: string, ...args: unknown[]) => {
        queries.push({ sql, args });
        if (sql.includes('WHERE attempt.provider_order_reference = $1 LIMIT 1')) {
          return [
            {
              id: '00000000-0000-4000-8000-000000000001',
              payment_obligation_id: '00000000-0000-4000-8000-000000000002',
              booking_id: '00000000-0000-4000-8000-000000000003',
              departure_id: '00000000-0000-4000-8000-000000000004',
              balance_due_at: deadline,
            },
          ];
        }
        if (sql.includes('FROM bookings WHERE id = $1::uuid FOR UPDATE')) {
          return [
            {
              id: '00000000-0000-4000-8000-000000000003',
              status: 'CONFIRMED',
              departure_id: '00000000-0000-4000-8000-000000000004',
            },
          ];
        }
        if (sql.includes('FROM payment_obligations WHERE id = $1::uuid FOR UPDATE')) {
          return [
            {
              id: '00000000-0000-4000-8000-000000000002',
              amount_due: '1000000.00',
              status: 'PARTIALLY_PAID',
              balance_due_at: deadline,
            },
          ];
        }
        if (sql.includes('FROM payment_attempts WHERE id = $1::uuid FOR UPDATE')) {
          return [
            {
              id: '00000000-0000-4000-8000-000000000001',
              booking_id: '00000000-0000-4000-8000-000000000003',
              booking_participant_id: null,
              payment_stage: 'BALANCE',
              amount: '500000.00',
              currency: 'IDR',
              status: 'PENDING',
              provider_transaction_reference: null,
              provider_display_data: null,
              provider_expires_at: null,
            },
          ];
        }
        return [];
      }),
    };
    const prisma = {
      $transaction: vi.fn(async (callback: (transaction: typeof tx) => Promise<unknown>) =>
        callback(tx),
      ),
    };
    const audit = { record: vi.fn().mockResolvedValue(undefined) };
    const provider = {
      verifyNotificationSignature: vi.fn().mockReturnValue(true),
      getTransactionStatus: vi.fn().mockResolvedValue({
        order_id: 'NUN-BALANCE-1',
        transaction_id: 'MIDTRANS-TX-1',
        transaction_status: 'settlement',
        status_code: '200',
        gross_amount: '500000.00',
        currency: 'IDR',
        transaction_time: '2026-12-24 11:59:00',
        settlement_time: '2026-12-24 12:01:00',
      }),
    };
    const paymentService = new PaymentAttemptService(
      prisma as unknown as PrismaService,
      provider as unknown as MidtransService,
      {} as PaymentAllocationService,
      {} as PublicAccessGrantService,
      audit as unknown as AuditService,
      {} as OutboxService,
      {} as CapacityAllocationService,
    );

    const result = await paymentService.handleNotification(
      { order_id: 'NUN-BALANCE-1' } as never,
      'request-late-balance',
    );

    expect(result).toMatchObject({ outcome: 'PAYMENT_EXCEPTION_OPENED', status: 'LATE_SUCCESS' });
    const exceptionInsert = queries.find((query) =>
      query.sql.includes('INSERT INTO payment_exceptions'),
    );
    expect(exceptionInsert?.args[10]).toBe('BALANCE_PAYMENT_AFTER_BUSINESS_DEADLINE');
    expect(queries.some((query) => query.sql.includes('INSERT INTO payment_transactions'))).toBe(
      false,
    );
  });

  it('routes a participant-scoped BALANCE settlement to PaymentException after that participant is cancelled', async () => {
    const attemptId = '00000000-0000-4000-8000-000000000021';
    const obligationId = '00000000-0000-4000-8000-000000000022';
    const bookingId = '00000000-0000-4000-8000-000000000023';
    const departureId = '00000000-0000-4000-8000-000000000024';
    const participantId = '00000000-0000-4000-8000-000000000025';
    const queries: Array<{ sql: string; args: unknown[] }> = [];
    const tx = {
      $queryRawUnsafe: vi.fn(async (sql: string, ...args: unknown[]) => {
        queries.push({ sql, args });
        if (sql.includes('WHERE attempt.provider_order_reference = $1 LIMIT 1')) {
          return [
            {
              id: attemptId,
              payment_obligation_id: obligationId,
              booking_id: bookingId,
              booking_participant_id: participantId,
              departure_id: departureId,
              balance_due_at: new Date('2026-12-24T12:00:00+07:00'),
            },
          ];
        }
        if (
          sql.includes(
            'FROM idempotency_records WHERE scope = $1 AND idempotency_key = $2 FOR UPDATE',
          )
        )
          return [];
        if (sql.includes('FROM bookings WHERE id = $1::uuid FOR UPDATE')) {
          return [{ id: bookingId, status: 'CONFIRMED', departure_id: departureId }];
        }
        if (
          sql.includes(
            'FROM booking_participants WHERE id = $1::uuid AND booking_id = $2::uuid FOR UPDATE',
          )
        ) {
          return [{ status: 'CANCELLED' }];
        }
        if (sql.includes('FROM payment_obligations WHERE id = $1::uuid FOR UPDATE')) {
          return [
            {
              id: obligationId,
              amount_due: '1000000.00',
              status: 'PARTIALLY_PAID',
              balance_due_at: new Date('2026-12-24T12:00:00+07:00'),
            },
          ];
        }
        if (sql.includes('FROM payment_attempts WHERE id = $1::uuid FOR UPDATE')) {
          return [
            {
              id: attemptId,
              booking_id: bookingId,
              booking_participant_id: participantId,
              payment_stage: 'BALANCE',
              amount: '500000.00',
              currency: 'IDR',
              status: 'PENDING',
              provider_transaction_reference: null,
              provider_display_data: null,
              provider_expires_at: null,
            },
          ];
        }
        return [];
      }),
    };
    const prisma = {
      $transaction: vi.fn(async (callback: (transaction: typeof tx) => Promise<unknown>) =>
        callback(tx),
      ),
    };
    const audit = { record: vi.fn().mockResolvedValue(undefined) };
    const provider = {
      verifyNotificationSignature: vi.fn().mockReturnValue(true),
      getTransactionStatus: vi.fn().mockResolvedValue({
        order_id: 'NUN-BALANCE-CANCELLED-1',
        transaction_id: 'MIDTRANS-TX-CANCELLED-1',
        transaction_status: 'settlement',
        status_code: '200',
        gross_amount: '500000.00',
        currency: 'IDR',
        transaction_time: '2026-12-24 11:58:00',
        settlement_time: '2026-12-24 11:59:00',
      }),
    };
    const paymentService = new PaymentAttemptService(
      prisma as unknown as PrismaService,
      provider as unknown as MidtransService,
      {} as PaymentAllocationService,
      {} as PublicAccessGrantService,
      audit as unknown as AuditService,
      {} as OutboxService,
      {} as CapacityAllocationService,
    );

    const result = await paymentService.handleNotification(
      { order_id: 'NUN-BALANCE-CANCELLED-1' } as never,
      'request-cancelled-balance',
    );

    expect(result).toMatchObject({ outcome: 'PAYMENT_EXCEPTION_OPENED', status: 'EXCEPTION' });
    const exceptionInsert = queries.find((query) =>
      query.sql.includes('INSERT INTO payment_exceptions'),
    );
    expect(exceptionInsert?.args[10]).toBe('PAYMENT_FOR_NON_ACTIVE_PARTICIPANT');
    expect(queries.some((query) => query.sql.includes('INSERT INTO payment_transactions'))).toBe(
      false,
    );
    expect(
      queries.some((query) => query.sql.includes("UPDATE bookings SET status = 'CONFIRMED'")),
    ).toBe(false);
    const participantLockIndex = queries.findIndex((query) =>
      query.sql.includes(
        'FROM booking_participants WHERE id = $1::uuid AND booking_id = $2::uuid FOR UPDATE',
      ),
    );
    const obligationLockIndex = queries.findIndex((query) =>
      query.sql.includes('FROM payment_obligations WHERE id = $1::uuid FOR UPDATE'),
    );
    expect(participantLockIndex).toBeGreaterThan(-1);
    expect(obligationLockIndex).toBeGreaterThan(participantLockIndex);
  });

  it('keeps an already-recognized participant settlement idempotent after later cancellation', async () => {
    const attemptId = '00000000-0000-4000-8000-000000000031';
    const obligationId = '00000000-0000-4000-8000-000000000032';
    const bookingId = '00000000-0000-4000-8000-000000000033';
    const departureId = '00000000-0000-4000-8000-000000000034';
    const participantId = '00000000-0000-4000-8000-000000000035';
    const queries: string[] = [];
    const tx = {
      $queryRawUnsafe: vi.fn(async (sql: string) => {
        queries.push(sql);
        if (sql.includes('WHERE attempt.provider_order_reference = $1 LIMIT 1')) {
          return [
            {
              id: attemptId,
              payment_obligation_id: obligationId,
              booking_id: bookingId,
              booking_participant_id: participantId,
              departure_id: departureId,
              balance_due_at: new Date('2026-12-24T12:00:00+07:00'),
            },
          ];
        }
        if (
          sql.includes(
            'FROM idempotency_records WHERE scope = $1 AND idempotency_key = $2 FOR UPDATE',
          )
        )
          return [];
        if (sql.includes('FROM bookings WHERE id = $1::uuid FOR UPDATE')) {
          return [{ id: bookingId, status: 'CONFIRMED', departure_id: departureId }];
        }
        if (
          sql.includes(
            'FROM booking_participants WHERE id = $1::uuid AND booking_id = $2::uuid FOR UPDATE',
          )
        ) {
          return [{ status: 'CANCELLED' }];
        }
        if (sql.includes('FROM payment_obligations WHERE id = $1::uuid FOR UPDATE')) {
          return [
            {
              id: obligationId,
              amount_due: '1000000.00',
              status: 'PARTIALLY_PAID',
              balance_due_at: new Date('2026-12-24T12:00:00+07:00'),
            },
          ];
        }
        if (sql.includes('FROM payment_attempts WHERE id = $1::uuid FOR UPDATE')) {
          return [
            {
              id: attemptId,
              booking_id: bookingId,
              booking_participant_id: participantId,
              payment_stage: 'BALANCE',
              amount: '500000.00',
              currency: 'IDR',
              status: 'SETTLED',
              provider_transaction_reference: 'MIDTRANS-TX-ALREADY-SETTLED',
              provider_display_data: null,
              provider_expires_at: null,
            },
          ];
        }
        if (
          sql.includes(
            'FROM payment_transactions WHERE payment_obligation_id = $1::uuid AND payment_stage = $2',
          )
        ) {
          return [{ id: 'payment-transaction-1', payment_attempt_id: attemptId }];
        }
        return [];
      }),
    };
    const prisma = {
      $transaction: vi.fn(async (callback: (transaction: typeof tx) => Promise<unknown>) =>
        callback(tx),
      ),
    };
    const audit = { record: vi.fn().mockResolvedValue(undefined) };
    const provider = {
      verifyNotificationSignature: vi.fn().mockReturnValue(true),
      getTransactionStatus: vi.fn().mockResolvedValue({
        order_id: 'NUN-BALANCE-ALREADY-SETTLED',
        transaction_id: 'MIDTRANS-TX-ALREADY-SETTLED',
        transaction_status: 'settlement',
        status_code: '200',
        gross_amount: '500000.00',
        currency: 'IDR',
        transaction_time: '2026-12-24 11:58:00',
        settlement_time: '2026-12-24 11:59:00',
      }),
    };
    const paymentService = new PaymentAttemptService(
      prisma as unknown as PrismaService,
      provider as unknown as MidtransService,
      {} as PaymentAllocationService,
      {} as PublicAccessGrantService,
      audit as unknown as AuditService,
      {} as OutboxService,
      {} as CapacityAllocationService,
    );

    const result = await paymentService.handleNotification(
      { order_id: 'NUN-BALANCE-ALREADY-SETTLED' } as never,
      'request-already-settled',
    );

    expect(result).toMatchObject({ outcome: 'ALREADY_SETTLED', status: 'SETTLED' });
    expect(queries.some((sql) => sql.includes('INSERT INTO payment_exceptions'))).toBe(false);
    expect(queries.some((sql) => sql.includes('INSERT INTO payment_transactions'))).toBe(false);
  });

  it('closes a BALANCE attempt locally only when H-3 passed and no provider transaction exists', async () => {
    const attemptId = '00000000-0000-4000-8000-000000000011';
    const obligationId = '00000000-0000-4000-8000-000000000012';
    const bookingId = '00000000-0000-4000-8000-000000000013';
    const departureId = '00000000-0000-4000-8000-000000000014';
    const tx = {
      $queryRawUnsafe: vi.fn(async (sql: string) => {
        if (sql.includes('FROM departures WHERE id = $1::uuid FOR UPDATE'))
          return [{ id: departureId, status: 'PUBLISHED' }];
        if (sql.includes('FROM bookings WHERE id = $1::uuid FOR UPDATE'))
          return [{ id: bookingId, status: 'CONFIRMED', departure_id: departureId }];
        if (sql.includes('FROM payment_obligations WHERE id = $1::uuid FOR UPDATE'))
          return [{ id: obligationId, is_due: true }];
        if (sql.includes('FROM payment_attempts WHERE id = $1::uuid FOR UPDATE')) {
          return [
            {
              id: attemptId,
              payment_stage: 'BALANCE',
              status: 'PENDING',
              provider_status: null,
              provider_transaction_reference: null,
            },
          ];
        }
        if (sql.includes("UPDATE payment_attempts SET status = 'CANCELLED'"))
          return [{ id: attemptId }];
        return [];
      }),
    };
    const prisma = {
      $queryRawUnsafe: vi.fn().mockResolvedValue([
        {
          payment_obligation_id: obligationId,
          booking_id: bookingId,
          departure_id: departureId,
          booking_participant_id: null,
          balance_due_at: new Date(Date.now() - 60_000),
        },
      ]),
      $transaction: vi.fn(async (callback: (transaction: typeof tx) => Promise<unknown>) =>
        callback(tx),
      ),
    };
    const audit = { record: vi.fn().mockResolvedValue(undefined) };
    const outbox = { enqueue: vi.fn().mockResolvedValue({ outboxMessageId: 'outbox-1' }) };
    const paymentService = new PaymentAttemptService(
      prisma as unknown as PrismaService,
      {} as MidtransService,
      {} as PaymentAllocationService,
      {} as PublicAccessGrantService,
      audit as unknown as AuditService,
      outbox as unknown as OutboxService,
      {} as CapacityAllocationService,
    );

    await expect(
      paymentService.closeUninitiatedBalanceAttemptAtDeadline(attemptId, 'request-h3-close'),
    ).resolves.toBe(true);
    expect(prisma.$queryRawUnsafe).toHaveBeenCalledWith(
      expect.stringContaining("clock_timestamp() - INTERVAL '30 seconds'"),
      attemptId,
      ['CREATING', 'PENDING', 'UNKNOWN'],
    );
    expect(tx.$queryRawUnsafe).toHaveBeenCalledWith(
      expect.stringContaining("UPDATE payment_attempts SET status = 'CANCELLED'"),
      attemptId,
      'PENDING',
    );
    expect(outbox.enqueue).toHaveBeenCalledWith(
      tx,
      expect.objectContaining({
        eventType: 'PAYMENT_ATTEMPT_CLOSED_BY_BUSINESS_DEADLINE',
        aggregateType: 'PAYMENT_ATTEMPT',
        aggregateId: attemptId,
      }),
    );
    expect(audit.record).toHaveBeenCalledWith(
      tx,
      expect.objectContaining({
        action: 'PAYMENT_ATTEMPT_CLOSED_AT_BALANCE_DEADLINE',
        entityId: attemptId,
        actorType: 'SYSTEM_WORKER',
      }),
    );
  });

  it('does not close a BALANCE attempt when provider status or transaction reference already exists', async () => {
    const prisma = { $queryRawUnsafe: vi.fn().mockResolvedValue([]) };
    const paymentService = new PaymentAttemptService(
      prisma as unknown as PrismaService,
      {} as MidtransService,
      {} as PaymentAllocationService,
      {} as PublicAccessGrantService,
      {} as AuditService,
      {} as OutboxService,
      {} as CapacityAllocationService,
    );
    await expect(
      paymentService.closeUninitiatedBalanceAttemptAtDeadline(
        '00000000-0000-4000-8000-000000000015',
        'request-h3-guard',
      ),
    ).resolves.toBe(false);
    expect(prisma.$queryRawUnsafe).toHaveBeenCalledTimes(1);
  });
});
describe('PaymentAttemptService participant balance instructions', () => {
  it('exposes participant-scoped balances for a single active Departure cohort', async () => {
    const future = new Date(Date.now() + 7 * 86_400_000);
    const participantOne = '11111111-1111-4111-8111-111111111111';
    const participantTwo = '22222222-2222-4222-8222-222222222222';
    const prisma = {
      $queryRawUnsafe: vi
        .fn()
        .mockResolvedValueOnce([
          {
            id: '33333333-3333-4333-8333-333333333333',
            status: 'CONFIRMED',
            payment_plan: 'DEPOSIT_AND_BALANCE',
            amount_due: '2000',
            currency: 'IDR',
            deposit_amount: '1000',
            balance_due_at: future,
            obligation_status: 'PARTIALLY_PAID',
            paid_amount: '1000',
          },
        ])
        .mockResolvedValueOnce([{ payment_stage: 'DEPOSIT', booking_participant_id: null }])
        .mockResolvedValueOnce([
          {
            departure_id: '44444444-4444-4444-8444-444444444444',
            departure_reference: 'NUN-D-TEST',
            starts_at: future,
            participant_count: 2,
          },
        ])
        .mockResolvedValueOnce([
          {
            id: participantOne,
            participant_reference: 'NUN-P-ONE',
            departure_reference: 'NUN-D-TEST',
            starts_at: future,
            balance_due_at: future,
          },
          {
            id: participantTwo,
            participant_reference: 'NUN-P-TWO',
            departure_reference: 'NUN-D-TEST',
            starts_at: future,
            balance_due_at: future,
          },
        ])
        .mockResolvedValueOnce([])
        .mockResolvedValueOnce([{ balance_due_at: future }])
        .mockResolvedValueOnce([]),
    };
    const allocation = {
      getRemainingActiveParticipantShares: vi.fn().mockResolvedValue([
        { participantId: participantOne, amountMinor: 500n },
        { participantId: participantTwo, amountMinor: 500n },
      ]),
      calculateBalanceAmount: vi.fn().mockResolvedValue('1000'),
    };
    const paymentService = new PaymentAttemptService(
      prisma as never,
      {} as never,
      allocation as never,
      {} as never,
      {} as never,
      {} as never,
      {} as never,
    );

    const result = await paymentService.getInstructions('NUN-B-TEST');

    expect(result['balanceParticipants']).toMatchObject([
      { participantReference: 'NUN-P-ONE', remainingAmount: '500', deadlinePassed: false },
      { participantReference: 'NUN-P-TWO', remainingAmount: '500', deadlinePassed: false },
    ]);
    expect(result['paymentStage']).toBe('BALANCE');
    expect(result['amount']).toBe('1000');
    expect(allocation.getRemainingActiveParticipantShares).toHaveBeenCalledWith(
      prisma,
      '33333333-3333-4333-8333-333333333333',
    );
  });
});
