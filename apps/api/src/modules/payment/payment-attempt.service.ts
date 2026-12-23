import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
  ServiceUnavailableException,
  UnprocessableEntityException,
} from '@nestjs/common';
import { createHash, randomUUID } from 'node:crypto';
import type { PrismaService } from '@zirocraft/database';
import { AuditService } from '../identity-access/audit/audit.service.js';
import { OutboxService } from '../outbox/outbox.service.js';
import { PublicAccessGrantService } from '../public-access/public-access-grant.service.js';
import { MidtransService } from './midtrans.service.js';
import { PaymentAllocationService, type PaymentStage, moneyToMinorUnits } from './payment-allocation.service.js';

type PaymentTx = Pick<PrismaService, '$queryRawUnsafe' | '$executeRawUnsafe'>;
type BookingReferenceRow = { id: string; departure_id: string };
type BookingRow = { id: string; departure_id: string; status: string };
type ObligationRow = {
  id: string; booking_id: string; currency: string; amount_due: string;
  payment_plan: string; deposit_amount: string | null; balance_due_at: Date | null; status: string;
};
type IdempotencyRow = { request_hash: string; response_snapshot: Record<string, unknown> | null };
type AttemptRow = {
  id: string; payment_stage: PaymentStage; amount: string; currency: string; status: string;
  provider_order_reference: string; provider_expires_at: Date | null;
  provider_display_data: Record<string, unknown> | null; attempt_number: number;
};
type RequestContext = { requestId: string; sourceIp: string | null; userAgent: string | null };

const IDEMPOTENCY_SCOPE = 'public.booking.payment-attempt.create';
const ACTIVE_ATTEMPT_STATUSES = ['CREATING', 'PENDING', 'UNKNOWN'] as const;
const IDEMPOTENCY_KEY = /^[A-Za-z0-9._:-]{8,200}$/;

function hash(value: string): string {
  return createHash('sha256').update(value).digest('hex');
}

function snapshotRecord(value: unknown): Record<string, unknown> | null {
  return value && typeof value === 'object' && !Array.isArray(value)
    ? value as Record<string, unknown>
    : null;
}

@Injectable()
export class PaymentAttemptService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly midtrans: MidtransService,
    private readonly allocation: PaymentAllocationService,
    private readonly publicAccess: PublicAccessGrantService,
    private readonly audit: AuditService,
    private readonly outbox: OutboxService,
  ) {}

  async authorizeBookingAccess(bookingReference: string, accessToken: string): Promise<string> {
    const rows = await this.prisma.$queryRawUnsafe<Array<{ id: string }>>(
      'SELECT id::text AS id FROM bookings WHERE booking_reference = $1 LIMIT 1',
      bookingReference,
    );
    const bookingId = rows[0]?.id;
    if (!bookingId || !(await this.publicAccess.validateBookingGrant(this.prisma, bookingId, accessToken))) {
      throw new NotFoundException({ code: 'BOOKING_NOT_FOUND' });
    }
    return bookingId;
  }

  async createAttempt(
    bookingReference: string,
    paymentStage: PaymentStage,
    idempotencyKey: string,
    context: RequestContext,
  ): Promise<Record<string, unknown>> {
    if (!IDEMPOTENCY_KEY.test(idempotencyKey)) {
      throw new BadRequestException({ code: 'IDEMPOTENCY_KEY_INVALID' });
    }
    const requestHash = hash(JSON.stringify({ bookingReference, paymentStage }));
    const prepared = await this.prisma.$transaction(async tx => {
      const scopeKey = IDEMPOTENCY_SCOPE + ':' + idempotencyKey;
      await tx.$queryRawUnsafe('SELECT pg_advisory_xact_lock(hashtextextended($1, 0))', scopeKey);

      const prior = await tx.$queryRawUnsafe<IdempotencyRow[]>(
        'SELECT request_hash, response_snapshot FROM idempotency_records WHERE scope = $1 AND idempotency_key = $2 FOR UPDATE',
        IDEMPOTENCY_SCOPE, idempotencyKey,
      );
      if (prior[0]) {
        if (prior[0].request_hash !== requestHash) {
          throw new ConflictException({ code: 'IDEMPOTENCY_KEY_REUSED_WITH_DIFFERENT_REQUEST' });
        }
        const response = snapshotRecord(prior[0].response_snapshot);
        if (response && typeof response['snapToken'] === 'string') {
          return { replay: response, attempt: null };
        }
        throw new ConflictException({ code: 'PAYMENT_ATTEMPT_RECONCILIATION_REQUIRED' });
      }

      const references = await tx.$queryRawUnsafe<BookingReferenceRow[]>(
        'SELECT id::text AS id, departure_id::text AS departure_id FROM bookings WHERE booking_reference = $1 LIMIT 1',
        bookingReference,
      );
      const reference = references[0];
      if (!reference) throw new NotFoundException({ code: 'BOOKING_NOT_FOUND' });

      await tx.$queryRawUnsafe('SELECT id FROM departures WHERE id = $1::uuid FOR UPDATE', reference.departure_id);
      const bookings = await tx.$queryRawUnsafe<BookingRow[]>(
        'SELECT id::text AS id, departure_id::text AS departure_id, status FROM bookings WHERE id = $1::uuid FOR UPDATE',
        reference.id,
      );
      const booking = bookings[0];
      if (!booking) throw new NotFoundException({ code: 'BOOKING_NOT_FOUND' });

      const obligations = await tx.$queryRawUnsafe<ObligationRow[]>(
        'SELECT id::text AS id, booking_id::text AS booking_id, currency, amount_due::text AS amount_due, ' +
          'payment_plan, deposit_amount::text AS deposit_amount, balance_due_at, status ' +
        'FROM payment_obligations WHERE booking_id = $1::uuid FOR UPDATE',
        booking.id,
      );
      const obligation = obligations[0];
      if (!obligation) throw new ConflictException({ code: 'PAYMENT_OBLIGATION_NOT_FOUND' });

      const activeAttempts = await tx.$queryRawUnsafe<Array<{ id: string }>>(
        'SELECT id::text AS id FROM payment_attempts WHERE payment_obligation_id = $1::uuid ' +
          'AND payment_stage = $2 AND status = ANY($3::varchar[]) FOR UPDATE',
        obligation.id, paymentStage, [...ACTIVE_ATTEMPT_STATUSES],
      );
      if (activeAttempts.length > 0) throw new ConflictException({ code: 'PAYMENT_ATTEMPT_ALREADY_ACTIVE' });

      const transactions = await tx.$queryRawUnsafe<Array<{ payment_stage: string; amount: string }>>(
        'SELECT payment_stage, amount::text AS amount FROM payment_transactions ' +
          'WHERE payment_obligation_id = $1::uuid ORDER BY payment_stage FOR UPDATE',
        obligation.id,
      );
      const paidStages = new Set(transactions.map(row => row.payment_stage));
      let amount: string;

      if (paymentStage === 'FULL') {
        if (obligation.payment_plan !== 'FULL' || booking.status !== 'PENDING_PAYMENT' || paidStages.has('FULL')) {
          throw new UnprocessableEntityException({ code: 'PAYMENT_STAGE_NOT_DUE' });
        }
        amount = obligation.amount_due;
      } else if (paymentStage === 'DEPOSIT') {
        if (obligation.payment_plan !== 'DEPOSIT_AND_BALANCE' || booking.status !== 'PENDING_PAYMENT'
          || paidStages.has('DEPOSIT') || !obligation.deposit_amount) {
          throw new UnprocessableEntityException({ code: 'PAYMENT_STAGE_NOT_DUE' });
        }
        amount = obligation.deposit_amount;
      } else {
        if (obligation.payment_plan !== 'DEPOSIT_AND_BALANCE' || booking.status !== 'CONFIRMED'
          || !paidStages.has('DEPOSIT') || paidStages.has('BALANCE')) {
          throw new UnprocessableEntityException({ code: 'PAYMENT_STAGE_NOT_DUE' });
        }
        if (obligation.balance_due_at && obligation.balance_due_at.getTime() < Date.now()) {
          throw new UnprocessableEntityException({ code: 'PAYMENT_BALANCE_DEADLINE_PASSED' });
        }
        amount = await this.allocation.calculateBalanceAmount(tx, booking.id);
      }

      if (moneyToMinorUnits(amount) <= 0n) {
        throw new UnprocessableEntityException({ code: 'PAYMENT_AMOUNT_NOT_DUE' });
      }

      const sequence = await tx.$queryRawUnsafe<Array<{ attempt_number: number }>>(
        'SELECT COALESCE(MAX(attempt_number), 0)::integer + 1 AS attempt_number FROM payment_attempts ' +
          'WHERE payment_obligation_id = $1::uuid AND payment_stage = $2',
        obligation.id, paymentStage,
      );
      const attemptNumber = sequence[0]?.attempt_number ?? 1;
      const attemptId = randomUUID();
      const orderReference = 'NUN' + booking.id.replace(/-/g, '').slice(0, 20) + '-' + paymentStage + '-' + attemptNumber;

      await tx.$queryRawUnsafe(
        'INSERT INTO payment_attempts (id, payment_obligation_id, payment_stage, attempt_number, provider, ' +
          'provider_order_reference, amount, currency, status) ' +
        "VALUES ($1::uuid, $2::uuid, $3, $4, 'MIDTRANS', $5, $6::numeric, $7, 'CREATING')",
        attemptId, obligation.id, paymentStage, attemptNumber, orderReference, amount, obligation.currency,
      );
      await tx.$queryRawUnsafe(
        'INSERT INTO idempotency_records (scope, idempotency_key, request_hash, response_reference, response_snapshot, expires_at) ' +
        "VALUES ($1, $2, $3, $4::uuid, NULL, clock_timestamp() + INTERVAL '24 hours')",
        IDEMPOTENCY_SCOPE, idempotencyKey, requestHash, attemptId,
      );
      return {
        replay: null,
        attempt: {
          id: attemptId, bookingId: booking.id, obligationId: obligation.id,
          paymentStage, amount, currency: obligation.currency, providerOrderReference: orderReference,
          attemptNumber,
        },
      };
    });

    if (prepared.replay) return prepared.replay;
    const attempt = prepared.attempt;
    if (!attempt) throw new ConflictException({ code: 'PAYMENT_ATTEMPT_STATE_INVALID' });

    try {
      const snap = await this.midtrans.createSnapTransaction({
        orderId: attempt.providerOrderReference,
        amount: attempt.amount,
      });
      const response = {
        paymentAttemptId: attempt.id,
        paymentStage: attempt.paymentStage,
        amount: attempt.amount,
        currency: attempt.currency,
        providerOrderReference: attempt.providerOrderReference,
        status: 'PENDING',
        snapToken: snap.token,
      };
      await this.prisma.$transaction(async tx => {
        await tx.$queryRawUnsafe(
          "UPDATE payment_attempts SET status = 'PENDING', provider_display_data = $2::jsonb, updated_at = clock_timestamp() WHERE id = $1::uuid AND status = 'CREATING'",
          attempt.id, JSON.stringify({ snapToken: snap.token }),
        );
        await tx.$queryRawUnsafe(
          'UPDATE idempotency_records SET response_snapshot = $3::jsonb WHERE scope = $1 AND idempotency_key = $2',
          IDEMPOTENCY_SCOPE, idempotencyKey, JSON.stringify(response),
        );
        await this.audit.record(tx, {
          actorType: 'PUBLIC', actorReference: 'booking-access',
          action: 'PAYMENT_ATTEMPT_CREATED', entityType: 'PAYMENT_ATTEMPT', entityId: attempt.id,
          outcome: 'SUCCESS', requestId: context.requestId, sourceIp: context.sourceIp,
          userAgent: context.userAgent,
          metadata: { paymentStage: attempt.paymentStage, amount: attempt.amount, currency: attempt.currency },
        });
        await this.outbox.enqueue(tx, {
          eventType: 'PAYMENT_ATTEMPT_CREATED', aggregateType: 'PAYMENT_ATTEMPT', aggregateId: attempt.id,
          deduplicationKey: 'payment-attempt.created:' + attempt.id,
          payload: {
            paymentAttemptId: attempt.id, bookingId: attempt.bookingId, paymentStage: attempt.paymentStage,
            amount: attempt.amount, currency: attempt.currency,
          },
        });
      });
      return response;
    } catch (error) {
      await this.prisma.$executeRawUnsafe(
        "UPDATE payment_attempts SET status = 'UNKNOWN', provider_status = 'MIDTRANS_CREATE_OUTCOME_UNKNOWN', updated_at = clock_timestamp() WHERE id = $1::uuid AND status = 'CREATING'",
        attempt.id,
      );
      await this.prisma.$executeRawUnsafe(
        'UPDATE idempotency_records SET response_snapshot = $3::jsonb WHERE scope = $1 AND idempotency_key = $2',
        IDEMPOTENCY_SCOPE, idempotencyKey,
        JSON.stringify({ paymentAttemptId: attempt.id, status: 'UNKNOWN', providerOrderReference: attempt.providerOrderReference }),
      );
      throw new ServiceUnavailableException({ code: 'MIDTRANS_CREATE_OUTCOME_UNKNOWN' });
    }
  }

  async getInstructions(bookingReference: string): Promise<Record<string, unknown>> {
    const bookings = await this.prisma.$queryRawUnsafe<Array<{
      id: string; status: string; payment_plan: string; amount_due: string; currency: string;
      deposit_amount: string | null; obligation_status: string; paid_amount: string;
    }>>(
      'SELECT b.id::text AS id, b.status, obligation.payment_plan, obligation.amount_due::text AS amount_due, ' +
        'obligation.currency, obligation.deposit_amount::text AS deposit_amount, obligation.status AS obligation_status, ' +
        'COALESCE(SUM(transaction.amount), 0)::numeric(14,2)::text AS paid_amount ' +
      'FROM bookings b JOIN payment_obligations obligation ON obligation.booking_id = b.id ' +
      'LEFT JOIN payment_transactions transaction ON transaction.payment_obligation_id = obligation.id ' +
      'WHERE b.booking_reference = $1 GROUP BY b.id, obligation.id LIMIT 1',
      bookingReference,
    );
    const booking = bookings[0];
    if (!booking) throw new NotFoundException({ code: 'BOOKING_NOT_FOUND' });

    const transactions = await this.prisma.$queryRawUnsafe<Array<{ payment_stage: string }>>(
      'SELECT payment_stage FROM payment_transactions WHERE payment_obligation_id = ' +
      '(SELECT id FROM payment_obligations WHERE booking_id = $1::uuid)',
      booking.id,
    );
    const paidStages = new Set(transactions.map(item => item.payment_stage));
    let paymentStage: PaymentStage | null = null;
    let amount: string | null = null;

    if (booking.payment_plan === 'FULL' && !paidStages.has('FULL') && booking.status === 'PENDING_PAYMENT') {
      paymentStage = 'FULL';
      amount = booking.amount_due;
    } else if (booking.payment_plan === 'DEPOSIT_AND_BALANCE' && !paidStages.has('DEPOSIT') && booking.status === 'PENDING_PAYMENT') {
      paymentStage = 'DEPOSIT';
      amount = booking.deposit_amount;
    } else if (booking.payment_plan === 'DEPOSIT_AND_BALANCE' && paidStages.has('DEPOSIT')
      && !paidStages.has('BALANCE') && booking.status === 'CONFIRMED') {
      paymentStage = 'BALANCE';
      amount = await this.allocation.calculateBalanceAmount(this.prisma, booking.id);
    }

    let paymentAttempt: Record<string, unknown> | null = null;
    if (paymentStage) {
      const attempts = await this.prisma.$queryRawUnsafe<AttemptRow[]>(
        'SELECT id::text AS id, payment_stage, amount::text AS amount, currency, status, provider_order_reference, ' +
          'provider_expires_at, provider_display_data, attempt_number FROM payment_attempts ' +
        'WHERE payment_obligation_id = (SELECT id FROM payment_obligations WHERE booking_id = $1::uuid) ' +
          'AND payment_stage = $2 ORDER BY attempt_number DESC LIMIT 1',
        booking.id, paymentStage,
      );
      const attempt = attempts[0];
      if (attempt) {
        paymentAttempt = {
          id: attempt.id, paymentStage: attempt.payment_stage, amount: attempt.amount,
          currency: attempt.currency, status: attempt.status, providerOrderReference: attempt.provider_order_reference,
          providerExpiresAt: attempt.provider_expires_at?.toISOString() ?? null,
          snapToken: attempt.status === 'PENDING' ? attempt.provider_display_data?.['snapToken'] ?? null : null,
        };
      }
    }

    return {
      bookingStatus: booking.status,
      paymentPlan: booking.payment_plan,
      paymentStatus: booking.obligation_status,
      paidAmount: booking.paid_amount,
      amountDue: booking.amount_due,
      currency: booking.currency,
      paymentStage,
      amount,
      paymentAttempt,
    };
  }
}
