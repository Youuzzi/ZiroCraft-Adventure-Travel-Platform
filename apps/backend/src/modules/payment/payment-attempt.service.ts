import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
  ServiceUnavailableException,
  UnauthorizedException,
  BadGatewayException,
  HttpException,
  UnprocessableEntityException,
} from '@nestjs/common';
import { createHash, randomUUID } from 'node:crypto';
import { PrismaService } from '@zirocraft/database';
import { AuditService } from '../identity-access/audit/audit.service.js';
import { OutboxService } from '../outbox/outbox.service.js';
import { PublicAccessGrantService } from '../public-access/public-access-grant.service.js';
import { CapacityAllocationService } from '../scheduling/capacity-allocation.service.js';
import { isPaymentReceivedBeforeJakartaDeadline } from '../booking/calendar-policy.js';
import type { MidtransNotification, MidtransTransactionStatus } from './midtrans.service.js';
import { MidtransService } from './midtrans.service.js';
import {
  PaymentAllocationService,
  type PaymentStage,
  minorUnitsToMoney,
  moneyToMinorUnits,
} from './payment-allocation.service.js';

type PaymentTx = Pick<PrismaService, '$queryRawUnsafe' | '$executeRawUnsafe'>;
type BookingReferenceRow = { id: string; departure_id: string };
type BookingRow = { id: string; departure_id: string; status: string };
type ObligationRow = {
  id: string;
  booking_id: string;
  currency: string;
  amount_due: string;
  payment_plan: string;
  deposit_amount: string | null;
  balance_due_at: Date | null;
  status: string;
};
type IdempotencyRow = {
  request_hash: string;
  response_reference: string;
  response_snapshot: Record<string, unknown> | null;
};
type AttemptRow = {
  id: string;
  payment_stage: PaymentStage;
  amount: string;
  currency: string;
  status: string;
  provider_order_reference: string;
  provider_expires_at: Date | null;
  provider_display_data: Record<string, unknown> | null;
  attempt_number: number;
  booking_participant_id: string | null;
  booking_id: string;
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
    ? (value as Record<string, unknown>)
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
    private readonly capacity: CapacityAllocationService,
  ) {}

  async authorizeBookingAccess(bookingReference: string, accessToken: string): Promise<string> {
    const rows = await this.prisma.$queryRawUnsafe<Array<{ id: string }>>(
      'SELECT id::text AS id FROM bookings WHERE booking_reference = $1 LIMIT 1',
      bookingReference,
    );
    const bookingId = rows[0]?.id;
    if (
      !bookingId ||
      !(await this.publicAccess.validateBookingGrant(this.prisma, bookingId, accessToken))
    ) {
      throw new NotFoundException({ code: 'BOOKING_NOT_FOUND' });
    }
    return bookingId;
  }

  async createAttempt(
    bookingReference: string,
    paymentStage: PaymentStage,
    idempotencyKey: string,
    context: RequestContext,
    participantReference?: string,
  ): Promise<Record<string, unknown>> {
    if (!IDEMPOTENCY_KEY.test(idempotencyKey)) {
      throw new BadRequestException({ code: 'IDEMPOTENCY_KEY_INVALID' });
    }
    if (paymentStage !== 'BALANCE' && participantReference !== undefined) {
      throw new BadRequestException({ code: 'PAYMENT_PARTICIPANT_SCOPE_NOT_ALLOWED' });
    }
    const requestHash = hash(
      JSON.stringify({
        bookingReference,
        paymentStage,
        participantReference: participantReference ?? null,
      }),
    );
    const prepared = await this.prisma.$transaction(async (tx) => {
      const scopeKey = IDEMPOTENCY_SCOPE + ':' + idempotencyKey;
      await tx.$queryRawUnsafe<Array<{ locked: number }>>(
        'SELECT 1::integer AS locked FROM (SELECT pg_advisory_xact_lock(hashtextextended($1, 0))) AS advisory_lock',
        scopeKey,
      );

      const prior = await tx.$queryRawUnsafe<IdempotencyRow[]>(
        'SELECT request_hash, response_reference::text AS response_reference, response_snapshot ' +
          'FROM idempotency_records WHERE scope = $1 AND idempotency_key = $2 FOR UPDATE',
        IDEMPOTENCY_SCOPE,
        idempotencyKey,
      );
      if (prior[0]) {
        if (prior[0].request_hash !== requestHash) {
          throw new ConflictException({ code: 'IDEMPOTENCY_KEY_REUSED_WITH_DIFFERENT_REQUEST' });
        }
        const response = snapshotRecord(prior[0].response_snapshot);
        const attempts = await tx.$queryRawUnsafe<Array<{ status: string }>>(
          'SELECT status FROM payment_attempts WHERE id = $1::uuid',
          prior[0].response_reference,
        );
        const currentStatus = attempts[0]?.status ?? 'UNKNOWN';
        if (response && typeof response['snapToken'] === 'string') {
          return {
            replay:
              currentStatus === 'PENDING'
                ? response
                : { ...response, status: currentStatus, snapToken: null },
            attempt: null,
          };
        }
        if (response && currentStatus === 'FAILED') {
          return { replay: { ...response, status: 'FAILED', snapToken: null }, attempt: null };
        }
        throw new ConflictException({ code: 'PAYMENT_ATTEMPT_RECONCILIATION_REQUIRED' });
      }

      const references = await tx.$queryRawUnsafe<BookingReferenceRow[]>(
        'SELECT id::text AS id, departure_id::text AS departure_id FROM bookings WHERE booking_reference = $1 LIMIT 1',
        bookingReference,
      );
      const reference = references[0];
      if (!reference) throw new NotFoundException({ code: 'BOOKING_NOT_FOUND' });

      let participantScopeId: string | null = null;
      let participantDepartureId: string | null = null;
      if (paymentStage === 'BALANCE' && participantReference) {
        const scoped = await tx.$queryRawUnsafe<
          Array<{ participant_id: string; departure_id: string }>
        >(
          'SELECT participant.id::text AS participant_id, assignment.departure_id::text AS departure_id ' +
            'FROM booking_participants participant ' +
            'JOIN booking_participant_departure_assignments assignment ' +
            'ON assignment.booking_participant_id = participant.id AND assignment.booking_id = participant.booking_id ' +
            'JOIN capacity_allocation_participants membership ON membership.assignment_id = assignment.id ' +
            "AND membership.booking_id = participant.booking_id AND membership.booking_participant_id = participant.id AND membership.status = 'ACTIVE' " +
            'JOIN capacity_allocations allocation ON allocation.id = membership.capacity_allocation_id ' +
            "AND allocation.booking_id = participant.booking_id AND allocation.departure_id = assignment.departure_id AND allocation.status = 'ACTIVE' " +
            'WHERE participant.booking_id = $1::uuid AND participant.participant_reference = $2 ' +
            "AND participant.status = 'ACTIVE' AND assignment.status = 'ACTIVE' LIMIT 1",
          reference.id,
          participantReference,
        );
        if (!scoped[0])
          throw new UnprocessableEntityException({ code: 'PAYMENT_PARTICIPANT_NOT_ELIGIBLE' });
        participantScopeId = scoped[0].participant_id;
        participantDepartureId = scoped[0].departure_id;
      } else if (paymentStage === 'BALANCE') {
        const cohorts = await tx.$queryRawUnsafe<Array<{ departure_id: string }>>(
          'SELECT DISTINCT assignment.departure_id::text AS departure_id FROM booking_participant_departure_assignments assignment ' +
            "JOIN capacity_allocation_participants membership ON membership.assignment_id = assignment.id AND membership.status = 'ACTIVE' " +
            "JOIN capacity_allocations allocation ON allocation.id = membership.capacity_allocation_id AND allocation.status = 'ACTIVE' " +
            "WHERE assignment.booking_id = $1::uuid AND assignment.status = 'ACTIVE' ORDER BY assignment.departure_id",
          reference.id,
        );
        if (cohorts.length > 1)
          throw new BadRequestException({ code: 'PAYMENT_PARTICIPANT_REQUIRED' });
        if (!cohorts[0])
          throw new UnprocessableEntityException({
            code: 'PAYMENT_PARTICIPANT_ASSIGNMENT_MISSING',
          });
        participantDepartureId = cohorts[0].departure_id;
      }
      const lockDepartureId = participantDepartureId ?? reference.departure_id;
      await tx.$queryRawUnsafe(
        'SELECT id FROM departures WHERE id = $1::uuid FOR UPDATE',
        lockDepartureId,
      );
      const bookings = await tx.$queryRawUnsafe<BookingRow[]>(
        'SELECT id::text AS id, departure_id::text AS departure_id, status FROM bookings WHERE id = $1::uuid FOR UPDATE',
        reference.id,
      );
      const booking = bookings[0];
      if (!booking) throw new NotFoundException({ code: 'BOOKING_NOT_FOUND' });

      let participantBalanceDueAt: Date | null = null;
      if (participantScopeId) {
        const assignments = await tx.$queryRawUnsafe<
          Array<{ departure_id: string; balance_due_at: Date | null }>
        >(
          'SELECT departure_id::text AS departure_id, balance_due_at FROM booking_participant_departure_assignments ' +
            "WHERE booking_participant_id = $1::uuid AND booking_id = $2::uuid AND status = 'ACTIVE' FOR UPDATE",
          participantScopeId,
          booking.id,
        );
        if (!assignments[0] || assignments[0].departure_id !== lockDepartureId) {
          throw new ConflictException({ code: 'PAYMENT_PARTICIPANT_ASSIGNMENT_CHANGED' });
        }
        participantBalanceDueAt = assignments[0].balance_due_at;
      } else if (paymentStage === 'BALANCE') {
        const assignments = await tx.$queryRawUnsafe<
          Array<{ departure_id: string; balance_due_at: Date | null }>
        >(
          'SELECT assignment.departure_id::text AS departure_id, assignment.balance_due_at FROM booking_participant_departure_assignments assignment ' +
            "JOIN capacity_allocation_participants membership ON membership.assignment_id = assignment.id AND membership.status = 'ACTIVE' " +
            "JOIN capacity_allocations allocation ON allocation.id = membership.capacity_allocation_id AND allocation.status = 'ACTIVE' " +
            "WHERE assignment.booking_id = $1::uuid AND assignment.status = 'ACTIVE' ORDER BY assignment.booking_participant_id FOR UPDATE OF assignment",
          booking.id,
        );
        if (
          assignments.length === 0 ||
          new Set(assignments.map((item) => item.departure_id)).size !== 1 ||
          assignments[0]?.departure_id !== lockDepartureId
        ) {
          throw new ConflictException({ code: 'PAYMENT_PARTICIPANT_ASSIGNMENT_CHANGED' });
        }
        participantBalanceDueAt = assignments.reduce<Date | null>(
          (earliest, item) =>
            !item.balance_due_at
              ? earliest
              : !earliest || item.balance_due_at.getTime() < earliest.getTime()
                ? item.balance_due_at
                : earliest,
          null,
        );
      }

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
        obligation.id,
        paymentStage,
        [...ACTIVE_ATTEMPT_STATUSES],
      );
      if (activeAttempts.length > 0)
        throw new ConflictException({ code: 'PAYMENT_ATTEMPT_ALREADY_ACTIVE' });

      const transactions = await tx.$queryRawUnsafe<
        Array<{ payment_stage: string; amount: string; booking_participant_id: string | null }>
      >(
        'SELECT payment_stage, amount::text AS amount, booking_participant_id::text AS booking_participant_id ' +
          'FROM payment_transactions WHERE payment_obligation_id = $1::uuid ORDER BY payment_stage, booking_participant_id FOR UPDATE',
        obligation.id,
      );
      const hasPaidStage = (stage: string) =>
        transactions.some((row) => row.payment_stage === stage);
      const hasPaidAggregateBalance = transactions.some(
        (row) => row.payment_stage === 'BALANCE' && row.booking_participant_id === null,
      );
      const hasPaidParticipantBalance =
        participantScopeId !== null &&
        transactions.some(
          (row) =>
            row.payment_stage === 'BALANCE' &&
            (row.booking_participant_id === participantScopeId ||
              row.booking_participant_id === null),
        );
      let amount: string;

      if (paymentStage === 'FULL') {
        if (
          obligation.payment_plan !== 'FULL' ||
          booking.status !== 'PENDING_PAYMENT' ||
          hasPaidStage('FULL')
        ) {
          throw new UnprocessableEntityException({ code: 'PAYMENT_STAGE_NOT_DUE' });
        }
        amount = obligation.amount_due;
      } else if (paymentStage === 'DEPOSIT') {
        if (
          obligation.payment_plan !== 'DEPOSIT_AND_BALANCE' ||
          booking.status !== 'PENDING_PAYMENT' ||
          hasPaidStage('DEPOSIT') ||
          !obligation.deposit_amount
        ) {
          throw new UnprocessableEntityException({ code: 'PAYMENT_STAGE_NOT_DUE' });
        }
        amount = obligation.deposit_amount;
      } else {
        if (
          obligation.payment_plan !== 'DEPOSIT_AND_BALANCE' ||
          booking.status !== 'CONFIRMED' ||
          !hasPaidStage('DEPOSIT') ||
          (participantScopeId ? hasPaidParticipantBalance : hasPaidAggregateBalance)
        ) {
          throw new UnprocessableEntityException({ code: 'PAYMENT_STAGE_NOT_DUE' });
        }
        if (!participantBalanceDueAt) {
          throw new UnprocessableEntityException({ code: 'PAYMENT_BALANCE_DEADLINE_UNCONFIGURED' });
        }
        if (participantBalanceDueAt.getTime() <= Date.now()) {
          throw new UnprocessableEntityException({ code: 'PAYMENT_BALANCE_DEADLINE_PASSED' });
        }
        if (participantScopeId) {
          const shares = await this.allocation.getRemainingActiveParticipantShares(tx, booking.id);
          const participantShare = shares.find(
            (share) => share.participantId === participantScopeId,
          );
          if (!participantShare)
            throw new UnprocessableEntityException({ code: 'PAYMENT_PARTICIPANT_NOT_ELIGIBLE' });
          amount = minorUnitsToMoney(participantShare.amountMinor);
        } else {
          amount = await this.allocation.calculateBalanceAmount(tx, booking.id);
        }
      }

      if (moneyToMinorUnits(amount) <= 0n) {
        throw new UnprocessableEntityException({ code: 'PAYMENT_AMOUNT_NOT_DUE' });
      }

      const sequence = await tx.$queryRawUnsafe<Array<{ attempt_number: number }>>(
        'SELECT COALESCE(MAX(attempt_number), 0)::integer + 1 AS attempt_number FROM payment_attempts ' +
          'WHERE payment_obligation_id = $1::uuid AND payment_stage = $2 ' +
          'AND booking_participant_id IS NOT DISTINCT FROM $3::uuid',
        obligation.id,
        paymentStage,
        participantScopeId,
      );
      const attemptNumber = sequence[0]?.attempt_number ?? 1;
      const attemptId = randomUUID();
      const orderReference =
        'NUN' +
        booking.id.replace(/-/g, '').slice(0, 16) +
        '-' +
        paymentStage +
        '-' +
        (participantScopeId ? participantScopeId.replace(/-/g, '').slice(0, 8) : 'ALL') +
        '-' +
        attemptNumber;

      await tx.$queryRawUnsafe(
        'INSERT INTO payment_attempts (id, payment_obligation_id, booking_id, booking_participant_id, payment_stage, attempt_number, provider, ' +
          'provider_order_reference, amount, currency, status) ' +
          "VALUES ($1::uuid, $2::uuid, $3::uuid, $4::uuid, $5, $6, 'MIDTRANS', $7, $8::numeric, $9, 'CREATING')",
        attemptId,
        obligation.id,
        booking.id,
        participantScopeId,
        paymentStage,
        attemptNumber,
        orderReference,
        amount,
        obligation.currency,
      );
      await tx.$queryRawUnsafe(
        'INSERT INTO idempotency_records (scope, idempotency_key, request_hash, response_reference, response_snapshot, expires_at) ' +
          "VALUES ($1, $2, $3, $4::uuid, NULL, clock_timestamp() + INTERVAL '24 hours')",
        IDEMPOTENCY_SCOPE,
        idempotencyKey,
        requestHash,
        attemptId,
      );
      return {
        replay: null,
        attempt: {
          id: attemptId,
          bookingId: booking.id,
          bookingParticipantId: participantScopeId,
          obligationId: obligation.id,
          paymentStage,
          amount,
          currency: obligation.currency,
          providerOrderReference: orderReference,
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
      if (!snap.token.trim())
        throw new ServiceUnavailableException({ code: 'MIDTRANS_CREATE_RESPONSE_INVALID' });
      const response = {
        paymentAttemptId: attempt.id,
        paymentStage: attempt.paymentStage,
        amount: attempt.amount,
        currency: attempt.currency,
        providerOrderReference: attempt.providerOrderReference,
        status: 'PENDING',
        snapToken: snap.token,
      };
      await this.prisma.$transaction(async (tx) => {
        await tx.$queryRawUnsafe(
          "UPDATE payment_attempts SET status = 'PENDING', provider_display_data = $2::jsonb, updated_at = clock_timestamp() WHERE id = $1::uuid AND status = 'CREATING'",
          attempt.id,
          JSON.stringify({ snapToken: snap.token }),
        );
        await tx.$queryRawUnsafe(
          'UPDATE idempotency_records SET response_snapshot = $3::jsonb WHERE scope = $1 AND idempotency_key = $2',
          IDEMPOTENCY_SCOPE,
          idempotencyKey,
          JSON.stringify(response),
        );
        await this.audit.record(tx, {
          actorType: 'HUMAN',
          actorUserId: null,
          actorReference: 'PUBLIC_BOOKER',
          action: 'PAYMENT_ATTEMPT_CREATED',
          entityType: 'PAYMENT_ATTEMPT',
          entityId: attempt.id,
          outcome: 'SUCCESS',
          requestId: context.requestId,
          sourceIp: context.sourceIp ?? undefined,
          userAgent: context.userAgent ?? undefined,
          metadata: {
            paymentStage: attempt.paymentStage,
            amount: attempt.amount,
            currency: attempt.currency,
          },
        });
        await this.outbox.enqueue(tx, {
          eventType: 'PAYMENT_ATTEMPT_CREATED',
          eventVersion: 1,
          aggregateType: 'PAYMENT_ATTEMPT',
          aggregateId: attempt.id,
          deduplicationKey: 'payment-attempt.created:' + attempt.id,
          payload: {
            paymentAttemptId: attempt.id,
            bookingId: attempt.bookingId,
            paymentStage: attempt.paymentStage,
            amount: attempt.amount,
            currency: attempt.currency,
          },
        });
      });
      return response;
    } catch (error) {
      const providerErrorCode = this.exceptionCode(error);
      const knownRejected =
        providerErrorCode === 'MIDTRANS_SERVER_NOT_CONFIGURED' ||
        providerErrorCode === 'MIDTRANS_REQUEST_INVALID';
      const failureStatus = knownRejected ? 'FAILED' : 'UNKNOWN';
      const storedErrorCode = providerErrorCode ?? 'MIDTRANS_CREATE_OUTCOME_UNKNOWN';
      await this.prisma.$executeRawUnsafe(
        'UPDATE payment_attempts SET status = $2, provider_status = $3, updated_at = clock_timestamp() ' +
          "WHERE id = $1::uuid AND status = 'CREATING'",
        attempt.id,
        failureStatus,
        storedErrorCode,
      );
      await this.prisma.$executeRawUnsafe(
        'UPDATE idempotency_records SET response_snapshot = $3::jsonb WHERE scope = $1 AND idempotency_key = $2',
        IDEMPOTENCY_SCOPE,
        idempotencyKey,
        JSON.stringify({
          paymentAttemptId: attempt.id,
          status: failureStatus,
          providerOrderReference: attempt.providerOrderReference,
          errorCode: storedErrorCode,
        }),
      );
      if (knownRejected && error instanceof HttpException) throw error;
      throw new ServiceUnavailableException({ code: 'MIDTRANS_CREATE_OUTCOME_UNKNOWN' });
    }
  }

  async listAttempts(input: { q?: string; status?: string; limit?: string; offset?: string }) {
    const q = input.q?.trim() || null;
    if (q !== null && q.length > 120)
      throw new BadRequestException({ code: 'PAYMENT_ATTEMPT_FILTER_QUERY_INVALID' });
    const status = input.status?.trim().toUpperCase() || null;
    const allowedStatuses = [
      'CREATING',
      'PENDING',
      'UNKNOWN',
      'SETTLED',
      'EXPIRED',
      'CANCELLED',
      'DENIED',
      'FAILED',
      'EXCEPTION',
      'LATE_SUCCESS',
    ];
    if (status !== null && !allowedStatuses.includes(status))
      throw new BadRequestException({ code: 'PAYMENT_ATTEMPT_FILTER_STATUS_INVALID' });
    const limit = input.limit === undefined ? 25 : Number(input.limit);
    const offset = input.offset === undefined ? 0 : Number(input.offset);
    if (
      !Number.isSafeInteger(limit) ||
      limit < 1 ||
      limit > 100 ||
      !Number.isSafeInteger(offset) ||
      offset < 0 ||
      offset > 1_000_000
    ) {
      throw new BadRequestException({ code: 'PAYMENT_ATTEMPT_FILTER_PAGINATION_INVALID' });
    }
    const search = q === null ? null : '%' + q.replace(/[\\%_]/g, (value) => '\\' + value) + '%';
    const joins = [
      'FROM payment_attempts attempt',
      'INNER JOIN payment_obligations obligation ON obligation.id = attempt.payment_obligation_id',
      'INNER JOIN bookings booking ON booking.id = obligation.booking_id',
      'INNER JOIN departures departure ON departure.id = booking.departure_id',
      'INNER JOIN travel_products product ON product.id = booking.travel_product_id',
      "LEFT JOIN travel_product_revisions revision ON revision.id = product.published_revision_id AND revision.travel_product_id = product.id AND revision.publication_state = 'PUBLISHED'",
    ].join(' ');
    const where = [
      '($1::text IS NULL OR booking.booking_reference ILIKE $1 OR attempt.provider_order_reference ILIKE $1)',
      '($2::text IS NULL OR attempt.status = $2)',
      "($1::text IS NOT NULL OR attempt.status IN ('UNKNOWN', 'SETTLED', 'EXPIRED', 'DENIED', 'EXCEPTION', 'LATE_SUCCESS') " +
        "OR (attempt.status IN ('PENDING', 'FAILED', 'CANCELLED') AND ((attempt.provider_status IS NOT NULL AND attempt.provider_status NOT IN ('MIDTRANS_STATUS_NOT_FOUND', 'MIDTRANS_STATUS_NOT_SELECTED')) OR attempt.provider_transaction_reference IS NOT NULL)) " +
        "OR (attempt.status = 'CREATING' AND attempt.created_at <= clock_timestamp() - INTERVAL '30 seconds'))",
    ].join(' AND ');
    const args = [search, status];
    const [rows, totals] = await Promise.all([
      this.prisma.$queryRawUnsafe<
        Array<{
          id: string;
          booking_reference: string;
          trip_title: string;
          departure_reference: string;
          payment_stage: string;
          amount: string;
          currency: string;
          status: string;
          provider_status: string | null;
          provider_order_reference: string;
          created_at: Date;
          provider_expires_at: Date | null;
        }>
      >(
        [
          'SELECT attempt.id::text AS id, booking.booking_reference,',
          "COALESCE(revision.content_snapshot->'content'->>'title', product.slug) AS trip_title,",
          'departure.departure_reference, attempt.payment_stage, attempt.amount::text AS amount, attempt.currency,',
          'attempt.status, attempt.provider_status, attempt.provider_order_reference, attempt.created_at, attempt.provider_expires_at',
          joins,
          'WHERE ' + where,
          'ORDER BY attempt.created_at DESC, attempt.id DESC LIMIT $3::integer OFFSET $4::integer',
        ].join(' '),
        ...args,
        limit,
        offset,
      ),
      this.prisma.$queryRawUnsafe<Array<{ total: bigint }>>(
        ['SELECT count(*)::bigint AS total', joins, 'WHERE ' + where].join(' '),
        ...args,
      ),
    ]);
    return {
      data: rows.map((row) => ({
        id: row.id,
        bookingReference: row.booking_reference,
        tripTitle: row.trip_title,
        departureReference: row.departure_reference,
        paymentStage: row.payment_stage,
        amount: row.amount,
        currency: row.currency,
        status: row.status,
        providerStatus: row.provider_status,
        providerOrderReference: row.provider_order_reference,
        createdAt: row.created_at,
        providerExpiresAt: row.provider_expires_at,
      })),
      meta: { limit, offset, total: Number(totals[0]?.total ?? 0n) },
    };
  }

  async reconcileAttempt(
    attemptId: string,
    reason: string,
    idempotencyKey: string,
    actorUserId: string,
    context: RequestContext,
  ): Promise<Record<string, unknown>> {
    if (
      !/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(
        attemptId,
      ) ||
      !/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(
        actorUserId,
      )
    ) {
      throw new BadRequestException({ code: 'PAYMENT_RECONCILIATION_REFERENCE_INVALID' });
    }
    if (
      reason.trim().length < 8 ||
      reason.trim().length > 500 ||
      !IDEMPOTENCY_KEY.test(idempotencyKey)
    ) {
      throw new BadRequestException({ code: 'PAYMENT_RECONCILIATION_INPUT_INVALID' });
    }
    const scope = 'admin.payment-attempt.reconcile';
    const requestHash = hash(JSON.stringify({ attemptId, reason: reason.trim() }));
    const references = await this.prisma.$queryRawUnsafe<
      Array<{
        id: string;
        payment_obligation_id: string;
        booking_id: string;
        departure_id: string;
        provider_order_reference: string;
      }>
    >(
      'SELECT attempt.id::text AS id, attempt.payment_obligation_id::text AS payment_obligation_id, ' +
        'obligation.booking_id::text AS booking_id, booking.departure_id::text AS departure_id, ' +
        'attempt.provider_order_reference FROM payment_attempts attempt ' +
        'JOIN payment_obligations obligation ON obligation.id = attempt.payment_obligation_id ' +
        'JOIN bookings booking ON booking.id = obligation.booking_id WHERE attempt.id = $1::uuid LIMIT 1',
      attemptId,
    );
    const reference = references[0];
    if (!reference) throw new NotFoundException({ code: 'PAYMENT_ATTEMPT_NOT_FOUND' });

    const preparation = await this.prisma.$transaction(async (tx) => {
      const scopeKey = scope + ':' + idempotencyKey;
      await tx.$queryRawUnsafe<Array<{ locked: number }>>(
        'SELECT 1::integer AS locked FROM (SELECT pg_advisory_xact_lock(hashtextextended($1, 0))) AS advisory_lock',
        scopeKey,
      );
      const prior = await tx.$queryRawUnsafe<IdempotencyRow[]>(
        'SELECT request_hash, response_reference::text AS response_reference, response_snapshot ' +
          'FROM idempotency_records WHERE scope = $1 AND idempotency_key = $2 FOR UPDATE',
        scope,
        idempotencyKey,
      );
      if (prior[0]) {
        if (prior[0].request_hash !== requestHash || prior[0].response_reference !== attemptId) {
          throw new ConflictException({ code: 'IDEMPOTENCY_KEY_REUSED_WITH_DIFFERENT_REQUEST' });
        }
        const snapshot = snapshotRecord(prior[0].response_snapshot);
        if (snapshot) return { replay: snapshot, orderId: null };
      } else {
        await tx.$queryRawUnsafe(
          'INSERT INTO idempotency_records (scope, idempotency_key, request_hash, response_reference, response_snapshot, expires_at) ' +
            "VALUES ($1, $2, $3, $4::uuid, NULL, clock_timestamp() + INTERVAL '24 hours')",
          scope,
          idempotencyKey,
          requestHash,
          attemptId,
        );
      }

      await tx.$queryRawUnsafe(
        'SELECT id FROM departures WHERE id = $1::uuid FOR UPDATE',
        reference.departure_id,
      );
      await tx.$queryRawUnsafe(
        'SELECT id FROM bookings WHERE id = $1::uuid FOR UPDATE',
        reference.booking_id,
      );
      await tx.$queryRawUnsafe(
        'SELECT id FROM payment_obligations WHERE id = $1::uuid FOR UPDATE',
        reference.payment_obligation_id,
      );
      await tx.$queryRawUnsafe(
        'SELECT id FROM payment_attempts WHERE id = $1::uuid FOR UPDATE',
        attemptId,
      );
      if (!prior[0]) {
        await this.audit.record(tx, {
          actorType: 'HUMAN',
          actorUserId,
          actorReference: null,
          action: 'PAYMENT_ATTEMPT_RECONCILIATION_REQUESTED',
          entityType: 'PAYMENT_ATTEMPT',
          entityId: attemptId,
          outcome: 'SUCCESS',
          requestId: context.requestId,
          sourceIp: context.sourceIp ?? undefined,
          userAgent: context.userAgent ?? undefined,
          metadata: { reason: reason.trim() },
        });
      }
      return { replay: null, orderId: reference.provider_order_reference };
    });
    if (preparation.replay) return preparation.replay;
    if (!preparation.orderId)
      throw new ConflictException({ code: 'PAYMENT_RECONCILIATION_STATE_INVALID' });

    const status = await this.midtrans.getTransactionStatus(preparation.orderId);
    const result = status
      ? await this.applyProviderStatus(status, context.requestId)
      : await this.resolveMissingProviderStatus(attemptId, idempotencyKey, actorUserId, context);
    await this.prisma.$executeRawUnsafe(
      'UPDATE idempotency_records SET response_snapshot = $3::jsonb WHERE scope = $1 AND idempotency_key = $2',
      scope,
      idempotencyKey,
      JSON.stringify(result),
    );
    return result;
  }

  private async resolveMissingProviderStatus(
    attemptId: string,
    idempotencyKey: string,
    actorUserId: string,
    context: RequestContext,
  ): Promise<Record<string, unknown>> {
    return this.prisma.$transaction(async (tx) => {
      await tx.$queryRawUnsafe(
        'SELECT id FROM idempotency_records WHERE scope = $1 AND idempotency_key = $2 FOR UPDATE',
        'admin.payment-attempt.reconcile',
        idempotencyKey,
      );
      const references = await tx.$queryRawUnsafe<
        Array<{
          payment_obligation_id: string;
          booking_id: string;
          departure_id: string;
        }>
      >(
        'SELECT attempt.payment_obligation_id::text AS payment_obligation_id, ' +
          'obligation.booking_id::text AS booking_id, booking.departure_id::text AS departure_id ' +
          'FROM payment_attempts attempt JOIN payment_obligations obligation ON obligation.id = attempt.payment_obligation_id ' +
          'JOIN bookings booking ON booking.id = obligation.booking_id WHERE attempt.id = $1::uuid',
        attemptId,
      );
      const reference = references[0];
      if (!reference) throw new NotFoundException({ code: 'PAYMENT_ATTEMPT_NOT_FOUND' });
      await tx.$queryRawUnsafe(
        'SELECT id FROM departures WHERE id = $1::uuid FOR UPDATE',
        reference.departure_id,
      );
      await tx.$queryRawUnsafe(
        'SELECT id FROM bookings WHERE id = $1::uuid FOR UPDATE',
        reference.booking_id,
      );
      await tx.$queryRawUnsafe(
        'SELECT id FROM payment_obligations WHERE id = $1::uuid FOR UPDATE',
        reference.payment_obligation_id,
      );
      const attempts = await tx.$queryRawUnsafe<
        Array<{
          status: string;
          provider_display_data: Record<string, unknown> | null;
          is_stale_creating: boolean;
        }>
      >(
        "SELECT status, provider_display_data, (created_at <= clock_timestamp() - interval '30 seconds') AS is_stale_creating FROM payment_attempts WHERE id = $1::uuid FOR UPDATE",
        attemptId,
      );
      const attempt = attempts[0];
      if (!attempt) throw new NotFoundException({ code: 'PAYMENT_ATTEMPT_NOT_FOUND' });
      const displayData = { ...(attempt.provider_display_data ?? {}) };
      const snapToken =
        typeof displayData['snapToken'] === 'string' ? displayData['snapToken'] : null;
      const staleCreating = attempt.status === 'CREATING' && attempt.is_stale_creating;
      let status = attempt.status;
      let outcome = 'STATUS_NOT_AVAILABLE';

      if ((attempt.status === 'UNKNOWN' || staleCreating) && !snapToken) {
        status = 'FAILED';
        outcome = 'NO_PROVIDER_TRANSACTION_RETRY_ALLOWED';
        await tx.$queryRawUnsafe(
          "UPDATE payment_attempts SET status = 'FAILED', provider_status = 'MIDTRANS_STATUS_NOT_FOUND', " +
            "provider_display_data = provider_display_data - 'snapToken', updated_at = clock_timestamp() WHERE id = $1::uuid",
          attemptId,
        );
        await tx.$queryRawUnsafe(
          "UPDATE idempotency_records SET response_snapshot = (COALESCE(response_snapshot, '{}'::jsonb) - 'snapToken') || jsonb_build_object('status', 'FAILED') " +
            'WHERE scope = $1 AND response_reference = $2::uuid',
          IDEMPOTENCY_SCOPE,
          attemptId,
        );
      } else if ((attempt.status === 'UNKNOWN' || attempt.status === 'CREATING') && snapToken) {
        status = 'PENDING';
        outcome = 'SNAP_TOKEN_RESTORED';
        await tx.$queryRawUnsafe(
          "UPDATE payment_attempts SET status = 'PENDING', provider_status = 'MIDTRANS_STATUS_NOT_SELECTED', updated_at = clock_timestamp() WHERE id = $1::uuid",
          attemptId,
        );
        await tx.$queryRawUnsafe(
          "UPDATE idempotency_records SET response_snapshot = COALESCE(response_snapshot, '{}'::jsonb) || jsonb_build_object('status', 'PENDING', 'snapToken', $3::text) " +
            'WHERE scope = $1 AND response_reference = $2::uuid',
          IDEMPOTENCY_SCOPE,
          attemptId,
          snapToken,
        );
      }

      await this.audit.record(tx, {
        actorType: 'HUMAN',
        actorUserId,
        actorReference: null,
        action: 'PAYMENT_ATTEMPT_RECONCILIATION_RESULT',
        entityType: 'PAYMENT_ATTEMPT',
        entityId: attemptId,
        outcome: 'SUCCESS',
        requestId: context.requestId,
        sourceIp: context.sourceIp ?? undefined,
        userAgent: context.userAgent ?? undefined,
        metadata: { outcome, status, providerStatus: 'TRANSACTION_NOT_FOUND' },
      });
      return { accepted: true, outcome, paymentAttemptId: attemptId, status };
    });
  }

  async reconcileAttemptFromWorker(
    attemptId: string,
    requestId: string,
  ): Promise<Record<string, unknown>> {
    const references = await this.prisma.$queryRawUnsafe<
      Array<{ provider_order_reference: string }>
    >(
      'SELECT provider_order_reference FROM payment_attempts WHERE id = $1::uuid LIMIT 1',
      attemptId,
    );
    const orderReference = references[0]?.provider_order_reference;
    if (!orderReference) throw new NotFoundException({ code: 'PAYMENT_ATTEMPT_NOT_FOUND' });
    const status = await this.midtrans.getTransactionStatus(orderReference);
    if (!status) return { accepted: true, outcome: 'STATUS_NOT_AVAILABLE' };
    return this.applyProviderStatus(status, requestId);
  }

  async closeUninitiatedBalanceAttemptAtDeadline(
    attemptId: string,
    requestId: string,
  ): Promise<boolean> {
    const references = await this.prisma.$queryRawUnsafe<
      Array<{
        payment_obligation_id: string;
        booking_id: string;
        departure_id: string;
        booking_participant_id: string | null;
        balance_due_at: Date;
      }>
    >(
      'SELECT attempt.payment_obligation_id::text AS payment_obligation_id, obligation.booking_id::text AS booking_id, ' +
        'attempt.booking_participant_id::text AS booking_participant_id, ' +
        'COALESCE(CASE WHEN attempt.booking_participant_id IS NOT NULL THEN ' +
        '(SELECT assignment.departure_id FROM booking_participant_departure_assignments assignment ' +
        'WHERE assignment.booking_participant_id = attempt.booking_participant_id ORDER BY assignment.assignment_sequence DESC LIMIT 1) ' +
        'ELSE (SELECT assignment.departure_id FROM booking_participant_departure_assignments assignment ' +
        "WHERE assignment.booking_id = obligation.booking_id AND assignment.status = 'ACTIVE' ORDER BY assignment.departure_id LIMIT 1) " +
        'END, booking.departure_id)::text AS departure_id, ' +
        'COALESCE(CASE WHEN attempt.booking_participant_id IS NOT NULL THEN ' +
        '(SELECT assignment.balance_due_at FROM booking_participant_departure_assignments assignment ' +
        'WHERE assignment.booking_participant_id = attempt.booking_participant_id ORDER BY assignment.assignment_sequence DESC LIMIT 1) ' +
        'ELSE (SELECT min(assignment.balance_due_at) FROM booking_participant_departure_assignments assignment ' +
        "WHERE assignment.booking_id = obligation.booking_id AND assignment.status = 'ACTIVE') " +
        'END, obligation.balance_due_at) AS balance_due_at ' +
        'FROM payment_attempts attempt JOIN payment_obligations obligation ON obligation.id = attempt.payment_obligation_id ' +
        'JOIN bookings booking ON booking.id = obligation.booking_id ' +
        "WHERE attempt.id = $1::uuid AND attempt.payment_stage = 'BALANCE' " +
        "AND attempt.status = ANY($2::varchar[]) AND (attempt.provider_status IS NULL OR attempt.provider_status IN ('MIDTRANS_STATUS_NOT_SELECTED', 'MIDTRANS_STATUS_NOT_FOUND')) " +
        'AND attempt.provider_transaction_reference IS NULL ' +
        'AND COALESCE(CASE WHEN attempt.booking_participant_id IS NOT NULL THEN ' +
        '(SELECT assignment.balance_due_at FROM booking_participant_departure_assignments assignment ' +
        'WHERE assignment.booking_participant_id = attempt.booking_participant_id ORDER BY assignment.assignment_sequence DESC LIMIT 1) ' +
        'ELSE (SELECT min(assignment.balance_due_at) FROM booking_participant_departure_assignments assignment ' +
        "WHERE assignment.booking_id = obligation.booking_id AND assignment.status = 'ACTIVE') " +
        'END, obligation.balance_due_at) ' +
        'IS NOT NULL AND COALESCE(CASE WHEN attempt.booking_participant_id IS NOT NULL THEN ' +
        '(SELECT assignment.balance_due_at FROM booking_participant_departure_assignments assignment ' +
        'WHERE assignment.booking_participant_id = attempt.booking_participant_id ORDER BY assignment.assignment_sequence DESC LIMIT 1) ' +
        'ELSE (SELECT min(assignment.balance_due_at) FROM booking_participant_departure_assignments assignment ' +
        "WHERE assignment.booking_id = obligation.booking_id AND assignment.status = 'ACTIVE') " +
        'END, obligation.balance_due_at) ' +
        "<= clock_timestamp() - INTERVAL '30 seconds' LIMIT 1",
      attemptId,
      ['CREATING', 'PENDING', 'UNKNOWN'],
    );
    const reference = references[0];
    if (!reference) return false;

    return this.prisma.$transaction(async (tx) => {
      const departures = await tx.$queryRawUnsafe<Array<{ id: string; status: string }>>(
        'SELECT id::text AS id, status FROM departures WHERE id = $1::uuid FOR UPDATE',
        reference.departure_id,
      );
      if (!departures[0] || departures[0].status !== 'PUBLISHED') return false;

      const bookings = await tx.$queryRawUnsafe<
        Array<{ id: string; status: string; departure_id: string }>
      >(
        'SELECT id::text AS id, status, departure_id::text AS departure_id FROM bookings WHERE id = $1::uuid FOR UPDATE',
        reference.booking_id,
      );
      if (!bookings[0] || bookings[0].status !== 'CONFIRMED') return false;
      if (reference.booking_participant_id) {
        const assignments = await tx.$queryRawUnsafe<
          Array<{ id: string; status: string; balance_due_at: Date | null }>
        >(
          'SELECT id::text AS id, status, balance_due_at FROM booking_participant_departure_assignments ' +
            'WHERE booking_participant_id = $1::uuid ORDER BY assignment_sequence DESC LIMIT 1 FOR UPDATE',
          reference.booking_participant_id,
        );
        if (
          !assignments[0] ||
          assignments[0].status !== 'ACTIVE' ||
          !assignments[0].balance_due_at ||
          assignments[0].balance_due_at.getTime() > Date.now() - 30_000
        )
          return false;
      }

      const obligations = await tx.$queryRawUnsafe<Array<{ id: string; is_due: boolean }>>(
        "SELECT id::text AS id, ($2::timestamptz <= clock_timestamp() - INTERVAL '30 seconds') AS is_due " +
          'FROM payment_obligations WHERE id = $1::uuid FOR UPDATE',
        reference.payment_obligation_id,
        reference.balance_due_at,
      );
      if (!obligations[0]?.is_due) return false;

      const attempts = await tx.$queryRawUnsafe<
        Array<{
          id: string;
          payment_stage: string;
          status: string;
          provider_status: string | null;
          provider_transaction_reference: string | null;
        }>
      >(
        'SELECT id::text AS id, payment_stage, status, provider_status, provider_transaction_reference ' +
          'FROM payment_attempts WHERE id = $1::uuid FOR UPDATE',
        attemptId,
      );
      const attempt = attempts[0];
      if (
        !attempt ||
        attempt.payment_stage !== 'BALANCE' ||
        !['CREATING', 'PENDING', 'UNKNOWN'].includes(attempt.status) ||
        (attempt.provider_status !== null &&
          !['MIDTRANS_STATUS_NOT_SELECTED', 'MIDTRANS_STATUS_NOT_FOUND'].includes(
            attempt.provider_status,
          )) ||
        attempt.provider_transaction_reference !== null
      )
        return false;

      const closed = await tx.$queryRawUnsafe<Array<{ id: string }>>(
        "UPDATE payment_attempts SET status = 'CANCELLED', updated_at = clock_timestamp() " +
          "WHERE id = $1::uuid AND status = $2 AND (provider_status IS NULL OR provider_status IN ('MIDTRANS_STATUS_NOT_SELECTED', 'MIDTRANS_STATUS_NOT_FOUND')) " +
          'AND provider_transaction_reference IS NULL RETURNING id::text AS id',
        attemptId,
        attempt.status,
      );
      if (!closed[0]) return false;

      await this.outbox.enqueue(tx, {
        eventType: 'PAYMENT_ATTEMPT_CLOSED_BY_BUSINESS_DEADLINE',
        eventVersion: 1,
        aggregateType: 'PAYMENT_ATTEMPT',
        aggregateId: attemptId,
        deduplicationKey: 'payment-attempt.business-deadline-closed:' + attemptId,
        payload: {
          paymentAttemptId: attemptId,
          paymentObligationId: reference.payment_obligation_id,
          bookingId: reference.booking_id,
          paymentStage: 'BALANCE',
          reason: 'H3_REACHED_WITHOUT_PROVIDER_TRANSACTION',
        },
      });
      await this.audit.record(tx, {
        actorType: 'SYSTEM_WORKER',
        actorReference: 'payment-h3-forfeiture',
        action: 'PAYMENT_ATTEMPT_CLOSED_AT_BALANCE_DEADLINE',
        entityType: 'PAYMENT_ATTEMPT',
        entityId: attemptId,
        outcome: 'SUCCESS',
        requestId,
        reason:
          'Midtrans Get Status returned not found after the H-3 balance deadline and no provider transaction reference exists',
        metadata: {
          bookingId: reference.booking_id,
          paymentObligationId: reference.payment_obligation_id,
          paymentStage: 'BALANCE',
          reason: 'H3_REACHED_WITHOUT_PROVIDER_TRANSACTION',
        },
      });
      return true;
    });
  }

  async getInstructions(bookingReference: string): Promise<Record<string, unknown>> {
    const bookings = await this.prisma.$queryRawUnsafe<
      Array<{
        id: string;
        status: string;
        payment_plan: string;
        amount_due: string;
        currency: string;
        deposit_amount: string | null;
        balance_due_at: Date | null;
        obligation_status: string;
        paid_amount: string;
      }>
    >(
      'SELECT b.id::text AS id, b.status, obligation.payment_plan, obligation.amount_due::text AS amount_due, ' +
        'obligation.currency, obligation.deposit_amount::text AS deposit_amount, obligation.balance_due_at, obligation.status AS obligation_status, ' +
        'COALESCE(SUM(payment_tx.amount), 0)::numeric(14,2)::text AS paid_amount ' +
        'FROM bookings b JOIN payment_obligations obligation ON obligation.booking_id = b.id ' +
        'LEFT JOIN payment_transactions payment_tx ON payment_tx.payment_obligation_id = obligation.id ' +
        'WHERE b.booking_reference = $1 GROUP BY b.id, obligation.id LIMIT 1',
      bookingReference,
    );
    const booking = bookings[0];
    if (!booking) throw new NotFoundException({ code: 'BOOKING_NOT_FOUND' });

    const transactions = await this.prisma.$queryRawUnsafe<
      Array<{ payment_stage: string; booking_participant_id: string | null }>
    >(
      'SELECT payment_stage, booking_participant_id::text AS booking_participant_id FROM payment_transactions ' +
        'WHERE payment_obligation_id = (SELECT id FROM payment_obligations WHERE booking_id = $1::uuid)',
      booking.id,
    );
    const paidStages = new Set(
      transactions
        .filter((item) => item.booking_participant_id === null)
        .map((item) => item.payment_stage),
    );
    let paymentStage: PaymentStage | null = null;
    let amount: string | null = null;
    let balanceDeadlinePassed = false;
    let paymentAttempt: Record<string, unknown> | null = null;
    let balanceParticipants: Array<Record<string, unknown>> = [];
    let departureCohorts: Array<{
      departure_id: string;
      departure_reference: string;
      starts_at: Date;
      participant_count: number;
    }> = [];

    if (
      booking.payment_plan === 'FULL' &&
      !paidStages.has('FULL') &&
      booking.status === 'PENDING_PAYMENT'
    ) {
      paymentStage = 'FULL';
      amount = booking.amount_due;
    } else if (
      booking.payment_plan === 'DEPOSIT_AND_BALANCE' &&
      !paidStages.has('DEPOSIT') &&
      booking.status === 'PENDING_PAYMENT'
    ) {
      paymentStage = 'DEPOSIT';
      amount = booking.deposit_amount;
    }

    if (paymentStage) {
      const attempts = await this.prisma.$queryRawUnsafe<AttemptRow[]>(
        'SELECT id::text AS id, booking_id::text AS booking_id, booking_participant_id::text AS booking_participant_id, ' +
          'payment_stage, amount::text AS amount, currency, status, provider_order_reference, ' +
          'provider_expires_at, provider_display_data, attempt_number FROM payment_attempts ' +
          'WHERE payment_obligation_id = (SELECT id FROM payment_obligations WHERE booking_id = $1::uuid) ' +
          'AND payment_stage = $2 AND booking_participant_id IS NULL ORDER BY attempt_number DESC LIMIT 1',
        booking.id,
        paymentStage,
      );
      const attempt = attempts[0];
      if (attempt) {
        paymentAttempt = {
          id: attempt.id,
          paymentStage: attempt.payment_stage,
          amount: attempt.amount,
          currency: attempt.currency,
          status: attempt.status,
          providerOrderReference: attempt.provider_order_reference,
          providerExpiresAt: attempt.provider_expires_at?.toISOString() ?? null,
          snapToken:
            attempt.status === 'PENDING'
              ? (attempt.provider_display_data?.['snapToken'] ?? null)
              : null,
        };
      }
    } else if (
      booking.payment_plan === 'DEPOSIT_AND_BALANCE' &&
      paidStages.has('DEPOSIT') &&
      booking.status === 'CONFIRMED' &&
      !paidStages.has('BALANCE')
    ) {
      departureCohorts = await this.prisma.$queryRawUnsafe<
        Array<{
          departure_id: string;
          departure_reference: string;
          starts_at: Date;
          participant_count: number;
        }>
      >(
        'SELECT departure.id::text AS departure_id, departure.departure_reference, departure.starts_at, ' +
          'count(*)::integer AS participant_count ' +
          'FROM booking_participants participant ' +
          'JOIN booking_participant_departure_assignments assignment ' +
          'ON assignment.booking_participant_id = participant.id AND assignment.booking_id = participant.booking_id ' +
          "AND assignment.status = 'ACTIVE' " +
          'JOIN capacity_allocation_participants membership ON membership.assignment_id = assignment.id ' +
          "AND membership.booking_id = participant.booking_id AND membership.booking_participant_id = participant.id AND membership.status = 'ACTIVE' " +
          'JOIN capacity_allocations allocation ON allocation.id = membership.capacity_allocation_id ' +
          "AND allocation.booking_id = participant.booking_id AND allocation.departure_id = assignment.departure_id AND allocation.status = 'ACTIVE' " +
          'JOIN departures departure ON departure.id = assignment.departure_id ' +
          "WHERE participant.booking_id = $1::uuid AND participant.status = 'ACTIVE' " +
          'GROUP BY departure.id ORDER BY departure.starts_at, departure.id',
        booking.id,
      );
      if (departureCohorts.length > 0) {
        const shares = await this.allocation.getRemainingActiveParticipantShares(
          this.prisma,
          booking.id,
        );
        const participants = await this.prisma.$queryRawUnsafe<
          Array<{
            id: string;
            participant_reference: string;
            departure_reference: string;
            starts_at: Date;
            balance_due_at: Date | null;
          }>
        >(
          'SELECT participant.id::text AS id, participant.participant_reference, departure.departure_reference, ' +
            'departure.starts_at, assignment.balance_due_at ' +
            'FROM booking_participants participant ' +
            'JOIN booking_participant_departure_assignments assignment ' +
            'ON assignment.booking_participant_id = participant.id AND assignment.booking_id = participant.booking_id ' +
            "AND assignment.status = 'ACTIVE' " +
            'JOIN capacity_allocation_participants membership ON membership.assignment_id = assignment.id ' +
            "AND membership.booking_id = participant.booking_id AND membership.booking_participant_id = participant.id AND membership.status = 'ACTIVE' " +
            'JOIN capacity_allocations allocation ON allocation.id = membership.capacity_allocation_id ' +
            "AND allocation.booking_id = participant.booking_id AND allocation.departure_id = assignment.departure_id AND allocation.status = 'ACTIVE' " +
            'JOIN departures departure ON departure.id = assignment.departure_id ' +
            "WHERE participant.booking_id = $1::uuid AND participant.status = 'ACTIVE' " +
            'ORDER BY departure.starts_at, participant.participant_reference',
          booking.id,
        );
        const attempts = await this.prisma.$queryRawUnsafe<AttemptRow[]>(
          'SELECT id::text AS id, booking_id::text AS booking_id, booking_participant_id::text AS booking_participant_id, ' +
            'payment_stage, amount::text AS amount, currency, status, provider_order_reference, ' +
            'provider_expires_at, provider_display_data, attempt_number FROM payment_attempts ' +
            'WHERE payment_obligation_id = (SELECT id FROM payment_obligations WHERE booking_id = $1::uuid) ' +
            "AND payment_stage = 'BALANCE' AND booking_participant_id IS NOT NULL " +
            'ORDER BY attempt_number DESC, created_at DESC',
          booking.id,
        );
        const latestAttempt = new Map<string, AttemptRow>();
        for (const attempt of attempts) {
          if (
            attempt.booking_participant_id &&
            !latestAttempt.has(attempt.booking_participant_id)
          ) {
            latestAttempt.set(attempt.booking_participant_id, attempt);
          }
        }
        const remainingByParticipant = new Map(
          shares.map((share) => [share.participantId, share.amountMinor]),
        );
        balanceParticipants = participants.flatMap((participant) => {
          const remaining = remainingByParticipant.get(participant.id) ?? 0n;
          if (remaining <= 0n) return [];
          const attempt = latestAttempt.get(participant.id);
          return [
            {
              participantReference: participant.participant_reference,
              departureReference: participant.departure_reference,
              departureStartsAt: participant.starts_at.toISOString(),
              balanceDueAt: participant.balance_due_at?.toISOString() ?? null,
              deadlinePassed:
                !participant.balance_due_at || participant.balance_due_at.getTime() <= Date.now(),
              remainingAmount: minorUnitsToMoney(remaining),
              paymentAttempt: attempt
                ? {
                    id: attempt.id,
                    paymentStage: attempt.payment_stage,
                    amount: attempt.amount,
                    currency: attempt.currency,
                    status: attempt.status,
                    providerOrderReference: attempt.provider_order_reference,
                    providerExpiresAt: attempt.provider_expires_at?.toISOString() ?? null,
                    snapToken:
                      attempt.status === 'PENDING'
                        ? (attempt.provider_display_data?.['snapToken'] ?? null)
                        : null,
                  }
                : null,
            },
          ];
        });
        balanceDeadlinePassed =
          balanceParticipants.length > 0 &&
          balanceParticipants.every((item) => item['deadlinePassed'] === true);
      }
      if (departureCohorts.length <= 1) {
        const deadlines = await this.prisma.$queryRawUnsafe<Array<{ balance_due_at: Date | null }>>(
          'SELECT min(assignment.balance_due_at) AS balance_due_at FROM booking_participant_departure_assignments assignment ' +
            "JOIN capacity_allocation_participants membership ON membership.assignment_id = assignment.id AND membership.status = 'ACTIVE' " +
            "JOIN capacity_allocations allocation ON allocation.id = membership.capacity_allocation_id AND allocation.status = 'ACTIVE' " +
            "WHERE assignment.booking_id = $1::uuid AND assignment.status = 'ACTIVE'",
          booking.id,
        );
        const balanceDueAt = deadlines[0]?.balance_due_at ?? booking.balance_due_at;
        if (!balanceDueAt || balanceDueAt.getTime() <= Date.now()) {
          balanceDeadlinePassed = true;
        } else {
          const remainingAmount = await this.allocation.calculateBalanceAmount(
            this.prisma,
            booking.id,
          );
          if (moneyToMinorUnits(remainingAmount) > 0n) {
            paymentStage = 'BALANCE';
            amount = remainingAmount;
            const attempts = await this.prisma.$queryRawUnsafe<AttemptRow[]>(
              'SELECT id::text AS id, booking_id::text AS booking_id, booking_participant_id::text AS booking_participant_id, ' +
                'payment_stage, amount::text AS amount, currency, status, provider_order_reference, ' +
                'provider_expires_at, provider_display_data, attempt_number FROM payment_attempts ' +
                'WHERE payment_obligation_id = (SELECT id FROM payment_obligations WHERE booking_id = $1::uuid) ' +
                "AND payment_stage = 'BALANCE' AND booking_participant_id IS NULL ORDER BY attempt_number DESC LIMIT 1",
              booking.id,
            );
            const attempt = attempts[0];
            if (attempt) {
              paymentAttempt = {
                id: attempt.id,
                paymentStage: attempt.payment_stage,
                amount: attempt.amount,
                currency: attempt.currency,
                status: attempt.status,
                providerOrderReference: attempt.provider_order_reference,
                providerExpiresAt: attempt.provider_expires_at?.toISOString() ?? null,
                snapToken:
                  attempt.status === 'PENDING'
                    ? (attempt.provider_display_data?.['snapToken'] ?? null)
                    : null,
              };
            }
          }
        }
      }
    }

    return {
      bookingStatus: booking.status,
      paymentPlan: booking.payment_plan,
      paymentStatus: booking.obligation_status,
      paidAmount: booking.paid_amount,
      amountDue: booking.amount_due,
      currency: booking.currency,
      balanceDueAt: booking.balance_due_at?.toISOString() ?? null,
      balanceDeadlinePassed,
      departureCohorts: departureCohorts.map((cohort) => ({
        departureId: cohort.departure_id,
        departureReference: cohort.departure_reference,
        startsAt: cohort.starts_at.toISOString(),
        participantCount: cohort.participant_count,
      })),
      balanceParticipants,
      paymentStage,
      amount,
      paymentAttempt,
    };
  }

  async handleNotification(
    notification: MidtransNotification,
    requestId: string,
    sourceIp: string | null = null,
  ): Promise<Record<string, unknown>> {
    if (!this.midtrans.verifyNotificationSignature(notification)) {
      await this.prisma.$transaction((tx) =>
        this.audit.record(tx, {
          actorType: 'SYSTEM_WORKER',
          actorReference: 'midtrans-webhook-verification',
          action: 'MIDTRANS_NOTIFICATION_SIGNATURE_REJECTED',
          entityType: 'SECURITY_EVENT',
          entityId: randomUUID(),
          outcome: 'DENIED',
          requestId,
          sourceIp: sourceIp ?? undefined,
          metadata: { reason: 'SIGNATURE_OR_MERCHANT_INVALID' },
        }),
      );
      throw new UnauthorizedException({ code: 'MIDTRANS_NOTIFICATION_SIGNATURE_INVALID' });
    }
    const orderId = typeof notification.order_id === 'string' ? notification.order_id : '';
    if (!orderId) throw new BadRequestException({ code: 'MIDTRANS_NOTIFICATION_ORDER_ID_INVALID' });
    const status = await this.midtrans.getTransactionStatus(orderId);
    if (!status) return { accepted: true, outcome: 'STATUS_NOT_AVAILABLE' };
    return this.applyProviderStatus(status, requestId);
  }

  private async applyProviderStatus(
    status: MidtransTransactionStatus,
    requestId: string,
  ): Promise<Record<string, unknown>> {
    if (
      !status.order_id ||
      !status.transaction_id ||
      !status.transaction_status ||
      !status.status_code
    ) {
      throw new BadGatewayException({ code: 'MIDTRANS_STATUS_RESPONSE_INVALID' });
    }
    const eventReference = hash(
      status.order_id +
        ':' +
        status.transaction_id +
        ':' +
        status.transaction_status +
        ':' +
        status.status_code,
    );
    const requestHash = hash(
      JSON.stringify({
        orderId: status.order_id,
        transactionId: status.transaction_id,
        transactionStatus: status.transaction_status,
        statusCode: status.status_code,
        grossAmount: status.gross_amount,
        currency: status.currency ?? null,
        fraudStatus: status.fraud_status ?? null,
        transactionTime: status.transaction_time ?? null,
        settlementTime: status.settlement_time ?? null,
        expiryTime: status.expiry_time ?? null,
      }),
    );
    const providerTransactionAt = this.providerDate(status.transaction_time);
    const providerReceivedAt = this.providerDate(status.settlement_time) ?? providerTransactionAt;
    const providerExpiresAt = this.providerDate(status.expiry_time);

    return this.prisma.$transaction(async (tx) => {
      await tx.$queryRawUnsafe<Array<{ locked: number }>>(
        'SELECT 1::integer AS locked FROM (SELECT pg_advisory_xact_lock(hashtextextended($1, 0))) AS advisory_lock',
        'midtrans.notification:' + eventReference,
      );
      const contexts = await tx.$queryRawUnsafe<
        Array<{
          id: string;
          payment_obligation_id: string;
          booking_id: string;
          booking_participant_id: string | null;
          departure_id: string;
          balance_due_at: Date | null;
        }>
      >(
        'SELECT attempt.id::text AS id, attempt.payment_obligation_id::text AS payment_obligation_id, ' +
          'obligation.booking_id::text AS booking_id, attempt.booking_participant_id::text AS booking_participant_id, ' +
          'COALESCE(CASE WHEN attempt.booking_participant_id IS NOT NULL THEN ' +
          '(SELECT assignment.departure_id FROM booking_participant_departure_assignments assignment ' +
          'WHERE assignment.booking_participant_id = attempt.booking_participant_id ORDER BY assignment.assignment_sequence DESC LIMIT 1) ' +
          'ELSE (SELECT assignment.departure_id FROM booking_participant_departure_assignments assignment ' +
          "WHERE assignment.booking_id = obligation.booking_id AND assignment.status = 'ACTIVE' ORDER BY assignment.departure_id LIMIT 1) " +
          'END, booking.departure_id)::text AS departure_id, ' +
          'COALESCE(CASE WHEN attempt.booking_participant_id IS NOT NULL THEN ' +
          '(SELECT assignment.balance_due_at FROM booking_participant_departure_assignments assignment ' +
          'WHERE assignment.booking_participant_id = attempt.booking_participant_id ORDER BY assignment.assignment_sequence DESC LIMIT 1) ' +
          'ELSE (SELECT min(assignment.balance_due_at) FROM booking_participant_departure_assignments assignment ' +
          "WHERE assignment.booking_id = obligation.booking_id AND assignment.status = 'ACTIVE') " +
          'END, obligation.balance_due_at) AS balance_due_at ' +
          'FROM payment_attempts attempt JOIN payment_obligations obligation ON obligation.id = attempt.payment_obligation_id ' +
          'JOIN bookings booking ON booking.id = obligation.booking_id ' +
          'WHERE attempt.provider_order_reference = $1 LIMIT 1',
        status.order_id,
      );
      const context = contexts[0];
      if (!context) throw new NotFoundException({ code: 'PAYMENT_ATTEMPT_NOT_FOUND' });

      const priorEvents = await tx.$queryRawUnsafe<IdempotencyRow[]>(
        'SELECT request_hash, response_reference::text AS response_reference, response_snapshot ' +
          'FROM idempotency_records WHERE scope = $1 AND idempotency_key = $2 FOR UPDATE',
        'midtrans.notification',
        eventReference,
      );
      if (priorEvents[0]) {
        if (priorEvents[0].request_hash !== requestHash) {
          throw new ConflictException({ code: 'MIDTRANS_EVENT_IDEMPOTENCY_CONFLICT' });
        }
        return {
          accepted: true,
          duplicate: true,
          outcome: snapshotRecord(priorEvents[0].response_snapshot)?.['outcome'] ?? 'DUPLICATE',
        };
      }
      await tx.$queryRawUnsafe(
        'INSERT INTO idempotency_records (scope, idempotency_key, request_hash, response_reference, response_snapshot, expires_at) ' +
          'VALUES ($1, $2, $3, $4::uuid, NULL, NULL)',
        'midtrans.notification',
        eventReference,
        requestHash,
        context.id,
      );

      await tx.$queryRawUnsafe(
        'SELECT id FROM departures WHERE id = $1::uuid FOR UPDATE',
        context.departure_id,
      );
      const bookings = await tx.$queryRawUnsafe<
        Array<{ id: string; status: string; departure_id: string }>
      >(
        'SELECT id::text AS id, status, departure_id::text AS departure_id FROM bookings WHERE id = $1::uuid FOR UPDATE',
        context.booking_id,
      );
      const booking = bookings[0];
      let participantStatus: string | null = null;
      if (context.booking_participant_id) {
        const participants = await tx.$queryRawUnsafe<Array<{ status: string }>>(
          'SELECT status FROM booking_participants WHERE id = $1::uuid AND booking_id = $2::uuid FOR UPDATE',
          context.booking_participant_id,
          context.booking_id,
        );
        participantStatus = participants[0]?.status ?? null;
      }
      const obligations = await tx.$queryRawUnsafe<
        Array<{ id: string; amount_due: string; status: string; balance_due_at: Date | null }>
      >(
        'SELECT id::text AS id, amount_due::text AS amount_due, status, balance_due_at FROM payment_obligations WHERE id = $1::uuid FOR UPDATE',
        context.payment_obligation_id,
      );
      const obligation = obligations[0];
      await tx.$queryRawUnsafe<Array<{ locked: number }>>(
        'SELECT 1::integer AS locked FROM (SELECT pg_advisory_xact_lock(hashtextextended($1, 0))) AS advisory_lock',
        'midtrans.provider-transaction:' + status.transaction_id,
      );
      const attempts = await tx.$queryRawUnsafe<
        Array<{
          id: string;
          payment_stage: PaymentStage;
          amount: string;
          currency: string;
          status: string;
          provider_transaction_reference: string | null;
          provider_display_data: Record<string, unknown> | null;
          provider_expires_at: Date | null;
          booking_participant_id: string | null;
        }>
      >(
        'SELECT id::text AS id, booking_id::text AS booking_id, booking_participant_id::text AS booking_participant_id, ' +
          'payment_stage, amount::text AS amount, currency, status, provider_transaction_reference, provider_display_data, provider_expires_at ' +
          'FROM payment_attempts WHERE id = $1::uuid FOR UPDATE',
        context.id,
      );
      const attempt = attempts[0];
      if (!booking || !obligation || !attempt)
        throw new NotFoundException({ code: 'PAYMENT_ATTEMPT_NOT_FOUND' });
      const providerReferenceOwners = await tx.$queryRawUnsafe<Array<{ id: string }>>(
        'SELECT id::text AS id FROM payment_attempts WHERE provider_transaction_reference = $1 AND id <> $2::uuid FOR UPDATE',
        status.transaction_id,
        attempt.id,
      );
      const providerReferenceCollision = providerReferenceOwners.length > 0;
      const providerTransactionReference = providerReferenceCollision
        ? attempt.provider_transaction_reference
        : status.transaction_id;

      const receivedAmount = this.safeProviderAmount(status.gross_amount);
      if (!receivedAmount || moneyToMinorUnits(receivedAmount) <= 0n) {
        throw new BadGatewayException({ code: 'MIDTRANS_GROSS_AMOUNT_INVALID' });
      }
      const amountMatches =
        receivedAmount !== null &&
        moneyToMinorUnits(receivedAmount) === moneyToMinorUnits(attempt.amount);
      const currencyMatches = status.currency === attempt.currency;
      const isSuccessful =
        status.status_code === '200' &&
        (status.transaction_status === 'settlement' ||
          (status.transaction_status === 'capture' && status.fraud_status === 'accept'));
      const isProviderReversal = [
        'refund',
        'partial_refund',
        'chargeback',
        'partial_chargeback',
      ].includes(status.transaction_status);

      let outcome = 'STATUS_UPDATED';
      let nextStatus = 'UNKNOWN';
      const displayData = { ...(attempt.provider_display_data ?? {}) };
      if (status.payment_type) displayData['paymentType'] = status.payment_type;
      displayData['transactionStatus'] = status.transaction_status;
      if (providerExpiresAt) displayData['providerExpiresAt'] = providerExpiresAt.toISOString();

      if (isSuccessful) {
        if (!providerReceivedAt || !providerTransactionAt)
          throw new BadGatewayException({ code: 'MIDTRANS_PROVIDER_TIME_INVALID' });
        const verifiedProviderExpiry = attempt.provider_expires_at ?? providerExpiresAt;
        if (providerReferenceCollision) {
          await this.createPaymentException(tx, {
            context,
            attempt,
            status,
            eventReference,
            requestHash,
            providerOccurredAt: providerReceivedAt,
            receivedAmount,
            exceptionCode: 'DUPLICATE_PROVIDER_TRANSACTION_REFERENCE',
          });
          nextStatus = 'EXCEPTION';
          outcome = 'PAYMENT_EXCEPTION_OPENED';
        } else if (!amountMatches || !currencyMatches) {
          await this.createPaymentException(tx, {
            context,
            attempt,
            status,
            eventReference,
            requestHash,
            providerOccurredAt: providerReceivedAt,
            receivedAmount,
            exceptionCode: 'PAYMENT_AMOUNT_OR_CURRENCY_MISMATCH',
          });
          nextStatus = 'EXCEPTION';
          outcome = 'PAYMENT_EXCEPTION_OPENED';
        } else if (
          attempt.payment_stage === 'BALANCE' &&
          (!context.balance_due_at ||
            !isPaymentReceivedBeforeJakartaDeadline(providerReceivedAt, context.balance_due_at))
        ) {
          await this.createPaymentException(tx, {
            context,
            attempt,
            status,
            eventReference,
            requestHash,
            providerOccurredAt: providerReceivedAt,
            receivedAmount,
            exceptionCode: context.balance_due_at
              ? 'BALANCE_PAYMENT_AFTER_BUSINESS_DEADLINE'
              : 'PAYMENT_BALANCE_DEADLINE_UNCONFIGURED',
          });
          nextStatus = 'LATE_SUCCESS';
          outcome = 'PAYMENT_EXCEPTION_OPENED';
        } else if (
          verifiedProviderExpiry &&
          providerTransactionAt.getTime() > verifiedProviderExpiry.getTime()
        ) {
          await this.createPaymentException(tx, {
            context,
            attempt,
            status,
            eventReference,
            requestHash,
            providerOccurredAt: providerReceivedAt,
            receivedAmount,
            exceptionCode: 'PAYMENT_RECEIVED_AFTER_PROVIDER_EXPIRY',
          });
          nextStatus = 'LATE_SUCCESS';
          outcome = 'PAYMENT_EXCEPTION_OPENED';
          if (booking.status === 'PENDING_PAYMENT' && attempt.payment_stage !== 'BALANCE') {
            await tx.$queryRawUnsafe(
              "UPDATE bookings SET status = 'EXPIRED', updated_at = clock_timestamp() WHERE id = $1::uuid AND status = 'PENDING_PAYMENT'",
              booking.id,
            );
            await tx.$queryRawUnsafe(
              'INSERT INTO booking_status_history (booking_id, from_status, to_status, reason, changed_by_user_id) ' +
                "VALUES ($1::uuid, 'PENDING_PAYMENT', 'EXPIRED', 'MIDTRANS_PAYMENT_AFTER_PROVIDER_EXPIRY', NULL)",
              booking.id,
            );
            await this.capacity.release(tx, {
              departureId: booking.departure_id,
              bookingId: booking.id,
              allocationSequence: 1,
            });
            await this.outbox.enqueue(tx, {
              eventType: 'BOOKING_EXPIRED',
              eventVersion: 1,
              aggregateType: 'BOOKING',
              aggregateId: booking.id,
              deduplicationKey: 'booking.expired:' + booking.id,
              payload: {
                bookingId: booking.id,
                paymentAttemptId: attempt.id,
                reason: 'MIDTRANS_PAYMENT_AFTER_PROVIDER_EXPIRY',
              },
            });
          }
        } else if (booking.status !== 'PENDING_PAYMENT' && booking.status !== 'CONFIRMED') {
          await this.createPaymentException(tx, {
            context,
            attempt,
            status,
            eventReference,
            requestHash,
            providerOccurredAt: providerReceivedAt,
            receivedAmount: receivedAmount!,
            exceptionCode: 'BOOKING_TERMINAL_PAYMENT_RECEIVED',
          });
          nextStatus = 'LATE_SUCCESS';
          outcome = 'PAYMENT_EXCEPTION_OPENED';
        } else if (
          (attempt.payment_stage === 'BALANCE' && booking.status !== 'CONFIRMED') ||
          (attempt.payment_stage !== 'BALANCE' && booking.status !== 'PENDING_PAYMENT') ||
          ['FAILED', 'EXPIRED', 'CANCELLED', 'DENIED', 'EXCEPTION', 'LATE_SUCCESS'].includes(
            attempt.status,
          )
        ) {
          await this.createPaymentException(tx, {
            context,
            attempt,
            status,
            eventReference,
            requestHash,
            providerOccurredAt: providerReceivedAt,
            receivedAmount: receivedAmount!,
            exceptionCode: 'PAYMENT_ATTEMPT_TERMINAL_SUCCESS',
          });
          nextStatus = 'EXCEPTION';
          outcome = 'PAYMENT_EXCEPTION_OPENED';
        } else {
          const stageTransactions = await tx.$queryRawUnsafe<
            Array<{ id: string; payment_attempt_id: string | null }>
          >(
            'SELECT id::text AS id, payment_attempt_id::text AS payment_attempt_id FROM payment_transactions ' +
              'WHERE payment_obligation_id = $1::uuid AND payment_stage = $2 ' +
              'AND booking_participant_id IS NOT DISTINCT FROM $3::uuid FOR UPDATE',
            obligation.id,
            attempt.payment_stage,
            attempt.booking_participant_id,
          );
          if (stageTransactions[0]?.payment_attempt_id === attempt.id) {
            nextStatus = 'SETTLED';
            outcome = 'ALREADY_SETTLED';
          } else if (stageTransactions.length > 0) {
            await this.createPaymentException(tx, {
              context,
              attempt,
              status,
              eventReference,
              requestHash,
              providerOccurredAt: providerReceivedAt,
              receivedAmount: receivedAmount!,
              exceptionCode: 'DUPLICATE_STAGE_PAYMENT',
            });
            nextStatus = 'EXCEPTION';
            outcome = 'PAYMENT_EXCEPTION_OPENED';
          } else if (attempt.booking_participant_id !== null && participantStatus !== 'ACTIVE') {
            await this.createPaymentException(tx, {
              context,
              attempt,
              status,
              eventReference,
              requestHash,
              providerOccurredAt: providerReceivedAt,
              receivedAmount: receivedAmount!,
              exceptionCode: 'PAYMENT_FOR_NON_ACTIVE_PARTICIPANT',
            });
            nextStatus = 'EXCEPTION';
            outcome = 'PAYMENT_EXCEPTION_OPENED';
          } else {
            const transactions = await tx.$queryRawUnsafe<Array<{ id: string }>>(
              'INSERT INTO payment_transactions (transaction_reference, payment_obligation_id, booking_id, booking_participant_id, payment_attempt_id, ' +
                'payment_stage, amount, currency, provider_reference, received_at, recorded_by_user_id) ' +
                'VALUES ($1, $2::uuid, $3::uuid, $4::uuid, $5::uuid, $6, $7::numeric, $8, $9, $10::timestamptz, NULL) RETURNING id::text AS id',
              'PAY-' + randomUUID().replace(/-/g, '').slice(0, 28),
              obligation.id,
              booking.id,
              attempt.booking_participant_id,
              attempt.id,
              attempt.payment_stage,
              attempt.amount,
              attempt.currency,
              status.transaction_id,
              providerReceivedAt,
            );
            const paymentTransactionId = transactions[0]?.id;
            if (!paymentTransactionId)
              throw new ConflictException({ code: 'PAYMENT_TRANSACTION_CREATE_FAILED' });
            await this.allocation.allocate(tx, {
              paymentTransactionId,
              bookingId: booking.id,
              paymentStage: attempt.payment_stage,
              ...(attempt.booking_participant_id !== null
                ? { participantId: attempt.booking_participant_id }
                : {}),
              amount: attempt.amount,
              currency: attempt.currency,
            });
            nextStatus = 'SETTLED';
            outcome = 'PAYMENT_TRANSACTION_RECOGNIZED';
            displayData['transactionStatus'] = status.transaction_status;
            await tx.$queryRawUnsafe(
              "UPDATE payment_attempts SET status = 'SETTLED', provider_status = $2, provider_transaction_reference = $3, " +
                'provider_transaction_at = $4::timestamptz, provider_expires_at = $5::timestamptz, ' +
                'provider_display_data = $6::jsonb, updated_at = clock_timestamp() WHERE id = $1::uuid',
              attempt.id,
              status.transaction_status,
              status.transaction_id,
              providerTransactionAt,
              providerExpiresAt,
              JSON.stringify(displayData),
            );
            const paidRows = await tx.$queryRawUnsafe<Array<{ paid_amount: string }>>(
              'SELECT COALESCE(SUM(amount), 0)::numeric(14,2)::text AS paid_amount FROM payment_transactions WHERE payment_obligation_id = $1::uuid',
              obligation.id,
            );
            const paidAmount = moneyToMinorUnits(paidRows[0]?.paid_amount ?? '0.00');
            const totalDue = moneyToMinorUnits(obligation.amount_due);
            const obligationStatus =
              paidAmount >= totalDue ? 'PAID' : paidAmount > 0n ? 'PARTIALLY_PAID' : 'UNPAID';
            await tx.$queryRawUnsafe(
              'UPDATE payment_obligations SET status = $2 WHERE id = $1::uuid',
              obligation.id,
              obligationStatus,
            );

            if (booking.status === 'PENDING_PAYMENT' && attempt.payment_stage !== 'BALANCE') {
              await tx.$queryRawUnsafe(
                "UPDATE bookings SET status = 'CONFIRMED', confirmed_at = $2::timestamptz, updated_at = clock_timestamp() " +
                  "WHERE id = $1::uuid AND status = 'PENDING_PAYMENT'",
                booking.id,
                providerReceivedAt,
              );
              await tx.$queryRawUnsafe(
                'INSERT INTO booking_status_history (booking_id, from_status, to_status, reason, changed_by_user_id) ' +
                  "VALUES ($1::uuid, 'PENDING_PAYMENT', 'CONFIRMED', 'MIDTRANS_PAYMENT_VERIFIED', NULL)",
                booking.id,
              );
              await this.outbox.enqueue(tx, {
                eventType: 'BOOKING_CONFIRMED',
                eventVersion: 1,
                aggregateType: 'BOOKING',
                aggregateId: booking.id,
                deduplicationKey: 'booking.confirmed:' + booking.id,
                payload: {
                  bookingId: booking.id,
                  paymentTransactionId,
                  paymentAttemptId: attempt.id,
                  paymentStage: attempt.payment_stage,
                },
              });
            }
            await this.outbox.enqueue(tx, {
              eventType: 'PAYMENT_TRANSACTION_RECOGNIZED',
              eventVersion: 1,
              aggregateType: 'PAYMENT_TRANSACTION',
              aggregateId: paymentTransactionId,
              deduplicationKey: 'payment-transaction.recognized:' + paymentTransactionId,
              payload: {
                bookingId: booking.id,
                paymentObligationId: obligation.id,
                paymentAttemptId: attempt.id,
                paymentTransactionId,
                paymentStage: attempt.payment_stage,
                amount: attempt.amount,
                currency: attempt.currency,
              },
            });
          }
        }
      } else if (providerReferenceCollision) {
        nextStatus = 'UNKNOWN';
        outcome = 'PROVIDER_TRANSACTION_REFERENCE_COLLISION';
      } else if (isProviderReversal) {
        if (attempt.status === 'SETTLED' && providerReceivedAt) {
          await this.createPaymentException(tx, {
            context,
            attempt,
            status,
            eventReference,
            requestHash,
            providerOccurredAt: providerReceivedAt,
            receivedAmount,
            exceptionCode: 'MIDTRANS_PROVIDER_REVERSAL_REQUIRES_RECONCILIATION',
          });
          nextStatus = 'SETTLED';
          outcome = 'PAYMENT_REVERSAL_EXCEPTION_OPENED';
        } else {
          nextStatus = 'UNKNOWN';
          outcome = 'UNEXPECTED_PROVIDER_REVERSAL';
        }
      } else if (status.transaction_status === 'capture' && status.fraud_status === 'challenge') {
        nextStatus = 'PENDING';
        outcome = 'FRAUD_CHALLENGE_REQUIRES_REVIEW';
      } else if (status.transaction_status === 'capture' && status.fraud_status === 'deny') {
        nextStatus = 'DENIED';
        outcome = 'FRAUD_CHALLENGE_DENIED';
      } else if (
        status.transaction_status === 'pending' ||
        status.transaction_status === 'authorize'
      ) {
        nextStatus = 'PENDING';
      } else if (status.transaction_status === 'expire') {
        nextStatus = 'EXPIRED';
        if (booking.status === 'PENDING_PAYMENT' && attempt.payment_stage !== 'BALANCE') {
          const existing = await tx.$queryRawUnsafe<Array<{ id: string }>>(
            'SELECT id::text AS id FROM payment_transactions WHERE payment_obligation_id = $1::uuid LIMIT 1 FOR UPDATE',
            obligation.id,
          );
          if (existing.length === 0) {
            await tx.$queryRawUnsafe(
              "UPDATE bookings SET status = 'EXPIRED', updated_at = clock_timestamp() WHERE id = $1::uuid AND status = 'PENDING_PAYMENT'",
              booking.id,
            );
            await tx.$queryRawUnsafe(
              'INSERT INTO booking_status_history (booking_id, from_status, to_status, reason, changed_by_user_id) ' +
                "VALUES ($1::uuid, 'PENDING_PAYMENT', 'EXPIRED', 'MIDTRANS_PAYMENT_EXPIRED', NULL)",
              booking.id,
            );
            await this.capacity.release(tx, {
              departureId: booking.departure_id,
              bookingId: booking.id,
              allocationSequence: 1,
            });
            await this.outbox.enqueue(tx, {
              eventType: 'BOOKING_EXPIRED',
              eventVersion: 1,
              aggregateType: 'BOOKING',
              aggregateId: booking.id,
              deduplicationKey: 'booking.expired:' + booking.id,
              payload: {
                bookingId: booking.id,
                paymentAttemptId: attempt.id,
                reason: 'MIDTRANS_PAYMENT_EXPIRED',
              },
            });
          }
        }
      } else if (status.transaction_status === 'cancel') {
        nextStatus = 'CANCELLED';
      } else if (status.transaction_status === 'deny') {
        nextStatus = 'DENIED';
      } else if (status.transaction_status === 'failure') {
        nextStatus = 'FAILED';
      }

      if (
        [
          'SETTLED',
          'EXPIRED',
          'CANCELLED',
          'DENIED',
          'FAILED',
          'EXCEPTION',
          'LATE_SUCCESS',
        ].includes(attempt.status) &&
        !isSuccessful
      ) {
        nextStatus = attempt.status;
        if (outcome === 'STATUS_UPDATED') {
          outcome =
            attempt.status === 'SETTLED' ? 'ALREADY_SETTLED' : 'TERMINAL_ATTEMPT_STATE_PRESERVED';
        }
      } else if (
        nextStatus !== 'SETTLED' &&
        nextStatus !== 'EXCEPTION' &&
        nextStatus !== 'LATE_SUCCESS'
      ) {
        await tx.$queryRawUnsafe(
          'UPDATE payment_attempts SET status = $2, provider_status = $3, provider_transaction_reference = $4, ' +
            'provider_transaction_at = $5::timestamptz, provider_expires_at = $6::timestamptz, ' +
            'provider_display_data = $7::jsonb, updated_at = clock_timestamp() WHERE id = $1::uuid',
          attempt.id,
          nextStatus,
          status.transaction_status,
          providerTransactionReference,
          providerTransactionAt,
          providerExpiresAt,
          JSON.stringify(displayData),
        );
      } else if (nextStatus === 'EXCEPTION' || nextStatus === 'LATE_SUCCESS') {
        await tx.$queryRawUnsafe(
          'UPDATE payment_attempts SET status = $2, provider_status = $3, provider_transaction_reference = $4, ' +
            'provider_transaction_at = $5::timestamptz, provider_expires_at = $6::timestamptz, ' +
            'provider_display_data = $7::jsonb, updated_at = clock_timestamp() WHERE id = $1::uuid',
          attempt.id,
          nextStatus,
          status.transaction_status,
          status.transaction_id,
          providerTransactionAt,
          providerExpiresAt,
          JSON.stringify(displayData),
        );
      }

      if (
        [
          'SETTLED',
          'EXPIRED',
          'CANCELLED',
          'DENIED',
          'FAILED',
          'EXCEPTION',
          'LATE_SUCCESS',
        ].includes(nextStatus)
      ) {
        delete displayData['snapToken'];
        await tx.$queryRawUnsafe(
          'UPDATE payment_attempts SET provider_display_data = $2::jsonb WHERE id = $1::uuid',
          attempt.id,
          JSON.stringify(displayData),
        );
        await tx.$queryRawUnsafe(
          "UPDATE idempotency_records SET response_snapshot = response_snapshot - 'snapToken' " +
            'WHERE scope = $1 AND response_reference = $2::uuid',
          IDEMPOTENCY_SCOPE,
          attempt.id,
        );
      }
      const response = {
        accepted: true,
        duplicate: false,
        outcome,
        paymentAttemptId: attempt.id,
        status: nextStatus,
      };
      await tx.$queryRawUnsafe(
        'UPDATE idempotency_records SET response_snapshot = $3::jsonb WHERE scope = $1 AND idempotency_key = $2',
        'midtrans.notification',
        eventReference,
        JSON.stringify(response),
      );
      await this.audit.record(tx, {
        actorType: 'PROVIDER',
        actorReference: 'MIDTRANS',
        action: 'MIDTRANS_NOTIFICATION_RECONCILED',
        entityType: 'PAYMENT_ATTEMPT',
        entityId: attempt.id,
        outcome: 'SUCCESS',
        requestId,
        metadata: {
          providerOrderReference: status.order_id,
          providerTransactionReference: status.transaction_id,
          providerStatus: status.transaction_status,
          paymentStage: attempt.payment_stage,
          paymentAttemptStatus: nextStatus,
          outcome,
        },
      });
      return response;
    });
  }

  private async createPaymentException(
    tx: PaymentTx,
    input: {
      context: {
        id: string;
        payment_obligation_id: string;
        booking_id: string;
        departure_id: string;
      };
      attempt: { id: string; payment_stage: PaymentStage; amount: string; currency: string };
      status: MidtransTransactionStatus;
      eventReference: string;
      requestHash: string;
      providerOccurredAt: Date;
      receivedAmount: string;
      exceptionCode: string;
    },
  ): Promise<void> {
    await tx.$queryRawUnsafe(
      'INSERT INTO payment_exceptions (booking_id, payment_obligation_id, payment_attempt_id, provider_code, ' +
        'provider_reference, provider_event_reference, payment_stage, expected_amount, received_amount, currency, ' +
        'provider_occurred_at, exception_code, status, source_payload_hash) ' +
        "VALUES ($1::uuid, $2::uuid, $3::uuid, 'MIDTRANS', $4, $5, $6, $7::numeric, $8::numeric, $9, $10::timestamptz, $11, 'OPEN', $12) " +
        'ON CONFLICT (provider_code, provider_event_reference) DO NOTHING',
      input.context.booking_id,
      input.context.payment_obligation_id,
      input.attempt.id,
      input.status.transaction_id,
      input.eventReference,
      input.attempt.payment_stage,
      input.attempt.amount,
      input.receivedAmount,
      input.attempt.currency,
      input.providerOccurredAt,
      input.exceptionCode,
      input.requestHash,
    );
  }

  private exceptionCode(error: unknown): string | null {
    if (!(error instanceof HttpException)) return null;
    const response = error.getResponse();
    if (!response || typeof response !== 'object' || Array.isArray(response)) return null;
    const code = (response as Record<string, unknown>)['code'];
    return typeof code === 'string' ? code : null;
  }

  private providerDate(value: string | undefined): Date | null {
    if (!value) return null;
    const normalized = /^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}$/.test(value)
      ? value.replace(' ', 'T') + '+07:00'
      : value;
    const date = new Date(normalized);
    return Number.isFinite(date.getTime()) ? date : null;
  }

  private safeProviderAmount(value: string): string | null {
    try {
      return minorUnitsToMoney(moneyToMinorUnits(value));
    } catch {
      return null;
    }
  }
}
