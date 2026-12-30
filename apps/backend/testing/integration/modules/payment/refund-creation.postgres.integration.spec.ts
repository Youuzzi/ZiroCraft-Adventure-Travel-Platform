import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { PrismaService } from '@zirocraft/database';
import { AuditService } from '../../../../src/modules/identity-access/audit/audit.service.js';
import { OutboxService } from '../../../../src/modules/outbox/outbox.service.js';
import { RefundCreationService } from '../../../../src/modules/payment/refund-creation.service.js';
import { RefundDecisionService } from '../../../../src/modules/payment/refund-decision.service.js';
import { RefundPayoutService } from '../../../../src/modules/payment/refund-payout.service.js';

const enabled = Boolean(process.env.DATABASE_URL);
const ids = {
  actor: randomUUID(),
  booker: randomUUID(),
  product: randomUUID(),
  departure: randomUUID(),
  activeDeparture: randomUUID(),
  booking: randomUUID(),
  participant: randomUUID(),
  secondParticipant: randomUUID(),
  assignment: randomUUID(),
  activeAssignment: randomUUID(),
  secondParticipantAssignment: randomUUID(),
  rescheduleRequest: randomUUID(),
  obligation: randomUUID(),
  dpTransaction: randomUUID(),
  balanceTransaction: randomUUID(),
  policy: randomUUID(),
  cancellationRequest: randomUUID(),
  secondCancellationRequest: randomUUID(),
  pendingCancellationRequest: randomUUID(),
};
const reference = (prefix: string) => prefix + '-' + ids.booking.replaceAll('-', '').slice(0, 12);
const idempotencyKeys = [
  'refund-fifo-concurrency-001',
  'refund-fifo-concurrency-002',
  'refund-fifo-concurrency-003',
];
const payoutIdempotencyKeys = [
  'refund-payout-create-integration-001',
  'refund-payout-create-integration-002',
  'refund-payout-unknown-integration-01',
  'refund-payout-retry-integration-001',
  'refund-payout-retry-integration-002',
  'refund-payout-failed-integration-001',
];

describe.skipIf(!enabled)('Refund creation PostgreSQL integration/concurrency', () => {
  const db = enabled ? new PrismaService() : (undefined as unknown as PrismaService);
  const audit = new AuditService();
  const outbox = new OutboxService();
  const service = new RefundCreationService(db, audit, outbox);
  const decisionService = new RefundDecisionService(db, audit, outbox);
  const payoutService = new RefundPayoutService(
    db,
    audit,
    outbox,
    {} as never,
    {} as never,
  );

  beforeAll(async () => {
    await db.$connect();
    await db.$transaction(async (tx) => {
      await tx.$executeRawUnsafe("SET LOCAL session_replication_role = 'replica'");
      await tx.$executeRawUnsafe(
        'INSERT INTO users (id, email, normalized_email, display_name, password_hash, status) ' +
          "VALUES ($1::uuid, $2, $2, 'Refund Integration Actor', 'fixture-password-hash', 'ACTIVE')",
        ids.actor,
        'refund-fixture-' + ids.actor + '@example.invalid',
      );
      await tx.$executeRawUnsafe(
        'INSERT INTO bookers (id, full_name, email, phone) VALUES ($1::uuid, $2, $3, $4)',
        ids.booker,
        'Refund Fixture Booker',
        'refund-booker-' + ids.booker + '@example.invalid',
        '+628123456789',
      );
      await tx.$executeRawUnsafe(
        'INSERT INTO travel_products (id, slug, participation_type, status) VALUES ($1::uuid, $2, $3, $4)',
        ids.product,
        'refund-fixture-' + ids.product,
        'OPEN_TRIP',
        'DRAFT',
      );
      await tx.$executeRawUnsafe(
        'INSERT INTO departures (id, departure_reference, travel_product_id, price_package_id, starts_at, ends_at, booking_opens_at, booking_closes_at, status, capacity_unit, capacity_total, capacity_allocated) ' +
          "VALUES ($1::uuid, $2, $3::uuid, NULL, '2027-01-20T02:00:00Z', '2027-01-21T02:00:00Z', '2026-12-01T00:00:00Z', '2027-01-19T00:00:00Z', 'PUBLISHED', 'PARTICIPANT', 10, 0), " +
          "($4::uuid, $5, $3::uuid, NULL, '2027-01-25T02:00:00Z', '2027-01-26T02:00:00Z', '2026-12-01T00:00:00Z', '2027-01-24T00:00:00Z', 'PUBLISHED', 'PARTICIPANT', 10, 1)",
        ids.departure,
        reference('REFUND-ORIGINAL-DEP'),
        ids.product,
        ids.activeDeparture,
        reference('REFUND-ACTIVE-DEP'),
      );
      await tx.$executeRawUnsafe(
        'INSERT INTO bookings (id, booking_reference, booker_id, travel_product_id, departure_id, price_package_id, meeting_point_id, status, participation_type_snapshot, participant_count, currency, grand_total, checkout_intake_version, data_attested_by_booker, data_attested_at, attestation_text_version, confirmed_at) ' +
          "VALUES ($1::uuid, $2, $3::uuid, $4::uuid, $5::uuid, $6::uuid, $7::uuid, 'CONFIRMED', 'OPEN_TRIP', 2, 'IDR', 2000000.00, 0, FALSE, NULL, NULL, '2026-12-01T00:00:00Z')",
        ids.booking,
        reference('NUN-B'),
        ids.booker,
        ids.product,
        ids.departure,
        randomUUID(),
        randomUUID(),
      );
      await tx.$executeRawUnsafe(
        "INSERT INTO booking_participants (id, participant_reference, booking_id, full_name, status) VALUES ($1::uuid, $2, $3::uuid, 'Refund Fixture Participant One', 'CANCELLED'), ($4::uuid, $5, $3::uuid, 'Refund Fixture Participant Two', 'CANCELLED')",
        ids.participant,
        reference('NUN-P'),
        ids.booking,
        ids.secondParticipant,
        reference('NUN-P-2'),
      );
      await tx.$executeRawUnsafe(
        'INSERT INTO booking_reschedule_requests (id, booking_id, request_reference, scope_type, channel, request_received_at, requester_verified_at, target_departure_id, status, reason, created_by_user_id, approved_by_user_id, approval_reason, approved_at) ' +
          "VALUES ($1::uuid, $2::uuid, $3, 'PARTICIPANTS', 'WHATSAPP', '2027-01-15T02:00:00Z', '2027-01-15T02:01:00Z', $4::uuid, 'EXECUTED', 'Fixture reschedule for active departure validation', $5::uuid, $5::uuid, 'Approved fixture reschedule for active departure.', NOW())",
        ids.rescheduleRequest,
        ids.booking,
        reference('RESCHED'),
        ids.activeDeparture,
        ids.actor,
      );
      await tx.$executeRawUnsafe(
        'INSERT INTO booking_participant_departure_assignments (id, booking_id, booking_participant_id, departure_id, assignment_sequence, status, assigned_at, released_at) ' +
          "VALUES ($1::uuid, $2::uuid, $3::uuid, $4::uuid, 1, 'RELEASED', '2026-12-01T00:00:00Z', '2027-01-15T02:00:00Z')",
        ids.assignment,
        ids.booking,
        ids.participant,
        ids.departure,
      );
      await tx.$executeRawUnsafe(
        'INSERT INTO booking_participant_departure_assignments (id, booking_id, booking_participant_id, departure_id, assignment_sequence, status, reschedule_request_id, assigned_at) ' +
          "VALUES ($1::uuid, $2::uuid, $3::uuid, $4::uuid, 2, 'ACTIVE', $5::uuid, '2027-01-15T02:00:00Z')",
        ids.activeAssignment,
        ids.booking,
        ids.participant,
        ids.activeDeparture,
        ids.rescheduleRequest,
      );
      await tx.$executeRawUnsafe(
        'INSERT INTO booking_participant_departure_assignments (id, booking_id, booking_participant_id, departure_id, assignment_sequence, status, assigned_at) ' +
          "VALUES ($1::uuid, $2::uuid, $3::uuid, $4::uuid, 1, 'ACTIVE', '2026-12-01T00:00:00Z')",
        ids.secondParticipantAssignment,
        ids.booking,
        ids.secondParticipant,
        ids.departure,
      );
      await tx.$executeRawUnsafe(
        'INSERT INTO payment_obligations (id, booking_id, obligation_code, currency, amount_due, payment_plan, deposit_amount, balance_due_at, status) ' +
          "VALUES ($1::uuid, $2::uuid, $3, 'IDR', 2000000.00, 'DEPOSIT_AND_BALANCE', 1000000.00, '2027-01-17T02:00:00Z', 'PAID')",
        ids.obligation,
        ids.booking,
        reference('OBL'),
      );
      await tx.$executeRawUnsafe(
        'INSERT INTO payment_transactions (id, transaction_reference, payment_obligation_id, booking_id, payment_stage, amount, currency, received_at) ' +
          "VALUES ($1::uuid, $2, $3::uuid, $4::uuid, 'DEPOSIT', 1000000.00, 'IDR', '2026-12-01T03:00:00Z'), " +
          "($5::uuid, $6, $3::uuid, $4::uuid, 'BALANCE', 1000000.00, 'IDR', '2026-12-10T03:00:00Z')",
        ids.dpTransaction,
        reference('PT-DP'),
        ids.obligation,
        ids.booking,
        ids.balanceTransaction,
        reference('PT-BAL'),
      );
      await tx.$executeRawUnsafe(
        'INSERT INTO refund_policies (id, code, name, version, status, effective_from) ' +
          "VALUES ($1::uuid, 'NUN-REFUND-TEST', 'NUN Refund Test', 1, 'ACTIVE', '2026-01-01T00:00:00Z')",
        ids.policy,
      );
      await tx.$executeRawUnsafe(
        'INSERT INTO booking_refund_policy_snapshots (booking_id, refund_policy_id, policy_code_snapshot, policy_version_snapshot, rules_snapshot, captured_at) ' +
          "VALUES ($1::uuid, $2::uuid, 'NUN-REFUND-TEST', 1, $3::jsonb, NOW())",
        ids.booking,
        ids.policy,
        JSON.stringify([
          {
            min_days_before_departure: 14,
            max_days_before_departure: null,
            refund_percentage: '100.0000',
            fixed_deduction: '0.00',
            sort_order: 1,
          },
          {
            min_days_before_departure: 7,
            max_days_before_departure: 13,
            refund_percentage: '50.0000',
            fixed_deduction: '0.00',
            sort_order: 2,
          },
          {
            min_days_before_departure: 0,
            max_days_before_departure: 6,
            refund_percentage: '0.0000',
            fixed_deduction: '0.00',
            sort_order: 3,
          },
        ]),
      );
      await tx.$executeRawUnsafe(
        'INSERT INTO booking_cancellation_requests (id, booking_id, scope_type, participant_id, requested_by_type, reason, status, requested_at, reviewed_by_user_id, reviewed_at, decision_reason, policy_evaluation_snapshot) ' +
          "VALUES ($1::uuid, $2::uuid, 'PARTICIPANT', $3::uuid, 'CUSTOMER', 'Customer cancellation fixture', 'APPROVED', '2027-01-10T02:00:00Z', $4::uuid, '2027-01-10T03:00:00Z', 'Approved integration fixture.', $5::jsonb)",
        ids.cancellationRequest,
        ids.booking,
        ids.participant,
        ids.actor,
        JSON.stringify({ version: 1, state: 'APPROVED', decision: 'APPROVED' }),
      );
      await tx.$executeRawUnsafe(
        'INSERT INTO booking_cancellation_requests (id, booking_id, scope_type, participant_id, requested_by_type, reason, status, requested_at, reviewed_by_user_id, reviewed_at, decision_reason, policy_evaluation_snapshot) ' +
          "VALUES ($1::uuid, $2::uuid, 'PARTICIPANT', $3::uuid, 'CUSTOMER', 'Second participant cancellation fixture', 'APPROVED', '2027-01-10T02:00:00Z', $4::uuid, '2027-01-10T03:00:00Z', 'Approved second participant fixture.', $5::jsonb)",
        ids.secondCancellationRequest,
        ids.booking,
        ids.secondParticipant,
        ids.actor,
        JSON.stringify({ version: 1, state: 'APPROVED', decision: 'APPROVED' }),
      );
      await tx.$executeRawUnsafe(
        'INSERT INTO booking_cancellation_requests (id, booking_id, scope_type, participant_id, requested_by_type, reason, status, requested_at, policy_evaluation_snapshot) ' +
          "VALUES ($1::uuid, $2::uuid, 'PARTICIPANT', $3::uuid, 'CUSTOMER', 'Pending cancellation guard fixture', 'SUBMITTED', '2027-01-10T02:00:00Z', $4::jsonb)",
        ids.pendingCancellationRequest,
        ids.booking,
        ids.participant,
        JSON.stringify({ version: 1, state: 'PENDING_REVIEW' }),
      );
      await tx.$executeRawUnsafe("SET LOCAL session_replication_role = 'origin'");
      await tx.$executeRawUnsafe(
        'INSERT INTO payment_transaction_participant_allocations (payment_transaction_id, booking_id, booking_participant_id, payment_stage, allocated_amount, currency, allocation_algorithm, allocation_version) ' +
          "VALUES ($1::uuid, $2::uuid, $3::uuid, 'DEPOSIT', 500000.00, 'IDR', 'LARGEST_REMAINDER', 1), " +
          "($1::uuid, $2::uuid, $4::uuid, 'DEPOSIT', 500000.00, 'IDR', 'LARGEST_REMAINDER', 1), " +
          "($5::uuid, $2::uuid, $3::uuid, 'BALANCE', 500000.00, 'IDR', 'LARGEST_REMAINDER', 1), " +
          "($5::uuid, $2::uuid, $4::uuid, 'BALANCE', 500000.00, 'IDR', 'LARGEST_REMAINDER', 1)",
        ids.dpTransaction,
        ids.booking,
        ids.participant,
        ids.secondParticipant,
        ids.balanceTransaction,
      );
      await tx.$executeRawUnsafe('SET CONSTRAINTS ALL IMMEDIATE');
    });
  });

  afterAll(async () => {
    await db.$transaction(async (tx) => {
      await tx.$executeRawUnsafe("SET LOCAL session_replication_role = 'replica'");
      await tx.$executeRawUnsafe(
        'DELETE FROM audit_events WHERE entity_id IN (SELECT attempt.id FROM refund_payout_attempts attempt JOIN refunds refund ON refund.id = attempt.refund_id WHERE refund.booking_id = $1::uuid)',
        ids.booking,
      );
      await tx.$executeRawUnsafe(
        'DELETE FROM refund_payout_attempts WHERE refund_id IN (SELECT id FROM refunds WHERE booking_id = $1::uuid)',
        ids.booking,
      );
      await tx.$executeRawUnsafe(
        'DELETE FROM refund_payment_transaction_sources WHERE refund_id IN (SELECT id FROM refunds WHERE booking_id = $1::uuid)',
        ids.booking,
      );
      await tx.$executeRawUnsafe(
        'DELETE FROM refund_policy_calculation_snapshots WHERE booking_id = $1::uuid',
        ids.booking,
      );
      await tx.$executeRawUnsafe(
        'DELETE FROM audit_events WHERE entity_id IN (SELECT id FROM refunds WHERE booking_id = $1::uuid)',
        ids.booking,
      );
      await tx.$executeRawUnsafe(
        'DELETE FROM outbox_messages WHERE aggregate_id IN (SELECT id FROM refunds WHERE booking_id = $1::uuid)',
        ids.booking,
      );
      await tx.$executeRawUnsafe(
        "DELETE FROM idempotency_records WHERE scope = 'payment.refund.create' AND idempotency_key = ANY($1::varchar[])",
        idempotencyKeys,
      );
      await tx.$executeRawUnsafe(
        "DELETE FROM idempotency_records WHERE scope = 'payment.refund.decision' AND idempotency_key = 'refund-decision-integration-001'",
      );
      await tx.$executeRawUnsafe(
        "DELETE FROM idempotency_records WHERE scope IN ('payment.refund.payout.create', 'payment.refund.payout.unknown', 'payment.refund.payout.complete') AND idempotency_key = ANY($1::varchar[])",
        payoutIdempotencyKeys,
      );
      await tx.$executeRawUnsafe('DELETE FROM refunds WHERE booking_id = $1::uuid', ids.booking);
      await tx.$executeRawUnsafe(
        'DELETE FROM payment_transaction_participant_allocations WHERE booking_id = $1::uuid',
        ids.booking,
      );
      await tx.$executeRawUnsafe(
        'DELETE FROM payment_transactions WHERE booking_id = $1::uuid',
        ids.booking,
      );
      await tx.$executeRawUnsafe(
        'DELETE FROM booking_cancellation_requests WHERE booking_id = $1::uuid',
        ids.booking,
      );
      await tx.$executeRawUnsafe(
        'DELETE FROM booking_refund_policy_snapshots WHERE booking_id = $1::uuid',
        ids.booking,
      );
      await tx.$executeRawUnsafe(
        'DELETE FROM booking_participant_departure_assignments WHERE booking_id = $1::uuid',
        ids.booking,
      );
      await tx.$executeRawUnsafe(
        'DELETE FROM booking_reschedule_requests WHERE booking_id = $1::uuid',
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
      await tx.$executeRawUnsafe('DELETE FROM refund_policies WHERE id = $1::uuid', ids.policy);
      await tx.$executeRawUnsafe('DELETE FROM departures WHERE id = ANY($1::uuid[])', [
        ids.departure,
        ids.activeDeparture,
      ]);
      await tx.$executeRawUnsafe('DELETE FROM travel_products WHERE id = $1::uuid', ids.product);
      await tx.$executeRawUnsafe('DELETE FROM bookers WHERE id = $1::uuid', ids.booker);
      await tx.$executeRawUnsafe('DELETE FROM users WHERE id = $1::uuid', ids.actor);
    });
    await db.$disconnect();
  });

  it('uses the Departure effective at cancellation receipt despite a later reschedule, and serializes FIFO reservations', async () => {
    const body = {
      participantReference: reference('NUN-P'),
      bookingCancellationRequestId: ids.cancellationRequest,
      reason: 'Customer requested cancellation through official WhatsApp.',
    };
    const results = await Promise.allSettled([
      service.createParticipantRefund(ids.booking, body, idempotencyKeys[0], ids.actor, {
        requestId: 'refund-integration-1',
      }),
      service.createParticipantRefund(ids.booking, body, idempotencyKeys[1], ids.actor, {
        requestId: 'refund-integration-2',
      }),
    ]);
    const rejectedReasons = results
      .filter((item): item is PromiseRejectedResult => item.status === 'rejected')
      .map((item) =>
        item.reason instanceof Error
          ? `${item.reason.name}: ${item.reason.message}`
          : String(item.reason),
      );
    expect(
      results.filter((item) => item.status === 'fulfilled'),
      `Refund concurrency failures: ${rejectedReasons.join(' | ')}`,
    ).toHaveLength(1);
    expect(results.filter((item) => item.status === 'rejected')).toHaveLength(1);

    const refunds = await db.$queryRawUnsafe<
      Array<{ id: string; status: string; requested_amount: string }>
    >(
      'SELECT id::text AS id, status, requested_amount::text AS requested_amount FROM refunds WHERE booking_id = $1::uuid AND booking_participant_id = $2::uuid',
      ids.booking,
      ids.participant,
    );
    expect(refunds).toHaveLength(1);
    expect(refunds[0]).toMatchObject({ status: 'REQUESTED', requested_amount: '500000.00' });

    const sources = await db.$queryRawUnsafe<
      Array<{ transaction_reference: string; source_amount: string }>
    >(
      'SELECT pt.transaction_reference, source.source_amount::text AS source_amount ' +
        'FROM refund_payment_transaction_sources source JOIN payment_transactions pt ON pt.id = source.payment_transaction_id ' +
        'WHERE source.refund_id = $1::uuid ORDER BY pt.received_at, pt.id',
      refunds[0]!.id,
    );
    expect(sources).toEqual([
      { transaction_reference: reference('PT-DP'), source_amount: '500000.00' },
    ]);

    const snapshots = await db.$queryRawUnsafe<
      Array<{
        policy_timezone: string;
        days_before_departure: number;
        refund_percentage: string;
        paid_share_amount: string;
        eligible_amount: string;
        departure_id: string;
      }>
    >(
      'SELECT policy_timezone, days_before_departure, refund_percentage::text AS refund_percentage, ' +
        'paid_share_amount::text AS paid_share_amount, eligible_amount::text AS eligible_amount, departure_id::text AS departure_id ' +
        'FROM refund_policy_calculation_snapshots WHERE booking_id = $1::uuid AND booking_participant_id = $2::uuid',
      ids.booking,
      ids.participant,
    );
    expect(snapshots[0]).toMatchObject({
      policy_timezone: 'Asia/Jakarta',
      days_before_departure: 10,
      refund_percentage: '50.0000',
      paid_share_amount: '1000000.00',
      eligible_amount: '500000.00',
      departure_id: ids.departure,
    });

    const decision = await decisionService.decide(
      refunds[0]!.id,
      { decision: 'APPROVED', decisionReason: 'Policy and participant payment snapshot verified.' },
      'refund-decision-integration-001',
      ids.actor,
      { requestId: 'refund-decision-integration' },
    );
    expect(decision).toMatchObject({
      status: 'APPROVED',
      requestedAmount: '500000.00',
      approvedAmount: '500000.00',
    });
    const approvedRows = await db.$queryRawUnsafe<
      Array<{ status: string; approved_amount: string }>
    >(
      'SELECT status, approved_amount::text AS approved_amount FROM refunds WHERE id = $1::uuid',
      refunds[0]!.id,
    );
    expect(approvedRows[0]).toMatchObject({ status: 'APPROVED', approved_amount: '500000.00' });

    const secondRefund = await service.createParticipantRefund(
      ids.booking,
      {
        participantReference: reference('NUN-P-2'),
        bookingCancellationRequestId: ids.secondCancellationRequest,
        reason: 'Second participant requested cancellation through official WhatsApp.',
      },
      idempotencyKeys[2]!,
      ids.actor,
      { requestId: 'refund-integration-second-participant' },
    );
    expect(secondRefund).toMatchObject({
      status: 'REQUESTED',
      requestedAmount: '500000',
    });
    const secondSources = await db.$queryRawUnsafe<
      Array<{ transaction_reference: string; source_amount: string }>
    >(
      'SELECT pt.transaction_reference, source.source_amount::text AS source_amount ' +
        'FROM refund_payment_transaction_sources source JOIN payment_transactions pt ON pt.id = source.payment_transaction_id ' +
        'WHERE source.refund_id = $1::uuid ORDER BY pt.received_at, pt.id',
      secondRefund.refundId,
    );
    expect(secondSources).toEqual([
      { transaction_reference: reference('PT-DP'), source_amount: '500000.00' },
    ]);
    const secondSnapshot = await db.$queryRawUnsafe<
      Array<{ paid_share_amount: string; eligible_amount: string; departure_id: string }>
    >(
      'SELECT paid_share_amount::text AS paid_share_amount, eligible_amount::text AS eligible_amount, departure_id::text AS departure_id ' +
        'FROM refund_policy_calculation_snapshots WHERE booking_id = $1::uuid AND booking_participant_id = $2::uuid',
      ids.booking,
      ids.secondParticipant,
    );
    expect(secondSnapshot[0]).toMatchObject({
      paid_share_amount: '1000000.00',
      eligible_amount: '500000.00',
      departure_id: ids.departure,
    });
  });

  it('serializes concurrent payout creation, replays idempotently, and gates UNKNOWN retry until verified failure', async () => {
    const refunds = await db.$queryRawUnsafe<Array<{ id: string }>>(
      'SELECT id::text AS id FROM refunds WHERE booking_id = $1::uuid AND booking_participant_id = $2::uuid',
      ids.booking,
      ids.participant,
    );
    expect(refunds).toHaveLength(1);
    const refundId = refunds[0]!.id;
    const createInput = {
      intendedAmount: '500000',
      externalReference: 'BANK-REFUND-INTEGRATION-001',
    };
    const results = await Promise.allSettled(
      payoutIdempotencyKeys.slice(0, 2).map((key) =>
        payoutService.createAttempt(
          refundId,
          createInput,
          key,
          ids.actor,
          { requestId: 'refund-payout-concurrency-integration' },
        ),
      ),
    );
    const successful = results.flatMap((result, index) =>
      result.status === 'fulfilled' ? [{ value: result.value, index }] : [],
    );
    expect(successful).toHaveLength(1);
    expect(results.filter((result) => result.status === 'rejected')).toHaveLength(1);
    const created = successful[0]!.value as {
      refundId: string;
      attemptId: string;
      attemptNumber: number;
      status: string;
      intendedAmount: string;
      currency: string;
      externalReference: string;
      attemptedAt: string;
    };
    const winningKey = payoutIdempotencyKeys[successful[0]!.index]!;
    const replay = await payoutService.createAttempt(
      refundId,
      createInput,
      winningKey,
      ids.actor,
      { requestId: 'refund-payout-idempotency-replay' },
    );
    expect(replay).toEqual(created);
    const attemptRows = await db.$queryRawUnsafe<
      Array<{ attempt_number: number; status: string; intended_amount: string }>
    >(
      'SELECT attempt_number, status, intended_amount::text AS intended_amount FROM refund_payout_attempts WHERE refund_id = $1::uuid',
      refundId,
    );
    expect(attemptRows).toEqual([
      { attempt_number: 1, status: 'PENDING', intended_amount: '500000.00' },
    ]);

    const unknown = await payoutService.markUnknown(
      refundId,
      created.attemptId,
      { reason: 'Bank transfer status cannot yet be confirmed.' },
      payoutIdempotencyKeys[2]!,
      ids.actor,
      { requestId: 'refund-payout-mark-unknown-integration' },
    );
    expect(unknown).toMatchObject({ status: 'UNKNOWN', attemptId: created.attemptId });
    await expect(
      payoutService.createAttempt(
        refundId,
        { ...createInput, externalReference: 'BANK-REFUND-RETRY-BLOCKED' },
        payoutIdempotencyKeys[3]!,
        ids.actor,
        { requestId: 'refund-payout-unknown-retry-blocked' },
      ),
    ).rejects.toMatchObject({ response: { code: 'REFUND_NOT_READY_FOR_PAYOUT' } });
    await expect(
      payoutService.completeAttempt(
        refundId,
        created.attemptId,
        {
          decision: 'FAILED',
          failureCode: 'BANK_NOT_SENT',
          failureReason: 'Bank confirmed that the transfer was not sent.',
        },
        payoutIdempotencyKeys[5]!,
        ids.actor,
        { requestId: 'refund-payout-unknown-failure-unverified' },
      ),
    ).rejects.toMatchObject({
      response: { code: 'REFUND_PAYOUT_UNKNOWN_REQUIRES_EXTERNAL_VERIFICATION' },
    });
    const failed = await payoutService.completeAttempt(
      refundId,
      created.attemptId,
      {
        decision: 'FAILED',
        failureCode: 'BANK_NOT_SENT',
        failureReason: 'Bank confirmed that the transfer was not sent.',
        verificationReference: 'BANK-VERIFY-REFUND-001',
      },
      payoutIdempotencyKeys[5]!,
      ids.actor,
      { requestId: 'refund-payout-unknown-failure-verified' },
    );
    expect(failed).toMatchObject({ status: 'FAILED', retryAllowed: true });
    const refundStatus = await db.$queryRawUnsafe<Array<{ status: string }>>(
      'SELECT status FROM refunds WHERE id = $1::uuid',
      refundId,
    );
    expect(refundStatus[0]?.status).toBe('APPROVED');
    const retry = await payoutService.createAttempt(
      refundId,
      { ...createInput, externalReference: 'BANK-REFUND-RETRY-002' },
      payoutIdempotencyKeys[4]!,
      ids.actor,
      { requestId: 'refund-payout-retry-after-failed' },
    );
    expect(retry).toMatchObject({ attemptNumber: 2, status: 'PENDING', intendedAmount: '500000' });
  });

  it('rejects direct Refund insertion for a cancellation request that is still pending', async () => {
    const refunds = await db.$queryRawUnsafe<Array<{ id: string }>>(
      'SELECT id::text AS id FROM refunds WHERE booking_id = $1::uuid AND booking_participant_id = $2::uuid',
      ids.booking,
      ids.participant,
    );
    expect(refunds).toHaveLength(1);
    await expect(
      db.$executeRawUnsafe(
        'INSERT INTO refunds (id, booking_id, booking_participant_id, payment_obligation_id, refund_policy_snapshot_id, ' +
          'booking_cancellation_request_id, requested_by_type, requested_by_user_id, requested_amount, currency, reason, status, requested_at) ' +
          "SELECT $1::uuid, $2::uuid, $3::uuid, $4::uuid, snapshot.id, $5::uuid, 'ADMIN', $6::uuid, 1.00, 'IDR', " +
          "'Direct insert must not bypass cancellation approval.', 'REQUESTED', clock_timestamp() " +
          'FROM refund_policy_calculation_snapshots snapshot ' +
          'WHERE snapshot.booking_id = $2::uuid AND snapshot.booking_participant_id = $3::uuid LIMIT 1',
        randomUUID(),
        ids.booking,
        ids.participant,
        ids.obligation,
        ids.pendingCancellationRequest,
        ids.actor,
      ),
    ).rejects.toThrow(/refund requires approved customer cancellation and cancelled participant/i);
  });

  it('blocks direct Refund approval status updates while allowing a rejection decision', async () => {
    const refunds = await db.$queryRawUnsafe<Array<{ id: string }>>(
      'SELECT id::text AS id FROM refunds WHERE booking_id = $1::uuid AND booking_participant_id = $2::uuid',
      ids.booking,
      ids.participant,
    );
    expect(refunds).toHaveLength(1);
    const refundId = refunds[0]!.id;
    await db.$transaction(async (tx) => {
      await tx.$executeRawUnsafe("SET LOCAL session_replication_role = 'replica'");
      await tx.$executeRawUnsafe(
        'DELETE FROM booking_cancellation_requests WHERE id = $1::uuid',
        ids.pendingCancellationRequest,
      );
      await tx.$executeRawUnsafe(
        "UPDATE booking_cancellation_requests SET status = 'SUBMITTED', reviewed_by_user_id = NULL, reviewed_at = NULL, decision_reason = NULL WHERE id = $1::uuid",
        ids.cancellationRequest,
      );
      await tx.$executeRawUnsafe(
        "UPDATE refunds SET status = 'REQUESTED', approved_amount = NULL, decided_by_user_id = NULL, decided_at = NULL, decision_reason = NULL WHERE id = $1::uuid",
        refundId,
      );
    });
    await expect(
      db.$executeRawUnsafe(
        "UPDATE refunds SET status = 'APPROVED', approved_amount = requested_amount, " +
          "decided_by_user_id = $2::uuid, decided_at = clock_timestamp(), decision_reason = 'Direct approval bypass attempt.' " +
          'WHERE id = $1::uuid',
        refundId,
        ids.actor,
      ),
    ).rejects.toThrow(/refund requires approved customer cancellation and cancelled participant/i);
    const rejected = await db.$executeRawUnsafe(
      "UPDATE refunds SET status = 'REJECTED', approved_amount = NULL, decided_by_user_id = $2::uuid, " +
        "decided_at = clock_timestamp(), decision_reason = 'Rejected while cancellation approval is pending.' " +
        "WHERE id = $1::uuid AND status = 'REQUESTED'",
      refundId,
      ids.actor,
    );
    expect(rejected).toBe(1);
  });
});
