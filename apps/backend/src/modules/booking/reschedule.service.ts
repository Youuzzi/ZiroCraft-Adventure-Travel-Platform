import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
  UnprocessableEntityException,
} from '@nestjs/common';
import { createHash, randomBytes, randomUUID } from 'node:crypto';
import type { PrismaService } from '@zirocraft/database';
import type { AuditRequestContext } from '../../common/request-context.js';
import { AuditService } from '../identity-access/audit/audit.service.js';
import { OutboxService } from '../outbox/outbox.service.js';
import { h3PaymentDeadlineJakarta } from './calendar-policy.js';
import { CapacityAllocationService } from '../scheduling/capacity-allocation.service.js';
import { PaymentAllocationService, minorUnitsToMoney } from '../payment/allocation.service.js';
import type { CreateBookingRescheduleDto } from './reschedule.dto.js';
import {
  classifyRescheduleRequestWindow,
  isRescheduleTargetAtOrWithinH3,
} from './calendar-policy.js';

type Tx = Pick<PrismaService, '$queryRawUnsafe' | '$executeRawUnsafe' | '$executeRaw'>;
type IdempotencyRow = {
  request_hash: string;
  response_reference: string;
  response_snapshot: Record<string, unknown> | null;
  expires_at: Date | null;
};
type BookingRow = {
  id: string;
  booking_reference: string;
  status: string;
  travel_product_id: string;
  price_package_id: string | null;
  meeting_point_id: string;
  currency: string;
  created_at: Date;
  payment_plan: string;
  payment_obligation_id: string;
};
type DepartureRow = {
  id: string;
  travel_product_id: string;
  price_package_id: string | null;
  starts_at: Date;
  status: string;
  booking_opens_at: Date;
  booking_closes_at: Date;
  capacity_unit: 'PARTICIPANT' | 'GROUP';
  capacity_total: number;
  capacity_allocated: number;
  product_status: string;
  availability_status: string;
  meeting_point_compatible: boolean;
};
type ParticipantRow = {
  id: string;
  participant_reference: string;
  participant_status: string;
  source_assignment_id: string;
  source_departure_id: string;
  source_departure_reference: string;
  source_starts_at: Date;
  source_balance_due_at: Date | null;
  source_assignment_status: string;
  source_membership_active: boolean;
  reschedule_used: boolean;
};
type PaymentStateRow = {
  booking_participant_id: string | null;
  status: string;
  exception_status: string | null;
};

const CREATE_SCOPE = 'admin.booking.reschedule.create';
const EXECUTE_SCOPE = 'admin.booking.reschedule.execute';
const UNRESOLVED_ATTEMPTS = new Set(['CREATING', 'PENDING', 'UNKNOWN']);

@Injectable()
export class BookingRescheduleService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly payments: PaymentAllocationService,
    private readonly capacity: CapacityAllocationService,
    private readonly audit: AuditService,
    private readonly outbox: OutboxService,
  ) {}

  async getEligibility(bookingId: string) {
    if (!this.isUuid(bookingId)) throw new BadRequestException({ code: 'BOOKING_ID_INVALID' });
    const booking = await this.loadBooking(this.prisma as unknown as Tx, bookingId, false);
    const shares = await this.payments.getRemainingActiveParticipantShares(this.prisma, bookingId);
    const remaining = new Map(shares.map((item) => [item.participantId, item.amountMinor]));
    const rows = await this.prisma.$queryRawUnsafe<
      Array<{
        id: string;
        participant_reference: string;
        participant_status: string;
        departure_reference: string | null;
        departure_id: string | null;
        starts_at: Date | null;
        balance_due_at: Date | null;
        source_membership_active: boolean;
        reschedule_used: boolean;
      }>
    >(
      'SELECT participant.id::text AS id, participant.participant_reference, participant.status AS participant_status, ' +
        'departure.id::text AS departure_id, departure.departure_reference, departure.starts_at, assignment.balance_due_at, ' +
        'EXISTS (SELECT 1 FROM capacity_allocation_participants membership ' +
        'JOIN capacity_allocations allocation ON allocation.id = membership.capacity_allocation_id ' +
        'WHERE membership.assignment_id = assignment.id AND membership.booking_participant_id = participant.id ' +
        "AND membership.status = 'ACTIVE' AND allocation.status = 'ACTIVE' AND allocation.departure_id = assignment.departure_id) AS source_membership_active, " +
        'EXISTS (SELECT 1 FROM booking_participant_departure_assignments used ' +
        'WHERE used.booking_participant_id = participant.id AND used.reschedule_request_id IS NOT NULL) AS reschedule_used ' +
        'FROM booking_participants participant ' +
        'LEFT JOIN booking_participant_departure_assignments assignment ' +
        "ON assignment.booking_participant_id = participant.id AND assignment.booking_id = participant.booking_id AND assignment.status = 'ACTIVE' " +
        'LEFT JOIN departures departure ON departure.id = assignment.departure_id ' +
        'WHERE participant.booking_id = $1::uuid ORDER BY participant.participant_reference',
      bookingId,
    );
    const now = Date.now();
    const targetDepartures = await this.prisma.$queryRawUnsafe<
      Array<{
        id: string;
        departure_reference: string;
        starts_at: Date;
        capacity_unit: string;
        capacity_total: number;
        capacity_allocated: number;
        existing_booking_allocation: boolean;
      }>
    >(
      'SELECT departure.id::text AS id, departure.departure_reference, departure.starts_at, departure.capacity_unit, ' +
        'departure.capacity_total, departure.capacity_allocated, ' +
        'EXISTS (SELECT 1 FROM capacity_allocations allocation WHERE allocation.booking_id = $1::uuid ' +
        "AND allocation.departure_id = departure.id AND allocation.status = 'ACTIVE') AS existing_booking_allocation " +
        'FROM departures departure JOIN travel_products product ON product.id = departure.travel_product_id ' +
        'WHERE departure.travel_product_id = $2::uuid AND departure.price_package_id IS NOT DISTINCT FROM $3::uuid ' +
        "AND departure.status = 'PUBLISHED' AND product.status = 'PUBLISHED' AND product.availability_status = 'ON' " +
        'AND departure.booking_opens_at <= clock_timestamp() AND departure.booking_closes_at > clock_timestamp() ' +
        'AND departure.starts_at > clock_timestamp() ' +
        'AND EXISTS (SELECT 1 FROM departure_meeting_points meeting WHERE meeting.departure_id = departure.id ' +
        'AND meeting.meeting_point_id = $4::uuid AND meeting.travel_product_id = departure.travel_product_id ' +
        'AND meeting.price_package_id = departure.price_package_id) ' +
        'ORDER BY departure.starts_at, departure.id',
      bookingId,
      booking.travel_product_id,
      booking.price_package_id,
      booking.meeting_point_id,
    );
    return {
      bookingStatus: booking.status,
      targetDepartures: targetDepartures.map((departure) => ({
        departureId: departure.id,
        departureReference: departure.departure_reference,
        startsAt: departure.starts_at.toISOString(),
        capacityUnit: departure.capacity_unit,
        remainingCapacityUnits: departure.capacity_total - departure.capacity_allocated,
        existingBookingCohort: departure.existing_booking_allocation,
      })),
      participants: rows.map((row) => {
        const remainingMinor = remaining.get(row.id) ?? 0n;
        const requestWindow =
          !row.starts_at || row.starts_at.getTime() <= now
            ? 'REJECTED'
            : classifyRescheduleRequestWindow(new Date(now), row.starts_at);
        const reasons: string[] = [];
        if (booking.status !== 'CONFIRMED') reasons.push('BOOKING_NOT_CONFIRMED');
        if (row.participant_status !== 'ACTIVE') reasons.push('PARTICIPANT_NOT_ACTIVE');
        if (row.departure_id && !row.source_membership_active)
          reasons.push('CAPACITY_MEMBERSHIP_MISSING');
        if (!row.departure_id) reasons.push('ACTIVE_ASSIGNMENT_MISSING');
        if (row.reschedule_used) reasons.push('RESCHEDULE_ALREADY_USED');
        if (!row.starts_at || row.starts_at.getTime() <= now)
          reasons.push('SOURCE_DEPARTURE_PASSED');
        else if (requestWindow === 'REJECTED')
          reasons.push('RESCHEDULE_REQUEST_OUTSIDE_ALLOWED_WINDOW');
        return {
          participantReference: row.participant_reference,
          participantStatus: row.participant_status,
          currentDeparture: row.departure_reference,
          currentDepartureStartsAt: row.starts_at?.toISOString() ?? null,
          balanceDueAt: row.balance_due_at?.toISOString() ?? null,
          remainingAmount: minorUnitsToMoney(remainingMinor),
          rescheduleUsed: row.reschedule_used,
          requestWindow,
          eligible: reasons.length === 0,
          reasons,
        };
      }),
    };
  }

  async createRequest(
    bookingId: string,
    body: CreateBookingRescheduleDto,
    idempotencyKey: string | undefined,
    actorUserId: string,
    context: AuditRequestContext,
  ) {
    if (!this.isUuid(bookingId)) throw new BadRequestException({ code: 'BOOKING_ID_INVALID' });
    const key = this.validateIdempotencyKey(idempotencyKey);
    if (body.requesterVerified !== true)
      throw new ForbiddenException({ code: 'RESCHEDULE_REQUESTER_VERIFICATION_REQUIRED' });
    const receivedAt = new Date(body.requestReceivedAt);
    if (!Number.isFinite(receivedAt.getTime()) || receivedAt.getTime() > Date.now()) {
      throw new BadRequestException({ code: 'RESCHEDULE_REQUEST_RECEIVED_AT_INVALID' });
    }
    const requestHash = this.hash({ bookingId, body });
    return this.prisma.$transaction(async (tx) => {
      const replay = await this.lockIdempotency(tx, CREATE_SCOPE, key, requestHash);
      if (replay) return replay;

      await this.loadBooking(tx, bookingId, false);
      const participantPreview = await this.loadSelectedParticipants(
        tx,
        bookingId,
        body.participantReferences,
        false,
      );
      const targetIds = [
        ...new Set([
          ...participantPreview.map((p) => p.source_departure_id),
          body.targetDepartureId,
        ]),
      ].sort();
      await tx.$queryRawUnsafe(
        'SELECT id FROM departures WHERE id = ANY($1::uuid[]) ORDER BY id FOR UPDATE',
        targetIds,
      );
      const booking = await this.loadBooking(tx, bookingId, true);
      const participants = await this.loadSelectedParticipants(
        tx,
        bookingId,
        body.participantReferences,
        true,
      );
      if (participants.length !== body.participantReferences.length) {
        throw new UnprocessableEntityException({
          code: 'RESCHEDULE_PARTICIPANT_SELECTION_INVALID',
        });
      }
      const lockedDepartureIds = new Set(targetIds);
      if (
        participants.some((participant) => !lockedDepartureIds.has(participant.source_departure_id))
      ) {
        throw new ConflictException({ code: 'RESCHEDULE_SOURCE_CHANGED_RETRY' });
      }
      const activeRequests = await tx.$queryRawUnsafe<Array<{ booking_participant_id: string }>>(
        'SELECT booking_participant_id::text AS booking_participant_id FROM booking_reschedule_request_participants ' +
          "WHERE booking_participant_id = ANY($1::uuid[]) AND status IN ('ELIGIBLE', 'AWAITING_PAYMENT') LIMIT 1",
        participants.map((item) => item.id),
      );
      if (activeRequests.length > 0)
        throw new ConflictException({ code: 'RESCHEDULE_REQUEST_ALREADY_ACTIVE' });
      if (receivedAt < booking.created_at)
        throw new BadRequestException({ code: 'RESCHEDULE_REQUEST_RECEIVED_AT_INVALID' });
      const target = await this.loadTarget(tx, body.targetDepartureId, booking.meeting_point_id);
      const obligation = await this.lockObligation(tx, bookingId);
      const shares = await this.payments.getRemainingActiveParticipantShares(
        tx as never,
        bookingId,
      );
      const remaining = new Map(shares.map((item) => [item.participantId, item.amountMinor]));
      const paymentStates = await this.loadPaymentStates(
        tx,
        obligation.payment_obligation_id,
        participants.map((p) => p.id),
      );
      const paymentReferences = await this.loadParticipantPaymentReferences(
        tx,
        bookingId,
        participants.map((p) => p.id),
      );
      const targetReason = this.targetIneligibility(booking, target);
      const targetNearDeadline = isRescheduleTargetAtOrWithinH3(target.starts_at, new Date());
      const eligibleCount = participants.filter(
        (p) =>
          p.participant_status === 'ACTIVE' &&
          p.source_assignment_status === 'ACTIVE' &&
          p.source_membership_active &&
          !p.reschedule_used &&
          p.source_departure_id !== target.id &&
          p.source_starts_at.getTime() > Date.now() &&
          !targetReason &&
          !this.hasUnresolvedPayment(paymentStates, p.id) &&
          !(targetNearDeadline && (remaining.get(p.id) ?? 0n) > 0n),
      ).length;
      const existingTarget = await tx.$queryRawUnsafe<Array<{ id: string }>>(
        "SELECT id::text AS id FROM capacity_allocations WHERE booking_id = $1::uuid AND departure_id = $2::uuid AND status = 'ACTIVE' LIMIT 1",
        bookingId,
        target.id,
      );
      const requiredCapacity =
        target.capacity_unit === 'PARTICIPANT'
          ? eligibleCount
          : existingTarget.length > 0
            ? 0
            : eligibleCount > 0
              ? 1
              : 0;
      const capacityAvailable =
        target.capacity_total - target.capacity_allocated >= requiredCapacity;
      const hasException =
        booking.status === 'CONFIRMED' &&
        capacityAvailable &&
        participants.some(
          (p) =>
            p.participant_status === 'ACTIVE' &&
            p.source_assignment_status === 'ACTIVE' &&
            p.source_membership_active &&
            !p.reschedule_used &&
            p.source_departure_id !== target.id &&
            p.source_starts_at.getTime() > Date.now() &&
            !targetReason &&
            classifyRescheduleRequestWindow(receivedAt, p.source_starts_at) === 'ADMIN_EXCEPTION',
        );
      if (
        hasException &&
        (!body.specialApproval?.approved || !body.specialApproval.approvalReason?.trim())
      ) {
        throw new ForbiddenException({ code: 'RESCHEDULE_ADMIN_EXCEPTION_APPROVAL_REQUIRED' });
      }

      const results = participants.map((participant) => {
        const window = classifyRescheduleRequestWindow(receivedAt, participant.source_starts_at);
        const remainingMinor = remaining.get(participant.id) ?? 0n;
        let blockedReason: string | null = null;
        if (booking.status !== 'CONFIRMED') blockedReason = 'BOOKING_NOT_CONFIRMED';
        else if (participant.participant_status !== 'ACTIVE')
          blockedReason = 'PARTICIPANT_NOT_ACTIVE';
        else if (participant.source_assignment_status !== 'ACTIVE')
          blockedReason = 'SOURCE_ASSIGNMENT_NOT_ACTIVE';
        else if (!participant.source_membership_active)
          blockedReason = 'CAPACITY_MEMBERSHIP_MISSING';
        else if (participant.reschedule_used) blockedReason = 'RESCHEDULE_ALREADY_USED';
        else if (participant.source_starts_at.getTime() <= Date.now())
          blockedReason = 'SOURCE_DEPARTURE_PASSED';
        else if (
          classifyRescheduleRequestWindow(receivedAt, participant.source_starts_at) === 'REJECTED'
        )
          blockedReason = 'RESCHEDULE_REQUEST_OUTSIDE_ALLOWED_WINDOW';
        else if (participant.source_departure_id === target.id)
          blockedReason = 'ALREADY_ON_TARGET_DEPARTURE';
        else if (targetReason) blockedReason = targetReason;
        else if (!capacityAvailable) blockedReason = 'TARGET_CAPACITY_UNAVAILABLE';
        else if (this.hasUnresolvedPayment(paymentStates, participant.id))
          blockedReason = 'PAYMENT_ATTEMPT_UNRESOLVED';
        const awaitingPayment = !blockedReason && targetNearDeadline && remainingMinor > 0n;
        return {
          participant,
          window,
          remainingMinor,
          status: blockedReason
            ? blockedReason === 'PAYMENT_ATTEMPT_UNRESOLVED'
              ? 'AWAITING_PAYMENT'
              : 'BLOCKED'
            : awaitingPayment
              ? 'AWAITING_PAYMENT'
              : 'ELIGIBLE',
          blockedReason: blockedReason ?? (awaitingPayment ? 'BALANCE_PAYMENT_REQUIRED' : null),
        };
      });
      const requestId = randomUUID();
      const requestReference = 'RSR' + randomBytes(6).toString('hex').toUpperCase();
      const requestStatus = results.some((r) => r.status === 'AWAITING_PAYMENT')
        ? 'AWAITING_PAYMENT'
        : results.some((r) => r.status === 'ELIGIBLE')
          ? 'READY'
          : 'REJECTED';
      const createdRequestRows = await tx.$queryRawUnsafe<Array<{ recorded_at: Date }>>(
        'INSERT INTO booking_reschedule_requests (' +
          'id, booking_id, request_reference, scope_type, channel, request_received_at, requester_verified_at, requester_verification_method, ' +
          'target_departure_id, status, reason, created_by_user_id, approved_by_user_id, approval_reason, approved_at, created_at' +
          ") VALUES ($1::uuid, $2::uuid, $3, 'PARTICIPANTS', 'WHATSAPP', $4::timestamptz, clock_timestamp(), 'ADMIN_VERIFIED', " +
          '$5::uuid, $6, $7, $8::uuid, $9::uuid, $10, CASE WHEN $9::uuid IS NULL THEN NULL ELSE clock_timestamp() END, clock_timestamp()) ' +
          'RETURNING recorded_at',
        requestId,
        bookingId,
        requestReference,
        receivedAt,
        target.id,
        requestStatus,
        body.reason.trim(),
        actorUserId,
        hasException ? actorUserId : null,
        hasException ? (body.specialApproval?.approvalReason?.trim() ?? null) : null,
      );
      const recordedAt = createdRequestRows[0]?.recorded_at ?? new Date();
      for (const result of results) {
        await tx.$executeRawUnsafe(
          'INSERT INTO booking_reschedule_request_participants (' +
            'request_id, booking_id, booking_participant_id, source_assignment_id, request_window, status, blocked_reason, remaining_amount' +
            ') VALUES ($1::uuid, $2::uuid, $3::uuid, $4::uuid, $5, $6, $7, $8::numeric)',
          requestId,
          bookingId,
          result.participant.id,
          result.participant.source_assignment_id,
          result.window,
          result.status,
          result.blockedReason,
          minorUnitsToMoney(result.remainingMinor),
        );
      }
      const response = {
        rescheduleRequestId: requestId,
        rescheduleRequestReference: requestReference,
        status: requestStatus,
        participants: results.map((r) => ({
          participantReference: r.participant.participant_reference,
          requestWindow: r.window,
          status: r.status,
          reason: r.blockedReason,
          remainingAmount: minorUnitsToMoney(r.remainingMinor),
        })),
      };
      await tx.$executeRawUnsafe(
        'INSERT INTO idempotency_records (scope, idempotency_key, request_hash, response_reference, response_snapshot, expires_at) ' +
          "VALUES ($1, $2, $3, $4::uuid, $5::jsonb, clock_timestamp() + INTERVAL '24 hours')",
        CREATE_SCOPE,
        key,
        requestHash,
        requestId,
        JSON.stringify(response),
      );
      await this.audit.record(tx, {
        actorType: 'HUMAN',
        actorUserId,
        action: 'BOOKING_RESCHEDULE_REQUEST_CREATED',
        entityType: 'BOOKING_RESCHEDULE_REQUEST',
        entityId: requestId,
        outcome: 'SUCCESS',
        requestId: context.requestId,
        sourceIp: context.sourceIp,
        userAgent: context.userAgent,
        reason: body.reason.trim(),
        metadata: {
          bookingId,
          targetDepartureId: target.id,
          participantCount: results.length,
          status: requestStatus,
          requestReceivedAt: receivedAt.toISOString(),
          recordedAt: recordedAt.toISOString(),
          requesterVerified: true,
          verificationMethod: 'ADMIN_VERIFIED',
          approvalReason: hasException
            ? (body.specialApproval?.approvalReason?.trim() ?? null)
            : null,
          participantDecisions: results.map((result) => ({
            participantReference: result.participant.participant_reference,
            requestWindow: result.window,
            status: result.status,
            blockedReason: result.blockedReason,
            remainingAmount: minorUnitsToMoney(result.remainingMinor),
            paymentTransactionReferences: paymentReferences.get(result.participant.id) ?? [],
          })),
        },
      });
      return response;
    });
  }

  async executeRequest(
    bookingId: string,
    requestReference: string,
    idempotencyKey: string | undefined,
    actorUserId: string,
    context: AuditRequestContext,
  ) {
    if (!this.isUuid(bookingId) || !requestReference.trim()) {
      throw new BadRequestException({ code: 'RESCHEDULE_REQUEST_REFERENCE_INVALID' });
    }
    const key = this.validateIdempotencyKey(idempotencyKey);
    const requestHash = this.hash({ bookingId, requestReference });
    return this.prisma.$transaction(async (tx) => {
      const replay = await this.lockIdempotency(tx, EXECUTE_SCOPE, key, requestHash);
      if (replay) return replay;
      const previews = await tx.$queryRawUnsafe<
        Array<{ id: string; target_departure_id: string; status: string }>
      >(
        'SELECT id::text AS id, target_departure_id::text AS target_departure_id, status ' +
          'FROM booking_reschedule_requests WHERE booking_id = $1::uuid AND request_reference = $2 LIMIT 1',
        bookingId,
        requestReference,
      );
      const request = previews[0];
      if (!request) throw new NotFoundException({ code: 'RESCHEDULE_REQUEST_NOT_FOUND' });
      if (['EXECUTED', 'REJECTED', 'CANCELLED'].includes(request.status)) {
        throw new ConflictException({ code: 'RESCHEDULE_REQUEST_NOT_EXECUTABLE' });
      }

      const sourcePreviews = await tx.$queryRawUnsafe<Array<{ departure_id: string }>>(
        'SELECT source.departure_id::text AS departure_id ' +
          'FROM booking_reschedule_request_participants item ' +
          'JOIN booking_participant_departure_assignments source ON source.id = item.source_assignment_id ' +
          "WHERE item.request_id = $1::uuid AND item.status <> 'EXECUTED'",
        request.id,
      );
      const departureIds = [
        ...new Set([...sourcePreviews.map((row) => row.departure_id), request.target_departure_id]),
      ].sort();
      await tx.$queryRawUnsafe(
        'SELECT id FROM departures WHERE id = ANY($1::uuid[]) ORDER BY id FOR UPDATE',
        departureIds,
      );
      const booking = await this.loadBooking(tx, bookingId, true);
      const rows = await tx.$queryRawUnsafe<
        Array<{
          request_participant_id: string;
          participant_id: string;
          participant_reference: string;
          participant_status: string;
          source_assignment_id: string;
          source_departure_id: string;
          source_starts_at: Date;
          source_assignment_status: string;
          source_membership_active: boolean;
          reschedule_used: boolean;
          request_window: string;
        }>
      >(
        'SELECT item.id::text AS request_participant_id, participant.id::text AS participant_id, ' +
          'participant.participant_reference, participant.status AS participant_status, ' +
          'item.source_assignment_id::text AS source_assignment_id, source.departure_id::text AS source_departure_id, ' +
          'source_departure.starts_at AS source_starts_at, source.status AS source_assignment_status, item.request_window, ' +
          'EXISTS (SELECT 1 FROM capacity_allocation_participants membership ' +
          'JOIN capacity_allocations allocation ON allocation.id = membership.capacity_allocation_id ' +
          'WHERE membership.assignment_id = source.id AND membership.booking_participant_id = participant.id ' +
          "AND membership.status = 'ACTIVE' AND allocation.status = 'ACTIVE' AND allocation.departure_id = source.departure_id) AS source_membership_active, " +
          'EXISTS (SELECT 1 FROM booking_participant_departure_assignments used ' +
          'WHERE used.booking_participant_id = participant.id AND used.reschedule_request_id IS NOT NULL) AS reschedule_used ' +
          'FROM booking_reschedule_request_participants item ' +
          'JOIN booking_participants participant ON participant.id = item.booking_participant_id AND participant.booking_id = item.booking_id ' +
          'JOIN booking_participant_departure_assignments source ON source.id = item.source_assignment_id ' +
          'JOIN departures source_departure ON source_departure.id = source.departure_id ' +
          "WHERE item.request_id = $1::uuid AND item.status IN ('ELIGIBLE', 'AWAITING_PAYMENT') " +
          'ORDER BY source.departure_id, participant.id FOR UPDATE OF item, participant, source',
        request.id,
      );
      const lockedRequests = await tx.$queryRawUnsafe<
        Array<{
          id: string;
          target_departure_id: string;
          status: string;
          approved_by_user_id: string | null;
          request_received_at: Date;
          recorded_at: Date;
        }>
      >(
        'SELECT id::text AS id, target_departure_id::text AS target_departure_id, status, ' +
          'approved_by_user_id::text AS approved_by_user_id, request_received_at, recorded_at ' +
          'FROM booking_reschedule_requests WHERE id = $1::uuid FOR UPDATE',
        request.id,
      );
      const lockedRequest = lockedRequests[0];
      if (!lockedRequest) throw new NotFoundException({ code: 'RESCHEDULE_REQUEST_NOT_FOUND' });
      const target = await this.loadTarget(
        tx,
        lockedRequest.target_departure_id,
        booking.meeting_point_id,
      );
      const obligation = await this.lockObligation(tx, bookingId);
      const shares = await this.payments.getRemainingActiveParticipantShares(
        tx as never,
        bookingId,
      );
      const remaining = new Map(shares.map((item) => [item.participantId, item.amountMinor]));
      const paymentStates = await this.loadPaymentStates(
        tx,
        obligation.payment_obligation_id,
        rows.map((row) => row.participant_id),
      );
      const paymentReferences = await this.loadParticipantPaymentReferences(
        tx,
        bookingId,
        rows.map((row) => row.participant_id),
      );
      const targetReason = this.targetIneligibility(booking, target);
      const nearDeadline = isRescheduleTargetAtOrWithinH3(target.starts_at, new Date());
      const executable: Array<{
        row: (typeof rows)[number];
        remainingMinor: bigint;
        assignmentId: string;
        balanceDueAt: Date | null;
      }> = [];
      const results: Array<Record<string, unknown>> = [];

      for (const row of rows) {
        const remainingMinor = remaining.get(row.participant_id) ?? 0n;
        let blockedReason: string | null = null;
        if (booking.status !== 'CONFIRMED') blockedReason = 'BOOKING_NOT_CONFIRMED';
        else if (row.participant_status !== 'ACTIVE') blockedReason = 'PARTICIPANT_NOT_ACTIVE';
        else if (row.source_assignment_status !== 'ACTIVE')
          blockedReason = 'SOURCE_ASSIGNMENT_NOT_ACTIVE';
        else if (!row.source_membership_active) blockedReason = 'CAPACITY_MEMBERSHIP_MISSING';
        else if (row.reschedule_used) blockedReason = 'RESCHEDULE_ALREADY_USED';
        else if (row.source_starts_at.getTime() <= Date.now())
          blockedReason = 'SOURCE_DEPARTURE_PASSED';
        else if (row.source_departure_id === target.id)
          blockedReason = 'ALREADY_ON_TARGET_DEPARTURE';
        else if (targetReason) blockedReason = targetReason;
        else if (row.request_window === 'ADMIN_EXCEPTION' && !lockedRequest.approved_by_user_id)
          blockedReason = 'ADMIN_EXCEPTION_APPROVAL_MISSING';
        else if (this.hasUnresolvedPayment(paymentStates, row.participant_id))
          blockedReason = 'PAYMENT_ATTEMPT_UNRESOLVED';
        else if (nearDeadline && remainingMinor > 0n) blockedReason = 'BALANCE_PAYMENT_REQUIRED';

        if (blockedReason) {
          const status = ['BALANCE_PAYMENT_REQUIRED', 'PAYMENT_ATTEMPT_UNRESOLVED'].includes(
            blockedReason,
          )
            ? 'AWAITING_PAYMENT'
            : 'BLOCKED';
          await tx.$executeRawUnsafe(
            'UPDATE booking_reschedule_request_participants SET status = $2, blocked_reason = $3, remaining_amount = $4::numeric ' +
              "WHERE id = $1::uuid AND status <> 'EXECUTED'",
            row.request_participant_id,
            status,
            blockedReason,
            minorUnitsToMoney(remainingMinor),
          );
          await this.audit.record(tx, {
            actorType: 'HUMAN',
            actorUserId,
            action: 'BOOKING_PARTICIPANT_RESCHEDULE_BLOCKED',
            entityType: 'BOOKING_PARTICIPANT',
            entityId: row.participant_id,
            outcome: 'DENIED',
            requestId: context.requestId,
            sourceIp: context.sourceIp,
            userAgent: context.userAgent,
            reason: blockedReason,
            metadata: {
              bookingId,
              participantReference: row.participant_reference,
              sourceDepartureId: row.source_departure_id,
              targetDepartureId: target.id,
              rescheduleRequestReference: requestReference,
              requestWindow: row.request_window,
              remainingAmount: minorUnitsToMoney(remainingMinor),
              paymentTransactionReferences: paymentReferences.get(row.participant_id) ?? [],
              requestReceivedAt: lockedRequest.request_received_at.toISOString(),
              recordedAt: lockedRequest.recorded_at.toISOString(),
            },
          });
          results.push({
            participantReference: row.participant_reference,
            status,
            reason: blockedReason,
          });
          continue;
        }
        executable.push({
          row,
          remainingMinor,
          assignmentId: randomUUID(),
          balanceDueAt:
            booking.payment_plan === 'DEPOSIT_AND_BALANCE'
              ? h3PaymentDeadlineJakarta(target.starts_at)
              : null,
        });
      }

      if (executable.length > 0) {
        const existingTarget = await tx.$queryRawUnsafe<Array<{ id: string }>>(
          'SELECT id::text AS id FROM capacity_allocations WHERE booking_id = $1::uuid ' +
            "AND departure_id = $2::uuid AND status = 'ACTIVE' LIMIT 1",
          bookingId,
          target.id,
        );
        const requiredUnits =
          target.capacity_unit === 'PARTICIPANT'
            ? executable.length
            : existingTarget.length > 0
              ? 0
              : 1;
        if (target.capacity_total - target.capacity_allocated < requiredUnits) {
          for (const item of executable) {
            await tx.$executeRawUnsafe(
              "UPDATE booking_reschedule_request_participants SET status = 'BLOCKED', blocked_reason = 'TARGET_CAPACITY_UNAVAILABLE' " +
                "WHERE id = $1::uuid AND status <> 'EXECUTED'",
              item.row.request_participant_id,
            );
            await this.audit.record(tx, {
              actorType: 'HUMAN',
              actorUserId,
              action: 'BOOKING_PARTICIPANT_RESCHEDULE_BLOCKED',
              entityType: 'BOOKING_PARTICIPANT',
              entityId: item.row.participant_id,
              outcome: 'DENIED',
              requestId: context.requestId,
              sourceIp: context.sourceIp,
              userAgent: context.userAgent,
              reason: 'TARGET_CAPACITY_UNAVAILABLE',
              metadata: {
                bookingId,
                participantReference: item.row.participant_reference,
                sourceDepartureId: item.row.source_departure_id,
                targetDepartureId: target.id,
                rescheduleRequestReference: requestReference,
                requestWindow: item.row.request_window,
                remainingAmount: minorUnitsToMoney(item.remainingMinor),
                paymentTransactionReferences: paymentReferences.get(item.row.participant_id) ?? [],
                requestReceivedAt: lockedRequest.request_received_at.toISOString(),
                recordedAt: lockedRequest.recorded_at.toISOString(),
              },
            });
            results.push({
              participantReference: item.row.participant_reference,
              status: 'BLOCKED',
              reason: 'TARGET_CAPACITY_UNAVAILABLE',
            });
          }
          executable.length = 0;
        }
      }

      if (executable.length > 0) {
        // The database enforces one ACTIVE assignment and one ACTIVE capacity membership
        // per participant. Release the source first; the surrounding transaction keeps
        // the move atomic and rolls the release back if target allocation fails.
        for (const item of executable) {
          const released = await this.capacity.releaseParticipantMembership(tx as never, {
            assignmentId: item.row.source_assignment_id,
            participantId: item.row.participant_id,
          });
          if (!released.released)
            throw new ConflictException({ code: 'RESCHEDULE_SOURCE_CAPACITY_MEMBERSHIP_MISSING' });
        }
        for (const item of executable) {
          const sequenceRows = await tx.$queryRawUnsafe<Array<{ assignment_sequence: number }>>(
            'SELECT COALESCE(MAX(assignment_sequence), 0)::integer + 1 AS assignment_sequence ' +
              'FROM booking_participant_departure_assignments WHERE booking_participant_id = $1::uuid',
            item.row.participant_id,
          );
          const assignmentSequence = sequenceRows[0]?.assignment_sequence;
          if (!assignmentSequence || assignmentSequence < 2) {
            throw new ConflictException({ code: 'RESCHEDULE_ASSIGNMENT_SEQUENCE_INVALID' });
          }
          await tx.$executeRawUnsafe(
            'INSERT INTO booking_participant_departure_assignments (' +
              'id, booking_id, booking_participant_id, departure_id, assignment_sequence, status, balance_due_at, reschedule_request_id, assigned_at' +
              ") VALUES ($1::uuid, $2::uuid, $3::uuid, $4::uuid, $5::integer, 'ACTIVE', $6::timestamptz, $7::uuid, clock_timestamp())",
            item.assignmentId,
            bookingId,
            item.row.participant_id,
            target.id,
            assignmentSequence,
            item.balanceDueAt,
            request.id,
          );
        }
        await this.capacity.joinCohort(tx as never, {
          departureId: target.id,
          bookingId,
          capacityUnit: target.capacity_unit,
          participants: executable.map((item) => ({
            participantId: item.row.participant_id,
            assignmentId: item.assignmentId,
          })),
        });
        for (const item of executable) {
          await tx.$executeRawUnsafe(
            "UPDATE booking_reschedule_request_participants SET status = 'EXECUTED', target_assignment_id = $2::uuid, " +
              'blocked_reason = NULL, remaining_amount = $3::numeric, executed_at = clock_timestamp() WHERE id = $1::uuid',
            item.row.request_participant_id,
            item.assignmentId,
            minorUnitsToMoney(item.remainingMinor),
          );
          await this.outbox.enqueue(tx, {
            deduplicationKey: 'booking.participant.rescheduled:' + item.row.participant_id,
            eventType: 'booking.participant.rescheduled.v1',
            eventVersion: 1,
            aggregateType: 'BOOKING_PARTICIPANT',
            aggregateId: item.row.participant_id,
            payload: {
              bookingId,
              participantId: item.row.participant_id,
              participantReference: item.row.participant_reference,
              sourceDepartureId: item.row.source_departure_id,
              targetDepartureId: target.id,
              rescheduleRequestReference: requestReference,
            },
          });
          await this.audit.record(tx, {
            actorType: 'HUMAN',
            actorUserId,
            action: 'BOOKING_PARTICIPANT_RESCHEDULED',
            entityType: 'BOOKING_PARTICIPANT',
            entityId: item.row.participant_id,
            outcome: 'SUCCESS',
            requestId: context.requestId,
            sourceIp: context.sourceIp,
            userAgent: context.userAgent,
            metadata: {
              bookingId,
              participantReference: item.row.participant_reference,
              sourceDepartureId: item.row.source_departure_id,
              targetDepartureId: target.id,
              assignmentId: item.assignmentId,
              rescheduleRequestId: request.id,
              requestWindow: item.row.request_window,
              requestReceivedAt: lockedRequest.request_received_at.toISOString(),
              recordedAt: lockedRequest.recorded_at.toISOString(),
              paymentTransactionReferences: paymentReferences.get(item.row.participant_id) ?? [],
            },
          });
          results.push({
            participantReference: item.row.participant_reference,
            status: 'EXECUTED',
            targetDepartureId: target.id,
          });
        }
      }

      const statusRows = await tx.$queryRawUnsafe<Array<{ status: string; count: number }>>(
        'SELECT status, count(*)::integer AS count FROM booking_reschedule_request_participants ' +
          'WHERE request_id = $1::uuid GROUP BY status',
        request.id,
      );
      const statusCounts = new Map(statusRows.map((row) => [row.status, row.count]));
      const executedCount = statusCounts.get('EXECUTED') ?? 0;
      const outstandingCount =
        (statusCounts.get('ELIGIBLE') ?? 0) +
        (statusCounts.get('AWAITING_PAYMENT') ?? 0) +
        (statusCounts.get('BLOCKED') ?? 0);
      const requestStatus =
        outstandingCount === 0
          ? 'EXECUTED'
          : executedCount > 0
            ? 'PARTIALLY_EXECUTED'
            : (statusCounts.get('AWAITING_PAYMENT') ?? 0) > 0
              ? 'AWAITING_PAYMENT'
              : 'REJECTED';
      await tx.$executeRawUnsafe(
        'UPDATE booking_reschedule_requests SET status = $2 WHERE id = $1::uuid',
        request.id,
        requestStatus,
      );
      const response = {
        rescheduleRequestReference: requestReference,
        status: requestStatus,
        participants: results,
      };
      await tx.$executeRawUnsafe(
        'INSERT INTO idempotency_records (scope, idempotency_key, request_hash, response_reference, response_snapshot, expires_at) ' +
          "VALUES ($1, $2, $3, $4::uuid, $5::jsonb, clock_timestamp() + INTERVAL '24 hours')",
        EXECUTE_SCOPE,
        key,
        requestHash,
        request.id,
        JSON.stringify(response),
      );
      await this.audit.record(tx, {
        actorType: 'HUMAN',
        actorUserId,
        action: 'BOOKING_RESCHEDULE_EXECUTED',
        entityType: 'BOOKING_RESCHEDULE_REQUEST',
        entityId: request.id,
        outcome: 'SUCCESS',
        requestId: context.requestId,
        sourceIp: context.sourceIp,
        userAgent: context.userAgent,
        metadata: {
          bookingId,
          requestReference,
          status: requestStatus,
          executedCount,
          requestReceivedAt: lockedRequest.request_received_at.toISOString(),
          recordedAt: lockedRequest.recorded_at.toISOString(),
        },
      });
      return response;
    });
  }

  private async loadBooking(tx: Tx, bookingId: string, lock: boolean): Promise<BookingRow> {
    const rows = await tx.$queryRawUnsafe<BookingRow[]>(
      'SELECT booking.id::text AS id, booking.booking_reference, booking.status, booking.travel_product_id::text AS travel_product_id, ' +
        'booking.price_package_id::text AS price_package_id, booking.meeting_point_id::text AS meeting_point_id, ' +
        'booking.currency, booking.created_at, obligation.payment_plan, obligation.id::text AS payment_obligation_id ' +
        'FROM bookings booking JOIN payment_obligations obligation ON obligation.booking_id = booking.id ' +
        'WHERE booking.id = $1::uuid ' +
        (lock ? 'FOR UPDATE OF booking' : 'LIMIT 1'),
      bookingId,
    );
    if (!rows[0]) throw new NotFoundException({ code: 'BOOKING_NOT_FOUND' });
    return rows[0];
  }

  private async loadSelectedParticipants(
    tx: Tx,
    bookingId: string,
    references: string[],
    lock: boolean,
  ): Promise<ParticipantRow[]> {
    return tx.$queryRawUnsafe<ParticipantRow[]>(
      'SELECT participant.id::text AS id, participant.participant_reference, participant.status AS participant_status, ' +
        'assignment.id::text AS source_assignment_id, assignment.departure_id::text AS source_departure_id, ' +
        'departure.departure_reference AS source_departure_reference, departure.starts_at AS source_starts_at, ' +
        'assignment.balance_due_at AS source_balance_due_at, assignment.status AS source_assignment_status, ' +
        'EXISTS (SELECT 1 FROM capacity_allocation_participants membership ' +
        'JOIN capacity_allocations allocation ON allocation.id = membership.capacity_allocation_id ' +
        'WHERE membership.assignment_id = assignment.id AND membership.booking_participant_id = participant.id ' +
        "AND membership.status = 'ACTIVE' AND allocation.status = 'ACTIVE' AND allocation.departure_id = assignment.departure_id) AS source_membership_active, " +
        'EXISTS (SELECT 1 FROM booking_participant_departure_assignments used ' +
        'WHERE used.booking_participant_id = participant.id AND used.reschedule_request_id IS NOT NULL) AS reschedule_used ' +
        'FROM booking_participants participant ' +
        'JOIN booking_participant_departure_assignments assignment ' +
        "ON assignment.booking_participant_id = participant.id AND assignment.booking_id = participant.booking_id AND assignment.status = 'ACTIVE' " +
        'JOIN departures departure ON departure.id = assignment.departure_id ' +
        'WHERE participant.booking_id = $1::uuid AND participant.participant_reference = ANY($2::varchar[]) ' +
        'ORDER BY assignment.departure_id, participant.id ' +
        (lock ? 'FOR UPDATE OF participant, assignment' : ''),
      bookingId,
      references,
    );
  }

  private async loadTarget(
    tx: Tx,
    departureId: string,
    meetingPointId: string,
  ): Promise<DepartureRow> {
    const rows = await tx.$queryRawUnsafe<DepartureRow[]>(
      'SELECT departure.id::text AS id, departure.travel_product_id::text AS travel_product_id, ' +
        'departure.price_package_id::text AS price_package_id, departure.starts_at, departure.status, ' +
        'departure.booking_opens_at, departure.booking_closes_at, departure.capacity_unit, departure.capacity_total, departure.capacity_allocated, ' +
        'product.status AS product_status, product.availability_status, ' +
        'EXISTS (SELECT 1 FROM departure_meeting_points meeting WHERE meeting.departure_id = departure.id ' +
        'AND meeting.meeting_point_id = $2::uuid AND meeting.travel_product_id = departure.travel_product_id ' +
        'AND meeting.price_package_id = departure.price_package_id) AS meeting_point_compatible ' +
        'FROM departures departure JOIN travel_products product ON product.id = departure.travel_product_id ' +
        'WHERE departure.id = $1::uuid LIMIT 1',
      departureId,
      meetingPointId,
    );
    if (!rows[0]) throw new NotFoundException({ code: 'TARGET_DEPARTURE_NOT_FOUND' });
    return rows[0];
  }

  private targetIneligibility(booking: BookingRow, target: DepartureRow): string | null {
    const now = Date.now();
    if (target.travel_product_id !== booking.travel_product_id) return 'TARGET_TRIP_MISMATCH';
    if (target.price_package_id !== booking.price_package_id) return 'TARGET_PACKAGE_MISMATCH';
    if (
      target.status !== 'PUBLISHED' ||
      target.product_status !== 'PUBLISHED' ||
      target.availability_status !== 'ON'
    )
      return 'TARGET_NOT_BOOKABLE';
    if (
      target.booking_opens_at.getTime() > now ||
      target.booking_closes_at.getTime() <= now ||
      target.starts_at.getTime() <= now
    )
      return 'TARGET_BOOKING_WINDOW_CLOSED';
    if (!target.meeting_point_compatible) return 'TARGET_MEETING_POINT_INCOMPATIBLE';
    return null;
  }

  private async lockObligation(
    tx: Tx,
    bookingId: string,
  ): Promise<{ payment_obligation_id: string }> {
    const rows = await tx.$queryRawUnsafe<Array<{ payment_obligation_id: string }>>(
      'SELECT id::text AS payment_obligation_id FROM payment_obligations WHERE booking_id = $1::uuid FOR UPDATE',
      bookingId,
    );
    if (!rows[0]) throw new NotFoundException({ code: 'PAYMENT_OBLIGATION_NOT_FOUND' });
    return rows[0];
  }

  private async loadParticipantPaymentReferences(
    tx: Tx,
    bookingId: string,
    participantIds: string[],
  ): Promise<Map<string, string[]>> {
    const rows = await tx.$queryRawUnsafe<
      Array<{ participant_id: string; transaction_references: string[] }>
    >(
      'SELECT ranked.participant_id::text AS participant_id, ' +
        'array_agg(ranked.transaction_reference ORDER BY ranked.received_at DESC) AS transaction_references ' +
        'FROM (' +
        'SELECT allocation.booking_participant_id AS participant_id, transaction.transaction_reference, transaction.received_at, ' +
        'row_number() OVER (PARTITION BY allocation.booking_participant_id ORDER BY transaction.received_at DESC) AS row_number ' +
        'FROM payment_transaction_participant_allocations allocation ' +
        'JOIN payment_transactions transaction ON transaction.id = allocation.payment_transaction_id ' +
        'WHERE allocation.booking_id = $1::uuid AND allocation.booking_participant_id = ANY($2::uuid[])' +
        ') ranked WHERE ranked.row_number <= 5 GROUP BY ranked.participant_id',
      bookingId,
      participantIds,
    );
    return new Map(rows.map((row) => [row.participant_id, row.transaction_references]));
  }

  private async loadPaymentStates(
    tx: Tx,
    obligationId: string,
    participantIds: string[],
  ): Promise<PaymentStateRow[]> {
    return tx.$queryRawUnsafe<PaymentStateRow[]>(
      'SELECT attempt.booking_participant_id::text AS booking_participant_id, attempt.status, exception.status AS exception_status ' +
        'FROM payment_attempts attempt LEFT JOIN payment_exceptions exception ON exception.payment_attempt_id = attempt.id ' +
        "WHERE attempt.payment_obligation_id = $1::uuid AND attempt.payment_stage = 'BALANCE' " +
        'AND (attempt.booking_participant_id IS NULL OR attempt.booking_participant_id = ANY($2::uuid[]))',
      obligationId,
      participantIds,
    );
  }

  private hasUnresolvedPayment(states: PaymentStateRow[], participantId: string): boolean {
    return states.some(
      (state) =>
        (state.booking_participant_id === null || state.booking_participant_id === participantId) &&
        (UNRESOLVED_ATTEMPTS.has(state.status) ||
          (['EXCEPTION', 'LATE_SUCCESS'].includes(state.status) &&
            state.exception_status !== 'RESOLVED' &&
            state.exception_status !== 'REJECTED')),
    );
  }

  private async lockIdempotency(tx: Tx, scope: string, key: string, requestHash: string) {
    await tx.$queryRawUnsafe<Array<{ locked: number }>>(
      'SELECT 1::integer AS locked FROM (SELECT pg_advisory_xact_lock(hashtextextended($1, 0))) AS advisory_lock',
      scope + ':' + key,
    );
    const existing = await tx.$queryRawUnsafe<IdempotencyRow[]>(
      'SELECT request_hash, response_reference::text AS response_reference, response_snapshot, expires_at ' +
        'FROM idempotency_records WHERE scope = $1 AND idempotency_key = $2 FOR UPDATE',
      scope,
      key,
    );
    if (!existing[0]) return null;
    if (existing[0].request_hash !== requestHash)
      throw new ConflictException({ code: 'IDEMPOTENCY_CONFLICT' });
    if (existing[0].expires_at && existing[0].expires_at <= new Date())
      throw new ConflictException({ code: 'IDEMPOTENCY_KEY_EXPIRED' });
    if (!existing[0].response_snapshot)
      throw new ConflictException({ code: 'IDEMPOTENCY_RESPONSE_UNAVAILABLE' });
    return existing[0].response_snapshot;
  }

  private validateIdempotencyKey(value: string | undefined): string {
    if (!value || value.length < 16 || value.length > 128 || !/^[\x21-\x7E]+$/.test(value)) {
      throw new BadRequestException({ code: 'IDEMPOTENCY_KEY_REQUIRED' });
    }
    return value;
  }

  private hash(value: unknown): string {
    return createHash('sha256').update(JSON.stringify(value)).digest('hex');
  }

  private isUuid(value: string): boolean {
    return /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(value);
  }
}
