import {
  BadRequestException,
  ConflictException,
  Injectable,
  InternalServerErrorException,
  NotFoundException,
} from '@nestjs/common';
import { createHash, createHmac, randomUUID, timingSafeEqual } from 'node:crypto';
import type { Response } from 'express';
import { PrismaService } from '@zirocraft/database';
import { auditRequestContext } from '../../common/request-context.js';
import type { ApiRequest } from '../../common/request-context.js';
import { AuditService } from '../identity-access/audit/audit.service.js';
import { CsrfTokenService } from '../identity-access/security/csrf-token.service.js';
import { DeparturePublicService } from '../scheduling/departure-public.service.js';
import {
  buildCheckoutContextCookie,
  checkoutContextCookieName,
  type CreateCheckoutContextDto,
} from './checkout-context.dto.js';
import { jakartaCalendarDaysBeforeDeparture } from './calendar-policy.js';

const IDEMPOTENCY_SCOPE = 'public.checkout.context.create';

type IdempotencyRow = {
  request_hash: string;
  response_reference: string;
  expires_at: Date | null;
  is_expired: boolean;
};
type ContextRow = {
  checkout_kind: string;
  departure_id: string | null;
  participant_count: number;
  status: string;
  booking_id: string | null;
  context_token_hash: Uint8Array;
  expires_at: Date;
  absolute_expires_at: Date;
};
type SlotRow = { id: string; slot_number: number };
type LockedContextRow = {
  id: string;
  checkout_kind: string;
  departure_id: string | null;
  participant_count: number;
  status: string;
  booking_id: string | null;
  expires_at: Date;
  absolute_expires_at: Date;
};
type LockedSlotRow = { id: string; slot_number: number; booking_id: string | null };
type ExpiryRow = { expires_at: Date; absolute_expires_at: Date };
type CheckoutContextTransaction = Pick<
  PrismaService,
  '$queryRawUnsafe' | '$executeRawUnsafe' | '$executeRaw'
>;
type CreatedContext = {
  contextId: string;
  checkoutKind: string;
  departureId: string;
  participantCount: number;
  participantSlots: Array<{ checkoutParticipantSlotId: string; slotNumber: number }>;
  expiresAt: Date;
  absoluteExpiresAt: Date;
  token: string;
};

@Injectable()
export class CheckoutContextService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly departures: DeparturePublicService,
    private readonly audit: AuditService,
    private readonly csrf: CsrfTokenService,
  ) {}

  async create(
    body: CreateCheckoutContextDto,
    idempotencyKey: string | undefined,
    request: ApiRequest,
    response: Response,
  ) {
    const key = this.validateIdempotencyKey(idempotencyKey);
    this.validateBody(body);

    const requestHash = createHash('sha256')
      .update(
        JSON.stringify({
          checkoutKind: body.checkoutKind,
          departureId: body.departureId,
          participantCount: body.participantCount,
        }),
      )
      .digest('hex');
    const requestContext = auditRequestContext(request);
    const prior = await this.prisma.$queryRawUnsafe<IdempotencyRow[]>(
      'SELECT request_hash, response_reference::text AS response_reference, expires_at, ' +
        '(expires_at IS NOT NULL AND expires_at <= clock_timestamp()) AS is_expired ' +
        'FROM idempotency_records WHERE scope = $1 AND idempotency_key = $2',
      IDEMPOTENCY_SCOPE,
      key,
    );
    if (!prior[0]) await this.assertDepartureEligible(body);

    const created = await this.prisma.$transaction(async (tx) => {
      await tx.$queryRawUnsafe(
        'SELECT pg_advisory_xact_lock(hashtextextended($1, 0)) IS NULL AS acquired',
        IDEMPOTENCY_SCOPE + ':' + key,
      );

      const existing = await tx.$queryRawUnsafe<IdempotencyRow[]>(
        'SELECT request_hash, response_reference::text AS response_reference, expires_at, ' +
          '(expires_at IS NOT NULL AND expires_at <= clock_timestamp()) AS is_expired ' +
          'FROM idempotency_records WHERE scope = $1 AND idempotency_key = $2 FOR UPDATE',
        IDEMPOTENCY_SCOPE,
        key,
      );

      if (existing[0]) {
        if (existing[0].request_hash !== requestHash) {
          throw new ConflictException({ code: 'IDEMPOTENCY_KEY_REUSED' });
        }
        if (existing[0].is_expired) {
          throw new ConflictException({ code: 'IDEMPOTENCY_KEY_EXPIRED' });
        }
        return this.replayExisting(tx, existing[0].response_reference, body);
      }

      await this.assertAvailabilityForCheckout(tx, body.departureId);

      const contextId = randomUUID();
      const token = this.createContextToken(contextId);
      const tokenHash = this.hashContextToken(token);
      const rows = await tx.$queryRawUnsafe<ExpiryRow[]>(
        'INSERT INTO public_checkout_contexts (' +
          'id, context_token_hash, checkout_kind, departure_id, participant_count, status, ' +
          'expires_at, absolute_expires_at, last_activity_at, created_at, updated_at' +
          ') VALUES (' +
          '$1::uuid, $2, $3, $4::uuid, $5, $6, ' +
          "clock_timestamp() + INTERVAL '30 minutes', " +
          "clock_timestamp() + INTERVAL '2 hours', " +
          'clock_timestamp(), clock_timestamp(), clock_timestamp()' +
          ') RETURNING expires_at, absolute_expires_at',
        contextId,
        tokenHash,
        body.checkoutKind,
        body.departureId,
        body.participantCount,
        'ACTIVE',
      );
      if (!rows[0])
        throw new InternalServerErrorException({ code: 'CHECKOUT_CONTEXT_CREATE_FAILED' });

      const slots = await tx.$queryRawUnsafe<SlotRow[]>(
        'INSERT INTO checkout_participant_slots (checkout_context_id, slot_number) ' +
          'SELECT $1::uuid, slot_number FROM generate_series(1, $2::integer) AS slot_number ' +
          'RETURNING id::text AS id, slot_number',
        contextId,
        body.participantCount,
      );

      await tx.$executeRawUnsafe(
        'INSERT INTO idempotency_records (scope, idempotency_key, request_hash, response_reference, expires_at) ' +
          "VALUES ($1, $2, $3, $4::uuid, clock_timestamp() + INTERVAL '24 hours')",
        IDEMPOTENCY_SCOPE,
        key,
        requestHash,
        contextId,
      );

      await this.audit.record(tx, {
        actorType: 'BOOTSTRAP',
        actorReference: 'public-checkout-context',
        action: 'PUBLIC_CHECKOUT_CONTEXT_CREATED',
        entityType: 'PUBLIC_CHECKOUT_CONTEXT',
        entityId: contextId,
        outcome: 'SUCCESS',
        requestId: requestContext.requestId,
        sourceIp: requestContext.sourceIp,
        userAgent: requestContext.userAgent,
        metadata: {
          checkoutKind: body.checkoutKind,
          departureId: body.departureId,
          participantCount: body.participantCount,
        },
      });

      return {
        contextId,
        checkoutKind: body.checkoutKind,
        departureId: body.departureId,
        participantCount: body.participantCount,
        participantSlots: slots
          .sort((left, right) => left.slot_number - right.slot_number)
          .map((slot) => ({
            checkoutParticipantSlotId: slot.id,
            slotNumber: slot.slot_number,
          })),
        expiresAt: rows[0].expires_at,
        absoluteExpiresAt: rows[0].absolute_expires_at,
        token,
      } satisfies CreatedContext;
    });

    response.setHeader(
      'Set-Cookie',
      buildCheckoutContextCookie(created.token, created.absoluteExpiresAt),
    );
    return {
      contextId: created.contextId,
      checkoutKind: created.checkoutKind,
      departureId: created.departureId,
      participantCount: created.participantCount,
      participantSlots: created.participantSlots,
      expiresAt: created.expiresAt.toISOString(),
      absoluteExpiresAt: created.absoluteExpiresAt.toISOString(),
      csrfToken: this.csrf.createForCookie(checkoutContextCookieName(), created.token),
    };
  }

  async lockForBooking(
    tx: CheckoutContextTransaction,
    token: string,
    expectedKind: CreateCheckoutContextDto['checkoutKind'],
    expectedDepartureId: string,
    expectedParticipantCount: number,
    expectedSlotIds: string[],
    options: { allowCompleted?: boolean; expectedBookingId?: string } = {},
  ) {
    if (
      !/^[A-Za-z0-9_-]{43}$/.test(token) ||
      Buffer.from(token, 'base64url').length !== 32 ||
      !/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(
        expectedDepartureId,
      ) ||
      !Number.isSafeInteger(expectedParticipantCount) ||
      expectedParticipantCount < 1 ||
      expectedSlotIds.length !== expectedParticipantCount ||
      expectedSlotIds.some(
        (id) => !/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(id),
      ) ||
      new Set(expectedSlotIds).size !== expectedSlotIds.length
    ) {
      throw new BadRequestException({ code: 'CHECKOUT_CONTEXT_REQUEST_INVALID' });
    }

    const contexts = await tx.$queryRawUnsafe<LockedContextRow[]>(
      'SELECT id::text AS id, checkout_kind, departure_id::text AS departure_id, ' +
        'participant_count, status, booking_id::text AS booking_id, expires_at, absolute_expires_at ' +
        'FROM public_checkout_contexts WHERE context_token_hash = $1 FOR UPDATE',
      this.hashContextToken(token),
    );
    const context = contexts[0];
    if (!context) throw new NotFoundException({ code: 'CHECKOUT_CONTEXT_NOT_FOUND' });

    const isActive = context.status === 'ACTIVE' && context.booking_id === null;
    const isCompletedReplay =
      context.status === 'COMPLETED' &&
      options.allowCompleted === true &&
      options.expectedBookingId !== undefined &&
      context.booking_id === options.expectedBookingId;
    if (
      (!isActive && !isCompletedReplay) ||
      context.checkout_kind !== expectedKind ||
      context.departure_id !== expectedDepartureId ||
      context.participant_count !== expectedParticipantCount
    ) {
      throw new ConflictException({ code: 'CHECKOUT_CONTEXT_NOT_USABLE' });
    }

    if (isActive) await this.assertAvailabilityForCheckout(tx, expectedDepartureId);

    const refreshed = await tx.$queryRawUnsafe<ExpiryRow[]>(
      'UPDATE public_checkout_contexts ' +
        "SET expires_at = LEAST(clock_timestamp() + INTERVAL '30 minutes', absolute_expires_at), " +
        'last_activity_at = clock_timestamp(), updated_at = clock_timestamp() ' +
        'WHERE id = $1::uuid AND status = $2 ' +
        'AND expires_at > clock_timestamp() AND absolute_expires_at > clock_timestamp() ' +
        'RETURNING expires_at, absolute_expires_at',
      context.id,
      context.status,
    );
    if (!refreshed[0]) throw new ConflictException({ code: 'CHECKOUT_CONTEXT_EXPIRED' });

    const slots = await tx.$queryRawUnsafe<LockedSlotRow[]>(
      'SELECT slot.id::text AS id, slot.slot_number, participant.booking_id::text AS booking_id ' +
        'FROM checkout_participant_slots slot ' +
        'LEFT JOIN booking_participants participant ' +
        'ON participant.checkout_participant_slot_id = slot.id ' +
        'WHERE slot.checkout_context_id = $1::uuid ' +
        'ORDER BY slot.slot_number FOR UPDATE OF slot',
      context.id,
    );
    if (
      slots.length !== expectedParticipantCount ||
      slots.some(
        (slot, index) =>
          slot.slot_number !== index + 1 ||
          !expectedSlotIds.includes(slot.id) ||
          (isActive && slot.booking_id !== null) ||
          (isCompletedReplay && slot.booking_id !== options.expectedBookingId),
      )
    ) {
      throw new ConflictException({ code: 'CHECKOUT_CONTEXT_SLOTS_NOT_USABLE' });
    }

    return {
      contextId: context.id,
      checkoutKind: context.checkout_kind,
      departureId: context.departure_id,
      participantCount: context.participant_count,
      status: context.status,
      bookingId: context.booking_id,
      expiresAt: refreshed[0].expires_at,
      absoluteExpiresAt: refreshed[0].absolute_expires_at,
      participantSlots: slots.map((slot) => ({
        checkoutParticipantSlotId: slot.id,
        slotNumber: slot.slot_number,
      })),
    };
  }

  async completeForBooking(
    tx: CheckoutContextTransaction,
    contextId: string,
    bookingId: string,
  ): Promise<void> {
    if (
      !/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(contextId) ||
      !/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(bookingId)
    ) {
      throw new BadRequestException({ code: 'CHECKOUT_CONTEXT_COMPLETION_INVALID' });
    }

    const completed = await tx.$queryRawUnsafe<Array<{ id: string }>>(
      'UPDATE public_checkout_contexts context ' +
        "SET status = 'COMPLETED', booking_id = $2::uuid, completed_at = clock_timestamp(), " +
        "expires_at = LEAST(clock_timestamp() + INTERVAL '30 minutes', absolute_expires_at), " +
        'last_activity_at = clock_timestamp(), updated_at = clock_timestamp() ' +
        "WHERE context.id = $1::uuid AND context.status = 'ACTIVE' AND context.booking_id IS NULL " +
        'AND context.expires_at > clock_timestamp() AND context.absolute_expires_at > clock_timestamp() ' +
        'AND context.participant_count = (' +
        ' SELECT COUNT(*) FROM checkout_participant_slots slot ' +
        ' WHERE slot.checkout_context_id = context.id' +
        ') ' +
        'AND context.participant_count = (' +
        ' SELECT COUNT(*) FROM checkout_participant_slots slot ' +
        ' JOIN booking_participants participant ' +
        ' ON participant.checkout_participant_slot_id = slot.id ' +
        ' WHERE slot.checkout_context_id = context.id AND participant.booking_id = $2::uuid' +
        ') ' +
        'RETURNING context.id::text AS id',
      contextId,
      bookingId,
    );
    if (!completed[0]) {
      throw new ConflictException({ code: 'CHECKOUT_CONTEXT_NOT_COMPLETABLE' });
    }
  }

  private async replayExisting(
    tx: CheckoutContextTransaction,
    contextId: string,
    body: CreateCheckoutContextDto,
  ): Promise<CreatedContext> {
    const contexts = await tx.$queryRawUnsafe<ContextRow[]>(
      'SELECT checkout_kind, departure_id::text AS departure_id, participant_count, status, ' +
        'booking_id::text AS booking_id, context_token_hash, expires_at, absolute_expires_at ' +
        'FROM public_checkout_contexts WHERE id = $1::uuid FOR UPDATE',
      contextId,
    );
    const context = contexts[0];
    if (!context) throw new InternalServerErrorException({ code: 'IDEMPOTENCY_CONTEXT_MISSING' });
    if (
      context.checkout_kind !== body.checkoutKind ||
      context.departure_id !== body.departureId ||
      context.participant_count !== body.participantCount
    ) {
      throw new InternalServerErrorException({ code: 'IDEMPOTENCY_CONTEXT_MISMATCH' });
    }

    const token = this.createContextToken(contextId);
    const expectedHash = this.hashContextToken(token);
    const storedHash = Buffer.from(context.context_token_hash);
    if (storedHash.length !== expectedHash.length || !timingSafeEqual(storedHash, expectedHash)) {
      throw new InternalServerErrorException({
        code: 'CHECKOUT_CONTEXT_CREDENTIAL_INTEGRITY_FAILED',
      });
    }

    let refreshed: ExpiryRow[];
    if (context.status === 'ACTIVE') {
      refreshed = await tx.$queryRawUnsafe<ExpiryRow[]>(
        'UPDATE public_checkout_contexts ' +
          "SET expires_at = LEAST(clock_timestamp() + INTERVAL '30 minutes', absolute_expires_at), " +
          'last_activity_at = clock_timestamp(), updated_at = clock_timestamp() ' +
          "WHERE id = $1::uuid AND status = 'ACTIVE' " +
          'AND expires_at > clock_timestamp() AND absolute_expires_at > clock_timestamp() ' +
          'RETURNING expires_at, absolute_expires_at',
        contextId,
      );
    } else if (context.status === 'COMPLETED' && context.booking_id) {
      refreshed = await tx.$queryRawUnsafe<ExpiryRow[]>(
        'SELECT expires_at, absolute_expires_at FROM public_checkout_contexts ' +
          "WHERE id = $1::uuid AND status = 'COMPLETED' AND booking_id IS NOT NULL " +
          'AND expires_at > clock_timestamp() AND absolute_expires_at > clock_timestamp()',
        contextId,
      );
    } else {
      throw new ConflictException({ code: 'CHECKOUT_CONTEXT_NOT_ACTIVE' });
    }
    if (!refreshed[0]) throw new ConflictException({ code: 'CHECKOUT_CONTEXT_EXPIRED' });

    const slots = await tx.$queryRawUnsafe<SlotRow[]>(
      'SELECT id::text AS id, slot_number FROM checkout_participant_slots ' +
        'WHERE checkout_context_id = $1::uuid ORDER BY slot_number',
      contextId,
    );
    if (slots.length !== body.participantCount) {
      throw new InternalServerErrorException({ code: 'CHECKOUT_CONTEXT_SLOT_INTEGRITY_FAILED' });
    }

    return {
      contextId,
      checkoutKind: context.checkout_kind,
      departureId: context.departure_id ?? body.departureId,
      participantCount: context.participant_count,
      participantSlots: slots.map((slot) => ({
        checkoutParticipantSlotId: slot.id,
        slotNumber: slot.slot_number,
      })),
      expiresAt: refreshed[0].expires_at,
      absoluteExpiresAt: refreshed[0].absolute_expires_at,
      token,
    };
  }

  private async assertDepartureEligible(body: CreateCheckoutContextDto): Promise<void> {
    const result = await this.departures.get(body.departureId);
    const expectedType = body.checkoutKind === 'OPEN_TRIP_BOOKING' ? 'OPEN_TRIP' : 'PRIVATE_TRIP';
    const expectedCapacityUnit = 'PARTICIPANT';
    if (
      jakartaCalendarDaysBeforeDeparture(new Date(), new Date(result.data.startsAt)) < 3 ||
      result.data.participationType !== expectedType ||
      result.data.capacityUnit !== expectedCapacityUnit ||
      result.data.packages.length === 0
    ) {
      throw new NotFoundException({ code: 'DEPARTURE_NOT_FOUND' });
    }
    const requiredCapacityUnits = body.participantCount;
    if (result.data.capacityAvailable < requiredCapacityUnits) {
      throw new ConflictException({ code: 'DEPARTURE_CAPACITY_INSUFFICIENT' });
    }
    const eligiblePackageIds = result.data.packages.map((item) => item.pricePackageId);
    const hasEligibleTier = await this.departures.hasEligibleParticipantCount(
      body.departureId,
      eligiblePackageIds,
      body.participantCount,
    );
    if (!hasEligibleTier) {
      throw new ConflictException({ code: 'DEPARTURE_PARTICIPANT_COUNT_UNAVAILABLE' });
    }
  }

  private async assertAvailabilityForCheckout(
    tx: CheckoutContextTransaction,
    departureId: string,
  ): Promise<void> {
    const rows = await tx.$queryRawUnsafe<Array<{ departure_id: string }>>(
      'SELECT departure.id::text AS departure_id ' +
        'FROM departures departure ' +
        'INNER JOIN travel_products product ON product.id = departure.travel_product_id ' +
        "WHERE departure.id = $1::uuid AND product.availability_status = 'ON' " +
        'FOR SHARE OF departure, product',
      departureId,
    );
    if (!rows[0]) throw new NotFoundException({ code: 'DEPARTURE_NOT_FOUND' });
  }

  private validateBody(body: CreateCheckoutContextDto): void {
    if (
      !body ||
      !['OPEN_TRIP_BOOKING', 'PRIVATE_TRIP_BOOKING'].includes(body.checkoutKind) ||
      !/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(
        body.departureId,
      ) ||
      !Number.isSafeInteger(body.participantCount) ||
      body.participantCount < 1
    ) {
      throw new BadRequestException({ code: 'CHECKOUT_CONTEXT_REQUEST_INVALID' });
    }
  }

  private validateIdempotencyKey(value: string | undefined): string {
    if (!value || value.length > 200 || !/^[A-Za-z0-9._:-]{8,200}$/.test(value)) {
      throw new BadRequestException({ code: 'IDEMPOTENCY_KEY_INVALID' });
    }
    return value;
  }

  private createContextToken(contextId: string): string {
    return createHmac('sha256', this.publicAccessKey())
      .update('checkout-context-token\0')
      .update(contextId)
      .digest('base64url');
  }

  private hashContextToken(token: string): Buffer {
    return createHmac('sha256', this.publicAccessKey())
      .update('checkout-context-hash\0')
      .update(token)
      .digest();
  }

  private publicAccessKey(): Buffer {
    const encoded = process.env.PUBLIC_ACCESS_TOKEN_HMAC_KEY;
    if (!encoded) throw new Error('PUBLIC_ACCESS_TOKEN_HMAC_KEY must be configured');
    const key = Buffer.from(encoded, 'base64');
    if (key.length !== 32 || key.toString('base64') !== encoded) {
      throw new Error('PUBLIC_ACCESS_TOKEN_HMAC_KEY must be a base64-encoded 32-byte key');
    }
    return key;
  }
}
