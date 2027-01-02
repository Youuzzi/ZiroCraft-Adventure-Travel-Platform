import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { createHash, randomUUID } from 'node:crypto';
import type { PrismaService } from '@zirocraft/database';
import type { AuditRequestContext } from '../../common/request-context.js';
import { AuditService } from '../identity-access/audit/audit.service.js';
import { OutboxService } from '../outbox/outbox.service.js';
import { allocateRefundSourcesFifo } from '../refund/source-allocation.js';
import { moneyToMinorUnits } from '../refund/calculation.js';
import {
  h3PaymentDeadlineJakarta,
  isRescheduleTargetAtOrWithinH3,
} from '../booking/calendar-policy.js';
import { PaymentAllocationService } from '../payment/allocation.service.js';
import { CapacityAllocationService } from './capacity-allocation.service.js';
import type {
  OfferReplacementDepartureDto,
  RecordDepartureCancellationChoiceDto,
} from './departure-cancellation.dto.js';

type Tx = Pick<PrismaService, '$queryRawUnsafe' | '$executeRawUnsafe' | '$executeRaw'>;
type ReplayRow = {
  request_hash: string;
  response_snapshot: Record<string, unknown> | null;
  expires_at: Date | null;
};
type RemedyRow = {
  id: string;
  event_id: string;
  event_reference: string;
  departure_id: string;
  source_assignment_id: string;
  booking_id: string;
  booking_reference: string;
  participant_id: string;
  participant_reference: string;
  participant_status: string;
  remedy_status: string;
  eligibility_status: string;
  remedy_choice: string | null;
  target_departure_id: string | null;
  target_departure_reference: string | null;
  target_starts_at: Date | null;
  remedy_updated_at: Date;
  travel_product_id: string;
  price_package_id: string | null;
  meeting_point_id: string;
  booking_status: string;
  payment_plan: string;
};
type SourceRow = {
  transaction_id: string;
  received_at: Date;
  net_allocated: string;
  reserved: string;
};

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const REFUND_RESERVING_STATUSES = ['REQUESTED', 'APPROVED', 'PROCESSING', 'PAID'];

@Injectable()
export class DepartureCancellationRemedyService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly capacity: CapacityAllocationService,
    private readonly payments: PaymentAllocationService,
    private readonly audit: AuditService,
    private readonly outbox: OutboxService,
  ) {}

  async offer(
    eventId: string,
    participantReference: string,
    input: OfferReplacementDepartureDto,
    keyValue: string | undefined,
    actorUserId: string,
    context: AuditRequestContext,
  ) {
    if (!UUID.test(eventId) || !UUID.test(input.targetDepartureId))
      throw new BadRequestException({ code: 'DEPARTURE_CANCELLATION_OFFER_INVALID' });
    const participantRef = participantReference.trim();
    const reason = input.reason.trim();
    const key = this.key(keyValue);
    if (
      !input.participantVerified ||
      participantRef.length < 8 ||
      participantRef.length > 40 ||
      reason.length < 8 ||
      reason.length > 240
    )
      throw new BadRequestException({ code: 'DEPARTURE_CANCELLATION_OFFER_INVALID' });
    const requestHash = this.hash({
      eventId,
      participantRef,
      targetDepartureId: input.targetDepartureId,
      reason,
    });
    const scope = `admin.departure-cancellation.offer:${actorUserId}:${eventId}:${participantRef}`;

    return this.prisma.$transaction(async (tx) => {
      const replay = await this.replay(tx, scope, key, requestHash);
      if (replay) return replay;
      const preflight = await this.findRemedy(tx, eventId, participantRef, false);
      const sourceDepartureId = preflight.departure_id;
      await this.lockDepartures(tx, [sourceDepartureId, input.targetDepartureId]);
      const remedy = await this.findRemedy(tx, eventId, participantRef, true);
      if (remedy.remedy_status !== 'PENDING' || remedy.eligibility_status !== 'ELIGIBLE')
        throw new ConflictException({ code: 'DEPARTURE_CANCELLATION_REMEDY_NOT_OFFERABLE' });
      if (remedy.participant_status !== 'ACTIVE' || remedy.booking_status !== 'CONFIRMED')
        throw new ConflictException({ code: 'DEPARTURE_CANCELLATION_PARTICIPANT_NOT_ACTIVE' });
      const targets = await tx.$queryRawUnsafe<
        Array<{
          id: string;
          departure_reference: string;
          travel_product_id: string;
          price_package_id: string | null;
          starts_at: Date;
          ends_at: Date;
          booking_opens_at: Date;
          booking_closes_at: Date;
          status: string;
          product_status: string;
          availability_status: string;
          capacity_unit: string;
          capacity_total: number;
          capacity_allocated: number;
        }>
      >(
        'SELECT id::text AS id, departure_reference, travel_product_id::text AS travel_product_id, ' +
          'price_package_id::text AS price_package_id, starts_at, ends_at, booking_opens_at, booking_closes_at, ' +
          'departure.status, product.status AS product_status, product.availability_status, departure.capacity_unit, ' +
          'departure.capacity_total, departure.capacity_allocated FROM departures departure ' +
          'JOIN travel_products product ON product.id = departure.travel_product_id WHERE departure.id = $1::uuid',
        input.targetDepartureId,
      );
      const target = targets[0];
      if (!target) throw new NotFoundException({ code: 'TARGET_DEPARTURE_NOT_FOUND' });
      this.assertTarget(remedy, target);
      if (!(await this.hasMeetingPoint(tx, remedy, target.id)))
        throw new ConflictException({ code: 'OPERATOR_RESCHEDULE_TARGET_MEETING_POINT_MISMATCH' });
      const existingTargetAllocation = await tx.$queryRawUnsafe<Array<{ id: string }>>(
        "SELECT id::text AS id FROM capacity_allocations WHERE booking_id = $1::uuid AND departure_id = $2::uuid AND status = 'ACTIVE' LIMIT 1",
        remedy.booking_id,
        target.id,
      );
      if (
        target.capacity_total <= target.capacity_allocated &&
        !(target.capacity_unit === 'GROUP' && existingTargetAllocation.length > 0)
      )
        throw new ConflictException({ code: 'OPERATOR_RESCHEDULE_TARGET_UNAVAILABLE' });
      const snapshot = {
        departureReference: target.departure_reference,
        travelProductId: target.travel_product_id,
        pricePackageId: target.price_package_id,
        startsAt: target.starts_at.toISOString(),
        endsAt: target.ends_at.toISOString(),
      };
      const updated = await tx.$queryRawUnsafe<Array<{ updated_at: Date }>>(
        "UPDATE departure_cancellation_participant_remedies SET status = 'OFFERED', remedy_choice = 'OPERATOR_RESCHEDULE', " +
          'target_departure_id = $4::uuid, target_schedule_snapshot = $5::jsonb, offered_by_user_id = $6::uuid, offered_at = clock_timestamp() ' +
          "WHERE id = $1::uuid AND status = 'PENDING' RETURNING updated_at",
        remedy.id,
        eventId,
        participantRef,
        target.id,
        JSON.stringify(snapshot),
        actorUserId,
      );
      if (!updated[0])
        throw new ConflictException({ code: 'DEPARTURE_CANCELLATION_REMEDY_CHANGED' });
      const response = {
        eventId,
        participantReference: participantRef,
        status: 'OFFERED',
        targetDepartureId: target.id,
        targetDepartureReference: target.departure_reference,
        targetStartsAt: target.starts_at.toISOString(),
        updatedAt: updated[0].updated_at.toISOString(),
      };
      await this.audit.record(tx, {
        actorType: 'HUMAN',
        actorUserId,
        action: 'DEPARTURE_CANCELLATION_REPLACEMENT_OFFERED',
        entityType: 'DEPARTURE_CANCELLATION_PARTICIPANT_REMEDY',
        entityId: remedy.id,
        outcome: 'SUCCESS',
        requestId: context.requestId,
        ...(context.sourceIp !== undefined ? { sourceIp: context.sourceIp } : {}),
        ...(context.userAgent !== undefined ? { userAgent: context.userAgent } : {}),
        reason,
        metadata: {
          eventReference: remedy.event_reference,
          participantReference: participantRef,
          targetDepartureReference: target.departure_reference,
        },
      });
      await this.outbox.enqueue(tx, {
        deduplicationKey: `departure.cancellation.offer:${remedy.id}`,
        eventType: 'departure.cancellation.replacement-offered.v1',
        eventVersion: 1,
        aggregateType: 'DEPARTURE_CANCELLATION_PARTICIPANT_REMEDY',
        aggregateId: remedy.id,
        payload: {
          eventId,
          participantId: remedy.participant_id,
          participantReference: participantRef,
          targetDepartureId: target.id,
          targetDepartureReference: target.departure_reference,
        },
      });
      await this.save(tx, scope, key, requestHash, remedy.id, response);
      return response;
    });
  }

  async recordChoice(
    eventId: string,
    participantReference: string,
    input: RecordDepartureCancellationChoiceDto,
    keyValue: string | undefined,
    actorUserId: string,
    context: AuditRequestContext,
  ) {
    if (!UUID.test(eventId))
      throw new BadRequestException({ code: 'DEPARTURE_CANCELLATION_ID_INVALID' });
    const participantRef = participantReference.trim();
    const reason = input.reason.trim();
    const expectedUpdatedAt = new Date(input.expectedUpdatedAt);
    const key = this.key(keyValue);
    if (
      !input.participantVerified ||
      participantRef.length < 8 ||
      participantRef.length > 40 ||
      reason.length < 8 ||
      reason.length > 240 ||
      !Number.isFinite(expectedUpdatedAt.getTime())
    )
      throw new BadRequestException({ code: 'DEPARTURE_CANCELLATION_CHOICE_INVALID' });
    const requestHash = this.hash({
      eventId,
      participantRef,
      choice: input.choice,
      reason,
      expectedUpdatedAt: expectedUpdatedAt.toISOString(),
    });
    const scope = `admin.departure-cancellation.choice:${actorUserId}:${eventId}:${participantRef}`;

    return this.prisma.$transaction(async (tx) => {
      const replay = await this.replay(tx, scope, key, requestHash);
      if (replay) return replay;
      const preview = await this.findRemedy(tx, eventId, participantRef, false);
      await this.lockDepartures(tx, [
        preview.departure_id,
        ...(preview.target_departure_id ? [preview.target_departure_id] : []),
      ]);
      const remedy = await this.findRemedy(tx, eventId, participantRef, true);
      if (remedy.remedy_updated_at.getTime() !== expectedUpdatedAt.getTime())
        throw new ConflictException({ code: 'DEPARTURE_CANCELLATION_REMEDY_VERSION_CONFLICT' });
      if (remedy.booking_status !== 'CONFIRMED' || remedy.participant_status !== 'ACTIVE')
        throw new ConflictException({ code: 'DEPARTURE_CANCELLATION_PARTICIPANT_NOT_ACTIVE' });

      if (input.choice === 'ACCEPT') {
        if (
          remedy.remedy_status !== 'OFFERED' ||
          !remedy.target_departure_id ||
          !remedy.target_starts_at
        )
          throw new ConflictException({ code: 'DEPARTURE_CANCELLATION_OFFER_NOT_PENDING' });
        const target = await this.loadTarget(tx, remedy.target_departure_id);
        this.assertTarget(remedy, target);
        if (!(await this.hasMeetingPoint(tx, remedy, target.id)))
          throw new ConflictException({
            code: 'OPERATOR_RESCHEDULE_TARGET_MEETING_POINT_MISMATCH',
          });
        const obligation = await tx.$queryRawUnsafe<Array<{ id: string }>>(
          'SELECT id::text AS id FROM payment_obligations WHERE booking_id = $1::uuid FOR UPDATE',
          remedy.booking_id,
        );
        if (!obligation[0]) throw new ConflictException({ code: 'PAYMENT_OBLIGATION_NOT_FOUND' });
        const shares = await this.payments.getRemainingActiveParticipantShares(
          tx as never,
          remedy.booking_id,
        );
        const remaining =
          shares.find((item) => item.participantId === remedy.participant_id)?.amountMinor ?? 0n;
        if (isRescheduleTargetAtOrWithinH3(target.starts_at, new Date()) && remaining > 0n)
          throw new ConflictException({ code: 'BALANCE_PAYMENT_REQUIRED' });
        const unresolved = await tx.$queryRawUnsafe<Array<{ id: string }>>(
          'SELECT attempt.id::text AS id FROM payment_attempts attempt LEFT JOIN payment_exceptions exception ' +
            'ON exception.payment_attempt_id = attempt.id WHERE attempt.payment_obligation_id = (' +
            "SELECT id FROM payment_obligations WHERE booking_id = $1::uuid) AND attempt.payment_stage = 'BALANCE' " +
            'AND (attempt.booking_participant_id IS NULL OR attempt.booking_participant_id = $2::uuid) ' +
            "AND (attempt.status IN ('CREATING', 'PENDING', 'UNKNOWN') OR (attempt.status IN ('EXCEPTION', 'LATE_SUCCESS') AND (exception.status IS NULL OR exception.status NOT IN ('RESOLVED', 'REJECTED')))) LIMIT 1",
          remedy.booking_id,
          remedy.participant_id,
        );
        if (unresolved[0]) throw new ConflictException({ code: 'PAYMENT_ATTEMPT_UNRESOLVED' });
        const sequence = await tx.$queryRawUnsafe<Array<{ next_sequence: number }>>(
          'SELECT COALESCE(MAX(assignment_sequence), 0)::integer + 1 AS next_sequence ' +
            'FROM booking_participant_departure_assignments WHERE booking_participant_id = $1::uuid',
          remedy.participant_id,
        );
        const assignmentId = randomUUID();
        const balanceDueAt =
          remedy.payment_plan === 'DEPOSIT_AND_BALANCE'
            ? h3PaymentDeadlineJakarta(target.starts_at)
            : null;
        const responseTime = new Date();
        const transitioned = await tx.$queryRawUnsafe<Array<{ id: string }>>(
          "UPDATE departure_cancellation_participant_remedies SET status = 'RESCHEDULED', participant_response = 'ACCEPTED', " +
            'response_recorded_by_user_id = $2::uuid, response_recorded_at = clock_timestamp() ' +
            "WHERE id = $1::uuid AND status = 'OFFERED' RETURNING id::text AS id",
          remedy.id,
          actorUserId,
        );
        if (!transitioned[0] || !sequence[0]?.next_sequence || sequence[0].next_sequence < 2)
          throw new ConflictException({ code: 'DEPARTURE_CANCELLATION_REMEDY_CHANGED' });
        await tx.$executeRawUnsafe(
          'INSERT INTO booking_participant_departure_assignments ' +
            '(id, booking_id, booking_participant_id, departure_id, assignment_sequence, status, balance_due_at, operator_cancellation_remedy_id, assigned_at) ' +
            "VALUES ($1::uuid, $2::uuid, $3::uuid, $4::uuid, $5::integer, 'ACTIVE', $6::timestamptz, $7::uuid, clock_timestamp())",
          assignmentId,
          remedy.booking_id,
          remedy.participant_id,
          target.id,
          sequence[0].next_sequence,
          balanceDueAt,
          remedy.id,
        );
        await this.capacity.joinCohort(tx as never, {
          departureId: target.id,
          bookingId: remedy.booking_id,
          capacityUnit: target.capacity_unit as 'PARTICIPANT' | 'GROUP',
          participants: [{ participantId: remedy.participant_id, assignmentId }],
        });
        const eventResolved = await this.resolveEventIfComplete(tx, eventId);
        await this.audit.record(tx, {
          actorType: 'HUMAN',
          actorUserId,
          action: 'DEPARTURE_CANCELLATION_REPLACEMENT_ACCEPTED',
          entityType: 'DEPARTURE_CANCELLATION_PARTICIPANT_REMEDY',
          entityId: remedy.id,
          outcome: 'SUCCESS',
          requestId: context.requestId,
          ...(context.sourceIp !== undefined ? { sourceIp: context.sourceIp } : {}),
          ...(context.userAgent !== undefined ? { userAgent: context.userAgent } : {}),
          reason,
          metadata: {
            eventReference: remedy.event_reference,
            participantReference: participantRef,
            targetDepartureReference: target.departure_reference,
            responseRecordedAt: responseTime.toISOString(),
            eventResolved,
          },
        });
        await this.outbox.enqueue(tx, {
          deduplicationKey: `departure.cancellation.rescheduled:${remedy.id}`,
          eventType: 'departure.cancellation.participant-rescheduled.v1',
          eventVersion: 1,
          aggregateType: 'DEPARTURE_CANCELLATION_PARTICIPANT_REMEDY',
          aggregateId: remedy.id,
          payload: {
            eventId,
            participantId: remedy.participant_id,
            participantReference: participantRef,
            targetDepartureId: target.id,
            targetDepartureReference: target.departure_reference,
          },
        });
        const result = {
          eventId,
          participantReference: participantRef,
          status: 'RESCHEDULED',
          targetDepartureId: target.id,
          targetDepartureReference: target.departure_reference,
          assignmentId,
        };
        await this.save(tx, scope, key, requestHash, remedy.id, result);
        return result;
      }

      const fromOffer = remedy.remedy_status === 'OFFERED' && input.choice === 'DECLINE';
      const directRefund = remedy.remedy_status === 'PENDING' && input.choice === 'FULL_REFUND';
      if (!fromOffer && !directRefund)
        throw new ConflictException({ code: 'DEPARTURE_CANCELLATION_REMEDY_NOT_DECIDABLE' });
      return this.createFullPaidShareRefund(
        tx,
        remedy,
        fromOffer ? 'DECLINE' : 'FULL_REFUND',
        reason,
        key,
        requestHash,
        scope,
        actorUserId,
        context,
      );
    });
  }

  private async createFullPaidShareRefund(
    tx: Tx,
    remedy: RemedyRow,
    choice: 'DECLINE' | 'FULL_REFUND',
    reason: string,
    key: string,
    requestHash: string,
    scope: string,
    actorUserId: string,
    context: AuditRequestContext,
  ) {
    const obligations = await tx.$queryRawUnsafe<Array<{ id: string; currency: string }>>(
      'SELECT id::text AS id, currency FROM payment_obligations WHERE booking_id = $1::uuid FOR UPDATE',
      remedy.booking_id,
    );
    const obligation = obligations[0];
    if (!obligation) throw new ConflictException({ code: 'PAYMENT_OBLIGATION_NOT_FOUND' });
    const unresolvedPayment = await tx.$queryRawUnsafe<Array<{ id: string }>>(
      'SELECT attempt.id::text AS id FROM payment_attempts attempt LEFT JOIN payment_exceptions exception ' +
        'ON exception.payment_attempt_id = attempt.id WHERE attempt.payment_obligation_id = $1::uuid ' +
        'AND (attempt.booking_participant_id IS NULL OR attempt.booking_participant_id = $2::uuid) ' +
        "AND (attempt.status IN ('CREATING', 'PENDING', 'UNKNOWN') OR (attempt.status IN ('EXCEPTION', 'LATE_SUCCESS') " +
        "AND (exception.status IS NULL OR exception.status NOT IN ('RESOLVED', 'REJECTED')))) LIMIT 1",
      obligation.id,
      remedy.participant_id,
    );
    if (unresolvedPayment[0]) throw new ConflictException({ code: 'PAYMENT_ATTEMPT_UNRESOLVED' });
    await tx.$queryRawUnsafe(
      'SELECT pt.id FROM payment_transactions pt JOIN payment_transaction_participant_allocations allocation ' +
        'ON allocation.payment_transaction_id = pt.id WHERE pt.booking_id = $1::uuid ' +
        'AND allocation.booking_participant_id = $2::uuid ORDER BY pt.id FOR UPDATE OF pt',
      remedy.booking_id,
      remedy.participant_id,
    );
    await tx.$queryRawUnsafe(
      'SELECT allocation.id FROM payment_transaction_participant_allocations allocation ' +
        'WHERE allocation.booking_id = $1::uuid AND allocation.booking_participant_id = $2::uuid ORDER BY allocation.id FOR UPDATE',
      remedy.booking_id,
      remedy.participant_id,
    );
    const previousRefunds = await tx.$queryRawUnsafe<Array<{ id: string; status: string }>>(
      'SELECT id::text AS id, status FROM refunds WHERE booking_participant_id = $1::uuid ORDER BY id FOR UPDATE',
      remedy.participant_id,
    );
    if (previousRefunds.some((item) => REFUND_RESERVING_STATUSES.includes(item.status)))
      throw new ConflictException({ code: 'REFUND_ALREADY_RESERVED_FOR_PARTICIPANT' });
    await tx.$queryRawUnsafe(
      'SELECT adjustment.id FROM payment_allocation_adjustments adjustment ' +
        'JOIN payment_transaction_participant_allocations allocation ON allocation.id = adjustment.allocation_id ' +
        'WHERE allocation.booking_id = $1::uuid AND allocation.booking_participant_id = $2::uuid ORDER BY adjustment.id FOR UPDATE OF adjustment',
      remedy.booking_id,
      remedy.participant_id,
    );
    const paidRows = await tx.$queryRawUnsafe<Array<{ paid_share: string }>>(
      'SELECT COALESCE(SUM(allocation.allocated_amount + COALESCE(adjustments.net_delta, 0)), 0)::numeric(14,2)::text AS paid_share ' +
        'FROM payment_transaction_participant_allocations allocation LEFT JOIN LATERAL (' +
        'SELECT SUM(amount_delta) AS net_delta FROM payment_allocation_adjustments WHERE allocation_id = allocation.id) adjustments ON TRUE ' +
        'WHERE allocation.booking_id = $1::uuid AND allocation.booking_participant_id = $2::uuid',
      remedy.booking_id,
      remedy.participant_id,
    );
    const paidShare = paidRows[0]?.paid_share ?? '0.00';
    const paidMinor = moneyToMinorUnits(paidShare);
    if (paidMinor < 0n) throw new ConflictException({ code: 'PARTICIPANT_PAID_SHARE_INVALID' });

    const transition = await tx.$queryRawUnsafe<Array<{ id: string }>>(
      'UPDATE departure_cancellation_participant_remedies SET status = $2, remedy_choice = $3, ' +
        "participant_response = CASE WHEN $4 = 'DECLINE' THEN 'DECLINED' ELSE NULL END, " +
        "response_recorded_by_user_id = CASE WHEN $4 = 'DECLINE' THEN $5::uuid ELSE NULL END, " +
        "response_recorded_at = CASE WHEN $4 = 'DECLINE' THEN clock_timestamp() ELSE NULL END " +
        'WHERE id = $1::uuid AND status = $6 RETURNING id::text AS id',
      remedy.id,
      paidMinor === 0n ? 'NO_CASH' : 'REFUND_REQUESTED',
      choice === 'DECLINE' ? 'OPERATOR_RESCHEDULE' : 'FULL_REFUND',
      choice,
      actorUserId,
      choice === 'DECLINE' ? 'OFFERED' : 'PENDING',
    );
    if (!transition[0])
      throw new ConflictException({ code: 'DEPARTURE_CANCELLATION_REMEDY_CHANGED' });
    const participantUpdate = await tx.$queryRawUnsafe<Array<{ id: string }>>(
      "UPDATE booking_participants SET status = 'CANCELLED', updated_at = clock_timestamp() " +
        "WHERE id = $1::uuid AND booking_id = $2::uuid AND status = 'ACTIVE' RETURNING id::text AS id",
      remedy.participant_id,
      remedy.booking_id,
    );
    if (!participantUpdate[0])
      throw new ConflictException({ code: 'DEPARTURE_CANCELLATION_PARTICIPANT_CHANGED' });

    let refundId: string | null = null;
    let sourceAllocations: Array<{ paymentTransactionId: string; sourceAmount: string }> = [];
    if (paidMinor > 0n) {
      const sourceRows = await tx.$queryRawUnsafe<SourceRow[]>(
        'SELECT pt.id::text AS transaction_id, pt.received_at, ' +
          '(allocation.allocated_amount + COALESCE(adjustments.net_delta, 0))::numeric(14,2)::text AS net_allocated, ' +
          'COALESCE(reservations.reserved, 0)::numeric(14,2)::text AS reserved ' +
          'FROM payment_transactions pt JOIN payment_transaction_participant_allocations allocation ON allocation.payment_transaction_id = pt.id ' +
          'LEFT JOIN LATERAL (SELECT SUM(amount_delta) AS net_delta FROM payment_allocation_adjustments WHERE allocation_id = allocation.id) adjustments ON TRUE ' +
          'LEFT JOIN LATERAL (SELECT SUM(source.source_amount) AS reserved FROM refund_payment_transaction_sources source ' +
          'JOIN refunds refund ON refund.id = source.refund_id WHERE source.payment_transaction_id = pt.id ' +
          'AND refund.booking_participant_id = $2::uuid AND refund.status = ANY($3::varchar[])) reservations ON TRUE ' +
          'WHERE pt.booking_id = $1::uuid AND allocation.booking_participant_id = $2::uuid ' +
          'AND allocation.currency = $4::char(3) ORDER BY pt.received_at, pt.id',
        remedy.booking_id,
        remedy.participant_id,
        REFUND_RESERVING_STATUSES,
        obligation.currency,
      );
      try {
        sourceAllocations = allocateRefundSourcesFifo(
          paidShare,
          sourceRows.map((row) => ({
            paymentTransactionId: row.transaction_id,
            receivedAt: row.received_at,
            netAllocatedAmount: row.net_allocated,
            reservedAmount: row.reserved,
          })),
        );
      } catch {
        throw new ConflictException({ code: 'REFUND_SOURCE_BALANCE_INSUFFICIENT' });
      }
      refundId = randomUUID();
      await tx.$executeRawUnsafe(
        'INSERT INTO refunds (id, booking_id, booking_participant_id, payment_obligation_id, departure_cancellation_remedy_id, ' +
          'requested_by_type, requested_by_user_id, requested_amount, currency, reason, status, requested_at) ' +
          "VALUES ($1::uuid, $2::uuid, $3::uuid, $4::uuid, $5::uuid, 'ADMIN', $6::uuid, $7::numeric, $8, $9, 'REQUESTED', clock_timestamp())",
        refundId,
        remedy.booking_id,
        remedy.participant_id,
        obligation.id,
        remedy.id,
        actorUserId,
        paidShare,
        obligation.currency,
        reason,
      );
      for (const allocation of sourceAllocations) {
        await tx.$executeRawUnsafe(
          'INSERT INTO refund_payment_transaction_sources (refund_id, payment_transaction_id, source_amount, currency) ' +
            'VALUES ($1::uuid, $2::uuid, $3::numeric, $4)',
          refundId,
          allocation.paymentTransactionId,
          allocation.sourceAmount,
          obligation.currency,
        );
      }
    }
    const result = {
      eventId: remedy.event_id,
      participantReference: remedy.participant_reference,
      status: paidMinor === 0n ? 'NO_CASH' : 'REFUND_REQUESTED',
      remedyChoice: choice === 'DECLINE' ? 'OPERATOR_RESCHEDULE' : 'FULL_REFUND',
      participantResponse: choice === 'DECLINE' ? 'DECLINED' : null,
      refundId,
      requestedAmount: paidShare,
      currency: obligation.currency.trim(),
      sourceCount: sourceAllocations.length,
    };
    const eventResolved =
      paidMinor === 0n ? await this.resolveEventIfComplete(tx, remedy.event_id) : false;
    await this.audit.record(tx, {
      actorType: 'HUMAN',
      actorUserId,
      action:
        paidMinor === 0n
          ? 'DEPARTURE_CANCELLATION_NO_CASH_RECORDED'
          : 'DEPARTURE_CANCELLATION_FULL_REFUND_REQUESTED',
      entityType: 'DEPARTURE_CANCELLATION_PARTICIPANT_REMEDY',
      entityId: remedy.id,
      outcome: 'SUCCESS',
      requestId: context.requestId,
      ...(context.sourceIp !== undefined ? { sourceIp: context.sourceIp } : {}),
      ...(context.userAgent !== undefined ? { userAgent: context.userAgent } : {}),
      reason,
      metadata: {
        eventReference: remedy.event_reference,
        participantReference: remedy.participant_reference,
        refundId,
        paidShare,
        currency: obligation.currency.trim(),
        sourceCount: sourceAllocations.length,
        choice,
        eventResolved,
      },
    });
    if (refundId) {
      await this.outbox.enqueue(tx, {
        deduplicationKey: `payment.refund.requested:${refundId}`,
        eventType: 'payment.refund.requested.v1',
        eventVersion: 1,
        aggregateType: 'REFUND',
        aggregateId: refundId,
        payload: {
          refundId,
          bookingId: remedy.booking_id,
          participantId: remedy.participant_id,
          participantReference: remedy.participant_reference,
          departureCancellationRemedyId: remedy.id,
        },
      });
    }
    await this.save(tx, scope, key, requestHash, remedy.id, result);
    return result;
  }

  private async findRemedy(
    tx: Tx,
    eventId: string,
    participantReference: string,
    lock: boolean,
  ): Promise<RemedyRow> {
    const rows = await tx.$queryRawUnsafe<RemedyRow[]>(
      'SELECT remedy.id::text AS id, event.id::text AS event_id, event.event_reference, event.departure_id::text AS departure_id, ' +
        'remedy.source_assignment_id::text AS source_assignment_id, booking.id::text AS booking_id, booking.booking_reference, ' +
        'participant.id::text AS participant_id, participant.participant_reference, participant.status AS participant_status, ' +
        'remedy.status AS remedy_status, remedy.eligibility_status, remedy.remedy_choice, remedy.target_departure_id::text AS target_departure_id, ' +
        'target.departure_reference AS target_departure_reference, target.starts_at AS target_starts_at, remedy.updated_at AS remedy_updated_at, ' +
        'booking.travel_product_id::text AS travel_product_id, booking.price_package_id::text AS price_package_id, ' +
        'booking.meeting_point_id::text AS meeting_point_id, booking.status AS booking_status, booking.payment_plan ' +
        'FROM departure_cancellation_participant_remedies remedy ' +
        'JOIN departure_cancellation_events event ON event.id = remedy.departure_cancellation_event_id ' +
        'JOIN bookings booking ON booking.id = remedy.booking_id ' +
        'JOIN booking_participants participant ON participant.id = remedy.booking_participant_id AND participant.booking_id = remedy.booking_id ' +
        'LEFT JOIN departures target ON target.id = remedy.target_departure_id ' +
        `WHERE event.id = $1::uuid AND participant.participant_reference = $2 ${lock ? 'FOR UPDATE OF remedy, booking, participant' : ''}`,
      eventId,
      participantReference,
    );
    if (!rows[0]) throw new NotFoundException({ code: 'DEPARTURE_CANCELLATION_REMEDY_NOT_FOUND' });
    return rows[0];
  }

  private async lockDepartures(tx: Tx, ids: string[]) {
    const unique = [...new Set(ids)].sort();
    await tx.$queryRawUnsafe(
      'SELECT id FROM departures WHERE id = ANY($1::uuid[]) ORDER BY id FOR UPDATE',
      unique,
    );
  }

  private assertTarget(
    remedy: RemedyRow,
    target: {
      id: string;
      travel_product_id: string;
      price_package_id: string | null;
      status: string;
      product_status: string;
      availability_status: string;
      starts_at: Date;
      booking_opens_at: Date;
      booking_closes_at: Date;
    },
  ) {
    const now = new Date();
    if (
      target.travel_product_id !== remedy.travel_product_id ||
      target.price_package_id !== remedy.price_package_id
    )
      throw new ConflictException({ code: 'OPERATOR_RESCHEDULE_TARGET_PRODUCT_MISMATCH' });
    if (
      target.status !== 'PUBLISHED' ||
      target.product_status !== 'PUBLISHED' ||
      target.availability_status !== 'ON' ||
      target.starts_at <= now ||
      target.booking_opens_at > now ||
      target.booking_closes_at <= now
    )
      throw new ConflictException({ code: 'OPERATOR_RESCHEDULE_TARGET_UNAVAILABLE' });
  }

  private async loadTarget(tx: Tx, id: string) {
    const rows = await tx.$queryRawUnsafe<
      Array<{
        id: string;
        departure_reference: string;
        travel_product_id: string;
        price_package_id: string | null;
        starts_at: Date;
        ends_at: Date;
        booking_opens_at: Date;
        booking_closes_at: Date;
        status: string;
        product_status: string;
        availability_status: string;
        capacity_unit: string;
        capacity_total: number;
        capacity_allocated: number;
      }>
    >(
      'SELECT id::text AS id, departure_reference, travel_product_id::text AS travel_product_id, price_package_id::text AS price_package_id, ' +
        'starts_at, ends_at, booking_opens_at, booking_closes_at, departure.status, product.status AS product_status, ' +
        'product.availability_status, departure.capacity_unit, departure.capacity_total, departure.capacity_allocated ' +
        'FROM departures departure JOIN travel_products product ON product.id = departure.travel_product_id ' +
        'WHERE departure.id = $1::uuid',
      id,
    );
    if (!rows[0]) throw new NotFoundException({ code: 'TARGET_DEPARTURE_NOT_FOUND' });
    const row = rows[0];
    return { ...row, departure_reference: row.departure_reference };
  }

  private async hasMeetingPoint(tx: Tx, remedy: RemedyRow, departureId: string) {
    const rows = await tx.$queryRawUnsafe<Array<{ compatible: boolean }>>(
      'SELECT EXISTS (SELECT 1 FROM departure_meeting_points meeting WHERE meeting.departure_id = $1::uuid ' +
        'AND meeting.meeting_point_id = $2::uuid AND meeting.travel_product_id = $3::uuid ' +
        'AND meeting.price_package_id IS NOT DISTINCT FROM $4::uuid) AS compatible',
      departureId,
      remedy.meeting_point_id,
      remedy.travel_product_id,
      remedy.price_package_id,
    );
    return rows[0]?.compatible === true;
  }

  private async resolveEventIfComplete(tx: Tx, eventId: string) {
    const rows = await tx.$queryRawUnsafe<Array<{ id: string }>>(
      "UPDATE departure_cancellation_events event SET status = 'RESOLVED' WHERE event.id = $1::uuid AND event.status = 'OPEN' " +
        "AND NOT EXISTS (SELECT 1 FROM departure_cancellation_participant_remedies remedy WHERE remedy.departure_cancellation_event_id = event.id AND remedy.status NOT IN ('RESCHEDULED', 'REFUNDED', 'NO_CASH', 'INELIGIBLE')) " +
        'RETURNING event.id::text AS id',
      eventId,
    );
    return rows.length > 0;
  }

  private async replay(tx: Tx, scope: string, key: string, requestHash: string) {
    await tx.$queryRawUnsafe(
      'SELECT pg_advisory_xact_lock(hashtextextended($1, 0))',
      `${scope}:${key}`,
    );
    const rows = await tx.$queryRawUnsafe<ReplayRow[]>(
      'SELECT request_hash, response_snapshot, expires_at FROM idempotency_records WHERE scope = $1 AND idempotency_key = $2 FOR UPDATE',
      scope,
      key,
    );
    if (!rows[0]) return null;
    if (rows[0].request_hash !== requestHash)
      throw new ConflictException({ code: 'IDEMPOTENCY_CONFLICT' });
    if (rows[0].expires_at && rows[0].expires_at <= new Date())
      throw new ConflictException({ code: 'IDEMPOTENCY_KEY_EXPIRED' });
    if (!rows[0].response_snapshot)
      throw new ConflictException({ code: 'IDEMPOTENCY_RESULT_UNAVAILABLE' });
    return rows[0].response_snapshot;
  }

  private async save(
    tx: Tx,
    scope: string,
    key: string,
    requestHash: string,
    id: string,
    response: unknown,
  ) {
    await tx.$executeRawUnsafe(
      'INSERT INTO idempotency_records (scope, idempotency_key, request_hash, response_reference, response_snapshot, expires_at) ' +
        "VALUES ($1, $2, $3, $4::uuid, $5::jsonb, clock_timestamp() + INTERVAL '24 hours')",
      scope,
      key,
      requestHash,
      id,
      JSON.stringify(response),
    );
  }

  private key(value: string | undefined) {
    const key = value?.trim() ?? '';
    if (key.length < 16 || key.length > 128 || !/^[\x21-\x7E]+$/.test(key))
      throw new BadRequestException({ code: 'IDEMPOTENCY_KEY_REQUIRED' });
    return key;
  }

  private hash(value: unknown) {
    return createHash('sha256').update(JSON.stringify(value)).digest('hex');
  }
}
