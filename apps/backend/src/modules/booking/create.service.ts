import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
  UnprocessableEntityException,
} from '@nestjs/common';
import { createHash, createHmac, randomBytes, randomUUID } from 'node:crypto';
import { PrismaService } from '@zirocraft/database';
import { auditRequestContext } from '../../common/request-context.js';
import type { ApiRequest } from '../../common/request-context.js';
import { AuditService } from '../identity-access/audit/audit.service.js';
import { CapacityAllocationService } from '../scheduling/capacity-allocation.service.js';
import { OutboxService } from '../outbox/outbox.service.js';
import { PaymentObligationService } from '../payment/obligation.service.js';
import { BookingPriceCalculator } from './price-calculator.js';
import { BookingPriceSnapshotService } from './price-snapshot.service.js';
import { CheckoutContextService } from './checkout-context.service.js';
import {
  BOOKER_ATTESTATION_VERSION,
  CreateBookingDto,
  assertCreateBookingPayload,
  assertParticipantAddressRequirement,
} from './create.dto.js';
import { ParticipantPiiEncryptionService } from './security/participant-pii-encryption.service.js';
import { BookingPiiNameSearchService } from './security/booking-pii-name-search.service.js';
import { h3PaymentDeadlineJakarta, jakartaCalendarDaysBeforeDeparture } from './calendar-policy.js';
import { WhatsAppRecipientProtectionService } from '../whatsapp/recipient-protection.service.js';

const IDEMPOTENCY_SCOPE = 'public.booking.create';
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
type BookingTransaction = Pick<
  PrismaService,
  '$queryRawUnsafe' | '$executeRawUnsafe' | '$executeRaw'
>;

type DepartureRow = {
  id: string;
  travel_product_id: string;
  participation_type: string;
  departure_status: string;
  product_status: string;
  availability_status: string;
  capacity_unit: 'PARTICIPANT' | 'GROUP';
  starts_at: Date;
  ends_at: Date;
  server_now: Date;
  booking_opens_at: Date;
  booking_closes_at: Date;
  capacity_total: number;
  capacity_allocated: number;
  content_snapshot: Record<string, unknown>;
};
type PackageTierRow = {
  package_id: string;
  package_name: string;
  package_terms: string | null;
  package_currency: string;
  package_min_participants: number;
  package_max_participants: number | null;
  tier_id: string;
  tier_min_participants: number;
  tier_max_participants: number | null;
  tier_amount: string;
  published_package: Record<string, unknown>;
  published_tier: Record<string, unknown>;
};
type MeetingPointRow = {
  id: string;
  name: string;
  address: string;
  instructions: string | null;
  currency: string;
  fee_per_participant: string;
  itinerary_variant_id: string;
  published_meeting_point: Record<string, unknown>;
  published_itinerary: Record<string, unknown>;
};
type AddOnRow = {
  add_on_id: string;
  product_add_on_id: string;
  name: string;
  pricing_unit: 'PER_PARTICIPANT' | 'PER_BOOKING' | 'PER_UNIT' | 'PER_GUIDE';
  unit_amount: string;
  currency: string;
  min_quantity: number;
  max_quantity: number | null;
};
type RefundPolicyRow = { id: string; code: string; version: number };
type IdempotencyRow = {
  request_hash: string;
  response_reference: string;
  response_snapshot: Record<string, unknown> | null;
  expires_at: Date | null;
};
type BookingReplayRow = {
  id: string;
  booking_reference: string;
  departure_id: string;
  price_package_id: string;
  participation_type_snapshot: string;
};

@Injectable()
export class CreateBookingService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly checkoutContexts: CheckoutContextService,
    private readonly calculator: BookingPriceCalculator,
    private readonly priceSnapshots: BookingPriceSnapshotService,
    private readonly paymentObligations: PaymentObligationService,
    private readonly capacity: CapacityAllocationService,
    private readonly pii: ParticipantPiiEncryptionService,
    private readonly nameSearch: BookingPiiNameSearchService,
    private readonly whatsappRecipients: WhatsAppRecipientProtectionService,
    private readonly audit: AuditService,
    private readonly outbox: OutboxService,
  ) {}

  async create(
    body: CreateBookingDto,
    idempotencyKey: string | undefined,
    checkoutToken: string | undefined,
    request: ApiRequest,
  ): Promise<{ data: Record<string, unknown>; accessCookie: string; accessToken: string }> {
    assertCreateBookingPayload(body);
    const key = this.validateIdempotencyKey(idempotencyKey);
    if (!checkoutToken) throw new ConflictException({ code: 'CHECKOUT_CONTEXT_REQUIRED' });
    const requestHash = createHash('sha256').update(this.stableStringify(body)).digest('hex');
    const requestContext = auditRequestContext(request);

    const result = await this.prisma.$transaction(async (tx) => {
      await tx.$queryRawUnsafe<Array<{ locked: number }>>(
        'SELECT 1::integer AS locked FROM (SELECT pg_advisory_xact_lock(hashtextextended($1, 0))) AS advisory_lock',
        IDEMPOTENCY_SCOPE + ':' + key,
      );
      const existing = await tx.$queryRawUnsafe<IdempotencyRow[]>(
        'SELECT request_hash, response_reference::text AS response_reference, response_snapshot, expires_at ' +
          'FROM idempotency_records WHERE scope = $1 AND idempotency_key = $2 FOR UPDATE',
        IDEMPOTENCY_SCOPE,
        key,
      );

      if (existing[0]) {
        if (existing[0].request_hash !== requestHash) {
          throw new ConflictException({ code: 'IDEMPOTENCY_CONFLICT' });
        }
        if (existing[0].expires_at && existing[0].expires_at <= new Date()) {
          throw new ConflictException({ code: 'IDEMPOTENCY_KEY_EXPIRED' });
        }
        return this.replay(tx, existing[0], body, checkoutToken);
      }

      const departure = await this.lockDeparture(tx, body.departureId);
      const packageRows = await this.lockPublishedPackageTier(
        tx,
        departure,
        body.pricePackageId,
        body.participantCount,
      );
      const packageTier = packageRows[0];
      if (!packageTier)
        throw new UnprocessableEntityException({ code: 'BOOKING_PACKAGE_NOT_ELIGIBLE' });

      const context = await this.checkoutContexts.lockForBooking(
        tx,
        checkoutToken,
        departure.participation_type === 'OPEN_TRIP' ? 'OPEN_TRIP_BOOKING' : 'PRIVATE_TRIP_BOOKING',
        body.departureId,
        body.participantCount,
        body.participants.map((participant) => participant.checkoutParticipantSlotId),
      );
      if (context.departureId !== departure.id) {
        throw new ConflictException({ code: 'CHECKOUT_CONTEXT_TARGET_MISMATCH' });
      }
      if (body.travelProductId !== departure.travel_product_id) {
        throw new UnprocessableEntityException({ code: 'BOOKING_PRODUCT_NOT_ELIGIBLE' });
      }
      const registeredAddressRequired = this.registeredAddressRequired(departure.content_snapshot);
      assertParticipantAddressRequirement(body, registeredAddressRequired);
      this.assertParticipantEligibility(body, departure.server_now);

      const meetingPointRows = await this.loadMeetingPoint(
        tx,
        departure,
        packageTier,
        body.meetingPointId,
      );
      const meetingPoint = meetingPointRows[0];
      if (!meetingPoint) {
        throw new UnprocessableEntityException({ code: 'BOOKING_MEETING_POINT_NOT_ELIGIBLE' });
      }
      const selectedAddOns = await this.loadAddOns(tx, departure, packageTier, body.addOns ?? []);

      const participantIds = body.participants.map(() => randomUUID());
      const participants = body.participants.map((participant, index) => ({
        ...participant,
        id: participantIds[index]!,
      }));
      const calculation = this.calculator.calculate({
        participants: participantIds.map((id) => ({ id })),
        packageTier: {
          id: packageTier.tier_id,
          name: String(packageTier.published_package['name']),
          unitAmount: packageTier.tier_amount,
          currency: packageTier.package_currency.trim(),
        },
        meetingPoint: {
          id: body.meetingPointId,
          name: meetingPoint.name,
          feePerParticipant: meetingPoint.fee_per_participant,
          currency: meetingPoint.currency.trim(),
        },
        addOns: selectedAddOns,
      });

      const policy = await this.loadActiveRefundPolicy(tx);
      const bookingId = randomUUID();
      const bookingReference = this.createReference('NUN');
      const bookerName = body.booker.fullName.trim();
      const bookerEmail = body.booker.email.trim().toLowerCase();
      const bookerPhone = this.normalizePhone(body.booker.phone);
      const bookerRows = await tx.$queryRawUnsafe<Array<{ id: string }>>(
        'INSERT INTO bookers (full_name, email, phone, full_name_ciphertext, email_ciphertext, phone_ciphertext) ' +
          'VALUES ($1, $2, $3, $4, $5, $6) RETURNING id::text AS id',
        bookerName,
        bookerEmail,
        bookerPhone,
        this.pii.encrypt(bookerName, 'BOOKER_NAME'),
        this.pii.encrypt(bookerEmail, 'BOOKER_EMAIL'),
        this.pii.encrypt(bookerPhone, 'BOOKER_PHONE'),
      );
      if (!bookerRows[0]) throw new ConflictException({ code: 'BOOKER_CREATE_FAILED' });
      if (this.nameSearch.isConfigured()) {
        const tokens = this.nameSearch.createNameTokens(bookerName, 'BOOKER_NAME');
        if (tokens.tokens.length > 0) {
          const values = tokens.tokens
            .map((_, index) => `($1::uuid, $2, $3::smallint, ${index + 4}::bytea)`)
            .join(', ');
          await tx.$executeRawUnsafe(
            `INSERT INTO booker_name_search_tokens (subject_id, key_version, gram_size, token_hash) VALUES ${values} ON CONFLICT DO NOTHING`,
            bookerRows[0].id,
            tokens.keyVersion,
            tokens.gramSize,
            ...tokens.tokens,
          );
        }
      }

      const bookingRows = await tx.$queryRawUnsafe<Array<{ id: string }>>(
        'INSERT INTO bookings (' +
          'id, booking_reference, booker_id, travel_product_id, departure_id, price_package_id, ' +
          'price_package_tier_id, meeting_point_id, status, participation_type_snapshot, participant_count, ' +
          'currency, grand_total, checkout_intake_version, data_attested_by_booker, data_attested_at, ' +
          'attestation_text_version' +
          ') VALUES ($1::uuid, $2, $3::uuid, $4::uuid, $5::uuid, $6::uuid, $7::uuid, $8::uuid, ' +
          "'PENDING_PAYMENT', $9, $10::integer, $11, $12::numeric, 2, TRUE, clock_timestamp(), $13) " +
          'RETURNING id::text AS id',
        bookingId,
        bookingReference,
        bookerRows[0].id,
        departure.travel_product_id,
        departure.id,
        packageTier.package_id,
        packageTier.tier_id,
        body.meetingPointId,
        departure.participation_type,
        body.participantCount,
        calculation.currency,
        calculation.grandTotal,
        BOOKER_ATTESTATION_VERSION,
      );
      if (!bookingRows[0]) throw new ConflictException({ code: 'BOOKING_CREATE_FAILED' });

      const slotNumbers = new Map(
        context.participantSlots.map((slot) => [slot.checkoutParticipantSlotId, slot.slotNumber]),
      );
      const orderedParticipants = participants
        .map((participant, index) => ({
          participant,
          id: participantIds[index]!,
          slot: slotNumbers.get(participant.checkoutParticipantSlotId),
        }))
        .sort((a, b) => (a.slot ?? 0) - (b.slot ?? 0));
      for (const item of orderedParticipants) {
        const participant = item.participant;
        if (item.slot === undefined)
          throw new ConflictException({ code: 'CHECKOUT_CONTEXT_SLOT_MISMATCH' });
        const participantName = participant.fullName.trim();
        const dateOfBirth = participant.dateOfBirth;
        const genderCode = participant.gender;
        const emergencyContactName = participant.emergencyContact.name.trim();
        const emergencyContactRelationship = participant.emergencyContact.relationship.trim();
        const emergencyContactPhone = this.normalizePhone(participant.emergencyContact.phone);
        const nikCiphertext = Buffer.from(this.pii.encrypt(participant.nik, 'NIK'), 'utf8');
        const protectedPhone = this.whatsappRecipients.protect(
          this.normalizePhone(participant.phone),
        );
        const registeredAddress = participant.registeredAddress?.trim();
        const addressCiphertext = registeredAddress
          ? Buffer.from(this.pii.encrypt(registeredAddress, 'REGISTERED_ADDRESS'), 'utf8')
          : null;
        const healthCiphertext = participant.healthNotes?.trim()
          ? Buffer.from(this.pii.encrypt(participant.healthNotes.trim(), 'HEALTH_NOTES'), 'utf8')
          : null;
        await tx.$executeRawUnsafe(
          'INSERT INTO booking_participants (' +
            'id, participant_reference, booking_id, full_name, full_name_ciphertext, date_of_birth_ciphertext, ' +
            'gender_code_ciphertext, identity_reference_ciphertext, phone, phone_ciphertext, phone_lookup_hash, phone_masked, ' +
            'emergency_contact_name, emergency_contact_name_ciphertext, emergency_contact_phone, emergency_contact_phone_ciphertext, ' +
            'checkout_participant_slot_id, date_of_birth, gender_code, registered_address_ciphertext, hiking_booking_code_ciphertext, ' +
            'emergency_contact_relationship, emergency_contact_relationship_ciphertext, health_notes_ciphertext, ' +
            'intake_schema_version, status' +
            ") VALUES ($1::uuid, $2, $3::uuid, $4, $5, $6, $7, $8, NULL, $9, $10, $11, $12, $13, $14, $15, $16::uuid, $17::date, $18, $19, $20, $21, $22, $23, 2, 'ACTIVE')",
          item.id,
          this.createReference('PAX'),
          bookingId,
          participantName,
          this.pii.encrypt(participantName, 'PARTICIPANT_NAME'),
          this.pii.encrypt(dateOfBirth, 'PARTICIPANT_DATE_OF_BIRTH'),
          this.pii.encrypt(genderCode, 'PARTICIPANT_GENDER'),
          nikCiphertext,
          protectedPhone.ciphertext,
          protectedPhone.lookupHash,
          protectedPhone.masked,
          emergencyContactName,
          this.pii.encrypt(emergencyContactName, 'EMERGENCY_CONTACT_NAME'),
          emergencyContactPhone,
          this.pii.encrypt(emergencyContactPhone, 'EMERGENCY_CONTACT_PHONE'),
          participant.checkoutParticipantSlotId,
          dateOfBirth,
          genderCode,
          addressCiphertext,
          participant.hikingBookingCode?.trim()
            ? this.pii.encrypt(participant.hikingBookingCode.trim(), 'PERMIT_CODE')
            : null,
          emergencyContactRelationship,
          this.pii.encrypt(emergencyContactRelationship, 'EMERGENCY_CONTACT_RELATIONSHIP'),
          healthCiphertext,
        );
        if (this.nameSearch.isConfigured()) {
          const tokens = this.nameSearch.createNameTokens(participantName, 'PARTICIPANT_NAME');
          if (tokens.tokens.length > 0) {
            const values = tokens.tokens
              .map((_, index) => `($1::uuid, $2, $3::smallint, ${index + 4}::bytea)`)
              .join(', ');
            await tx.$executeRawUnsafe(
              `INSERT INTO participant_name_search_tokens (subject_id, key_version, gram_size, token_hash) VALUES ${values} ON CONFLICT DO NOTHING`,
              item.id,
              tokens.keyVersion,
              tokens.gramSize,
              ...tokens.tokens,
            );
          }
        }
      }

      const productSnapshot = departure.content_snapshot;
      const selectedPackageSnapshot = packageTier.published_package;
      const sourceSnapshot = {
        schemaVersion: 1,
        travelProduct: productSnapshot,
        package: selectedPackageSnapshot,
        selectedTier: packageTier.published_tier,
        meetingPoint: meetingPoint.published_meeting_point,
        itinerary: meetingPoint.published_itinerary,
        departure: {
          id: departure.id,
          startsAt: departure.starts_at.toISOString(),
          endsAt: departure.ends_at.toISOString(),
        },
      };
      await this.priceSnapshots.create(tx, bookingId, calculation, sourceSnapshot);
      await tx.$executeRawUnsafe(
        'INSERT INTO booking_refund_policy_snapshots (' +
          'booking_id, refund_policy_id, policy_code_snapshot, policy_version_snapshot, rules_snapshot, captured_at' +
          ') VALUES ($1::uuid, $2::uuid, $3, $4::integer, $5::jsonb, clock_timestamp())',
        bookingId,
        policy.id,
        policy.code,
        policy.version,
        JSON.stringify(policy.rules),
      );

      const daysBeforeDeparture = jakartaCalendarDaysBeforeDeparture(
        new Date(),
        departure.starts_at,
      );
      if (daysBeforeDeparture < 3) {
        throw new UnprocessableEntityException({ code: 'DEPARTURE_BOOKING_CUTOFF_PASSED' });
      }
      if (daysBeforeDeparture <= 7 && body.paymentPlan === 'DEPOSIT_AND_BALANCE') {
        throw new UnprocessableEntityException({ code: 'DEPOSIT_PLAN_CUTOFF_PASSED' });
      }
      const balanceDueAt =
        body.paymentPlan === 'DEPOSIT_AND_BALANCE'
          ? h3PaymentDeadlineJakarta(departure.starts_at)
          : null;
      const depositAmount =
        body.paymentPlan === 'DEPOSIT_AND_BALANCE' ? this.halfAmount(calculation.grandTotal) : null;
      await this.paymentObligations.create(tx, {
        bookingId,
        obligationCode: 'OBL-' + bookingReference,
        currency: calculation.currency,
        amountDue: calculation.grandTotal,
        paymentPlan: body.paymentPlan,
        depositAmount,
        balanceDueAt,
      });

      const capacityAllocation = await this.capacity.reserve(tx, {
        departureId: departure.id,
        bookingId,
        participantCount: body.participantCount,
        capacityUnit: departure.capacity_unit,
      });
      await tx.$executeRawUnsafe(
        'INSERT INTO booking_participant_departure_assignments (' +
          'booking_id, booking_participant_id, departure_id, assignment_sequence, status, balance_due_at, assigned_at' +
          ") SELECT $1::uuid, participant.id, $2::uuid, 1, 'ACTIVE', $3::timestamptz, clock_timestamp() " +
          'FROM booking_participants participant WHERE participant.booking_id = $1::uuid',
        bookingId,
        departure.id,
        balanceDueAt,
      );
      await tx.$executeRawUnsafe(
        'INSERT INTO capacity_allocation_participants (' +
          'capacity_allocation_id, booking_id, booking_participant_id, assignment_id, status, allocated_at' +
          ") SELECT $1::uuid, participant.booking_id, participant.id, assignment.id, 'ACTIVE', clock_timestamp() " +
          'FROM booking_participants participant ' +
          'JOIN booking_participant_departure_assignments assignment ' +
          'ON assignment.booking_participant_id = participant.id AND assignment.booking_id = participant.booking_id ' +
          "AND assignment.assignment_sequence = 1 AND assignment.status = 'ACTIVE' " +
          'WHERE participant.booking_id = $2::uuid',
        capacityAllocation.allocationId,
        bookingId,
      );

      const accessToken = randomBytes(32).toString('base64url');
      const accessHash = this.hashAccessToken(accessToken);
      const graceDays = this.bookingAccessGraceDays();
      const grants = await tx.$queryRawUnsafe<Array<{ expires_at: Date }>>(
        'INSERT INTO public_booking_access_grants (booking_id, access_token_hash, expires_at) ' +
          'VALUES ($1::uuid, $2, $3::timestamptz + make_interval(days => $4::integer)) ' +
          'RETURNING expires_at',
        bookingId,
        accessHash,
        departure.ends_at,
        graceDays,
      );
      if (!grants[0]) throw new ConflictException({ code: 'BOOKING_ACCESS_GRANT_CREATE_FAILED' });

      await tx.$executeRawUnsafe(
        'INSERT INTO booking_status_history (booking_id, from_status, to_status, reason) ' +
          "VALUES ($1::uuid, NULL, 'PENDING_PAYMENT', 'Public checkout created booking')",
        bookingId,
      );
      await this.audit.record(tx, {
        actorType: 'BOOTSTRAP',
        actorReference: 'public-booking-checkout',
        action: 'PUBLIC_BOOKING_CREATED',
        entityType: 'BOOKING',
        entityId: bookingId,
        outcome: 'SUCCESS',
        requestId: requestContext.requestId,
        sourceIp: requestContext.sourceIp,
        userAgent: requestContext.userAgent,
        metadata: {
          bookingReference,
          departureId: departure.id,
          travelProductId: departure.travel_product_id,
          participantCount: body.participantCount,
          currency: calculation.currency,
          grandTotal: calculation.grandTotal,
          paymentPlan: body.paymentPlan,
        },
      });
      await this.outbox.enqueue(tx, {
        deduplicationKey: 'booking.created:' + bookingId,
        eventType: 'BOOKING_CREATED',
        eventVersion: 1,
        aggregateType: 'BOOKING',
        aggregateId: bookingId,
        payload: {
          bookingId,
          bookingReference,
          currency: calculation.currency,
          grandTotal: calculation.grandTotal,
        },
      });
      await this.checkoutContexts.completeForBooking(tx, context.contextId, bookingId);

      const data = this.buildResponse(
        bookingReference,
        body.participantCount,
        calculation.currency,
        calculation.grandTotal,
        body.paymentPlan,
        depositAmount,
      );
      await tx.$executeRawUnsafe(
        'INSERT INTO idempotency_records (scope, idempotency_key, request_hash, response_reference, response_snapshot, expires_at) ' +
          "VALUES ($1, $2, $3, $4::uuid, $5::jsonb, clock_timestamp() + INTERVAL '24 hours')",
        IDEMPOTENCY_SCOPE,
        key,
        requestHash,
        bookingId,
        JSON.stringify(data),
      );
      return {
        data,
        accessToken,
        bookingReference,
        accessExpiresAt: grants[0].expires_at,
      };
    });

    return {
      data: result.data,
      accessCookie: this.buildAccessCookie(
        result.bookingReference,
        result.accessToken,
        result.accessExpiresAt,
      ),
      accessToken: result.accessToken,
    };
  }

  private async replay(
    tx: BookingTransaction,
    idempotency: IdempotencyRow,
    body: CreateBookingDto,
    checkoutToken: string,
  ) {
    const bookingRows = await tx.$queryRawUnsafe<BookingReplayRow[]>(
      'SELECT id::text AS id, booking_reference, departure_id::text AS departure_id, price_package_id::text AS price_package_id, participation_type_snapshot ' +
        'FROM bookings WHERE id = $1::uuid',
      idempotency.response_reference,
    );
    const booking = bookingRows[0];
    if (!booking || !idempotency.response_snapshot) {
      throw new ConflictException({ code: 'IDEMPOTENCY_RESULT_UNAVAILABLE' });
    }
    const departures = await tx.$queryRawUnsafe<Array<{ id: string }>>(
      'SELECT id::text AS id FROM departures WHERE id = $1::uuid FOR UPDATE',
      booking.departure_id,
    );
    if (!departures[0]) throw new NotFoundException({ code: 'DEPARTURE_NOT_FOUND' });
    const packages = await tx.$queryRawUnsafe<Array<{ id: string }>>(
      'SELECT id::text AS id FROM price_packages WHERE id = $1::uuid FOR UPDATE',
      booking.price_package_id,
    );
    if (!packages[0]) throw new NotFoundException({ code: 'BOOKING_PACKAGE_NOT_FOUND' });
    await this.checkoutContexts.lockForBooking(
      tx,
      checkoutToken,
      booking.participation_type_snapshot === 'OPEN_TRIP'
        ? 'OPEN_TRIP_BOOKING'
        : 'PRIVATE_TRIP_BOOKING',
      booking.departure_id,
      body.participantCount,
      body.participants.map((participant) => participant.checkoutParticipantSlotId),
      { allowCompleted: true, expectedBookingId: booking.id },
    );
    const accessToken = randomBytes(32).toString('base64url');
    const updated = await tx.$queryRawUnsafe<Array<{ expires_at: Date }>>(
      'UPDATE public_booking_access_grants SET access_token_hash = $2, last_used_at = clock_timestamp(), updated_at = clock_timestamp() ' +
        'WHERE booking_id = $1::uuid AND revoked_at IS NULL AND expires_at > clock_timestamp() ' +
        'RETURNING expires_at',
      booking.id,
      this.hashAccessToken(accessToken),
    );
    if (!updated[0]) throw new ConflictException({ code: 'BOOKING_ACCESS_GRANT_EXPIRED' });
    return {
      data: idempotency.response_snapshot,
      accessToken,
      bookingReference: booking.booking_reference,
      accessExpiresAt: updated[0].expires_at,
    };
  }

  private async lockDeparture(tx: BookingTransaction, departureId: string): Promise<DepartureRow> {
    const rows = await tx.$queryRawUnsafe<DepartureRow[]>(
      'SELECT departure.id::text AS id, departure.travel_product_id::text AS travel_product_id, ' +
        'product.participation_type, departure.status AS departure_status, product.status AS product_status, product.availability_status, ' +
        'departure.capacity_unit, departure.starts_at, departure.ends_at, departure.booking_opens_at, ' +
        'departure.booking_closes_at, departure.capacity_total, departure.capacity_allocated, clock_timestamp() AS server_now, ' +
        'revision.content_snapshot ' +
        'FROM departures departure ' +
        'JOIN travel_products product ON product.id = departure.travel_product_id ' +
        'JOIN travel_product_revisions revision ON revision.id = product.published_revision_id ' +
        "AND revision.travel_product_id = product.id AND revision.publication_state = 'PUBLISHED' " +
        'WHERE departure.id = $1::uuid FOR UPDATE OF departure, product',
      departureId,
    );
    const departure = rows[0];
    if (!departure) throw new NotFoundException({ code: 'DEPARTURE_NOT_FOUND' });
    const serverNow = departure.server_now;
    if (!(serverNow instanceof Date) || !Number.isFinite(serverNow.getTime())) {
      throw new ConflictException({ code: 'BOOKING_DATABASE_TIME_UNAVAILABLE' });
    }
    const now = serverNow.getTime();
    const daysBeforeDeparture = jakartaCalendarDaysBeforeDeparture(serverNow, departure.starts_at);
    if (
      daysBeforeDeparture < 3 ||
      departure.capacity_unit !== 'PARTICIPANT' ||
      departure.departure_status !== 'PUBLISHED' ||
      departure.product_status !== 'PUBLISHED' ||
      departure.availability_status !== 'ON' ||
      departure.starts_at.getTime() <= now ||
      departure.booking_opens_at.getTime() > now ||
      departure.booking_closes_at.getTime() <= now
    ) {
      throw new UnprocessableEntityException({ code: 'DEPARTURE_NOT_BOOKABLE' });
    }
    return departure;
  }

  private async lockPublishedPackageTier(
    tx: BookingTransaction,
    departure: DepartureRow,
    packageId: string,
    participantCount: number,
  ): Promise<PackageTierRow[]> {
    if (!UUID.test(packageId))
      throw new BadRequestException({ code: 'BOOKING_PACKAGE_ID_INVALID' });
    const rows = await tx.$queryRawUnsafe<PackageTierRow[]>(
      'SELECT package.id::text AS package_id, package.name AS package_name, package.terms AS package_terms, ' +
        'trim(package.currency) AS package_currency, package.min_participants AS package_min_participants, ' +
        'package.max_participants AS package_max_participants, tier.id::text AS tier_id, ' +
        'tier.min_participants AS tier_min_participants, tier.max_participants AS tier_max_participants, ' +
        'tier.base_amount::text AS tier_amount, published_package.value AS published_package, ' +
        'published_tier.value AS published_tier ' +
        'FROM price_packages package ' +
        'JOIN price_package_tiers tier ON tier.price_package_id = package.id ' +
        'JOIN travel_product_revisions revision ON revision.id = (' +
        ' SELECT published_revision_id FROM travel_products WHERE id = $1::uuid' +
        ") AND revision.publication_state = 'PUBLISHED' " +
        "JOIN LATERAL jsonb_array_elements(revision.content_snapshot->'packages') AS published_package(value) " +
        "ON published_package.value->>'id' = package.id::text " +
        "JOIN LATERAL jsonb_array_elements(published_package.value->'tiers') AS published_tier(value) " +
        "ON published_tier.value->>'id' = tier.id::text " +
        'WHERE package.id = $2::uuid AND package.travel_product_id = $1::uuid ' +
        'AND package.is_active = TRUE AND package.is_public = TRUE ' +
        'AND package.valid_from <= $5::timestamptz ' +
        'AND (package.valid_until IS NULL OR package.valid_until >= $3::timestamptz) ' +
        'AND (package.min_participants <= $4::integer) ' +
        'AND (package.max_participants IS NULL OR package.max_participants >= $4::integer) ' +
        'AND tier.min_participants <= $4::integer ' +
        'AND (tier.max_participants IS NULL OR tier.max_participants >= $4::integer) ' +
        "AND (published_tier.value->>'minParticipants')::integer = tier.min_participants " +
        "AND CASE WHEN published_tier.value->>'maxParticipants' IS NULL THEN NULL " +
        "ELSE (published_tier.value->>'maxParticipants')::integer END IS NOT DISTINCT FROM tier.max_participants " +
        "AND (published_tier.value->>'unitAmount')::numeric = tier.base_amount " +
        "AND published_package.value->>'currency' = trim(package.currency) " +
        'FOR UPDATE OF package, tier',
      departure.travel_product_id,
      packageId,
      departure.starts_at,
      participantCount,
      departure.booking_opens_at,
    );
    // Departure-specific package binding is checked separately to avoid accepting a mismatched package.
    const bound = await tx.$queryRawUnsafe<Array<{ price_package_id: string | null }>>(
      'SELECT price_package_id::text AS price_package_id FROM departures WHERE id = $1::uuid',
      departure.id,
    );
    if (bound[0]?.price_package_id && bound[0].price_package_id !== packageId) return [];
    return rows;
  }

  private async loadMeetingPoint(
    tx: BookingTransaction,
    departure: DepartureRow,
    pkg: PackageTierRow,
    meetingPointId: string,
  ): Promise<MeetingPointRow[]> {
    return tx.$queryRawUnsafe<MeetingPointRow[]>(
      "SELECT point.id::text AS id, published_point.value->>'name' AS name, published_point.value->>'address' AS address, " +
        "point.meeting_instructions AS instructions, published_point.value->>'currency' AS currency, " +
        "((published_point.value->>'additionalFeePerParticipant')::numeric + mapping.price_adjustment)::text AS fee_per_participant, " +
        'mapping.itinerary_variant_id::text AS itinerary_variant_id, ' +
        'published_point.value AS published_meeting_point, published_itinerary.value AS published_itinerary ' +
        'FROM departure_meeting_points mapping ' +
        'JOIN meeting_points point ON point.id = mapping.meeting_point_id AND point.is_active = TRUE ' +
        'JOIN package_meeting_point_prices price ON price.price_package_id = mapping.price_package_id ' +
        'AND price.meeting_point_id = point.id AND price.currency = mapping.currency ' +
        'JOIN itinerary_variants itinerary ON itinerary.id = mapping.itinerary_variant_id ' +
        'AND itinerary.travel_product_id = mapping.travel_product_id ' +
        'AND itinerary.price_package_id = mapping.price_package_id AND itinerary.is_active = TRUE ' +
        "JOIN LATERAL jsonb_array_elements($4::jsonb->'meetingPoints') AS published_point(value) " +
        "ON published_point.value->>'id' = point.id::text " +
        "JOIN LATERAL jsonb_array_elements($4::jsonb->'itineraries') AS published_itinerary(value) " +
        "ON published_itinerary.value->>'id' = itinerary.id::text " +
        'WHERE mapping.departure_id = $1::uuid AND mapping.travel_product_id = $2::uuid ' +
        'AND mapping.price_package_id = $3::uuid AND point.id = $5::uuid ' +
        "AND trim(mapping.currency) = published_point.value->>'currency' " +
        'FOR SHARE OF mapping, point, price, itinerary',
      departure.id,
      departure.travel_product_id,
      pkg.package_id,
      JSON.stringify(pkg.published_package),
      meetingPointId,
    );
  }

  private async loadAddOns(
    tx: BookingTransaction,
    departure: DepartureRow,
    pkg: PackageTierRow,
    requested: CreateBookingDto['addOns'],
  ) {
    const result: Array<{
      addOnId: string;
      productAddOnId: string;
      name: string;
      pricingUnit: 'PER_PARTICIPANT' | 'PER_BOOKING' | 'PER_UNIT' | 'PER_GUIDE';
      quantity: number;
      unitAmount: string;
      currency: string;
      minQuantity: number;
      maxQuantity: number | null;
    }> = [];
    for (const selection of requested ?? []) {
      const rows = await tx.$queryRawUnsafe<AddOnRow[]>(
        "SELECT published_add_on.value->>'addOnId' AS add_on_id, " +
          "published_add_on.value->>'productAddOnId' AS product_add_on_id, " +
          "published_add_on.value->>'name' AS name, published_add_on.value->>'pricingUnit' AS pricing_unit, " +
          "published_add_on.value->>'unitAmount' AS unit_amount, " +
          "published_add_on.value->>'currency' AS currency, " +
          "(published_add_on.value->>'minQuantity')::integer AS min_quantity, " +
          "CASE WHEN published_add_on.value->>'maxQuantity' IS NULL THEN NULL " +
          "ELSE (published_add_on.value->>'maxQuantity')::integer END AS max_quantity " +
          "FROM LATERAL jsonb_array_elements($3::jsonb->'addOns') AS published_add_on(value) " +
          "WHERE published_add_on.value->>'addOnId' = $2 " +
          "AND EXISTS (SELECT 1 FROM jsonb_array_elements_text(published_add_on.value->'eligibleDepartureIds') eligible(id) " +
          'WHERE eligible.id = $1) ' +
          'AND EXISTS (SELECT 1 FROM add_ons addon WHERE addon.id::text = $2)',
        departure.id,
        selection.addOnId,
        JSON.stringify(pkg.published_package),
      );
      const row = rows[0];
      if (!row) throw new UnprocessableEntityException({ code: 'BOOKING_ADD_ON_NOT_ELIGIBLE' });
      if (row.currency.trim() !== pkg.package_currency.trim()) {
        throw new UnprocessableEntityException({ code: 'BOOKING_ADD_ON_CURRENCY_MISMATCH' });
      }
      if (
        selection.quantity < row.min_quantity ||
        (row.max_quantity !== null && selection.quantity > row.max_quantity)
      ) {
        if (selection.quantity !== 0)
          throw new UnprocessableEntityException({ code: 'BOOKING_ADD_ON_QUANTITY_INVALID' });
      }
      result.push({
        addOnId: row.add_on_id,
        productAddOnId: row.product_add_on_id,
        name: row.name,
        pricingUnit: row.pricing_unit,
        quantity: selection.quantity,
        unitAmount: row.unit_amount,
        currency: row.currency.trim(),
        minQuantity: row.min_quantity,
        maxQuantity: row.max_quantity,
      });
    }
    return result;
  }

  private async loadActiveRefundPolicy(
    tx: BookingTransaction,
  ): Promise<RefundPolicyRow & { rules: unknown[] }> {
    const policies = await tx.$queryRawUnsafe<RefundPolicyRow[]>(
      'SELECT id::text AS id, code, version FROM refund_policies ' +
        "WHERE status = 'ACTIVE' AND effective_from <= clock_timestamp() " +
        'AND (effective_until IS NULL OR effective_until > clock_timestamp()) ' +
        'ORDER BY effective_from DESC, version DESC LIMIT 1 FOR SHARE',
    );
    const policy = policies[0];
    if (!policy)
      throw new UnprocessableEntityException({ code: 'BOOKING_REFUND_POLICY_UNAVAILABLE' });
    const rules = await tx.$queryRawUnsafe<
      Array<{
        min_days_before_departure: number;
        max_days_before_departure: number | null;
        refund_percentage: string;
        fixed_deduction: string;
        sort_order: number;
      }>
    >(
      'SELECT min_days_before_departure, max_days_before_departure, refund_percentage::text AS refund_percentage, ' +
        'fixed_deduction::text AS fixed_deduction, sort_order FROM refund_policy_rules ' +
        'WHERE refund_policy_id = $1::uuid ORDER BY sort_order, id FOR SHARE',
      policy.id,
    );
    if (rules.length === 0)
      throw new UnprocessableEntityException({ code: 'BOOKING_REFUND_POLICY_UNAVAILABLE' });
    return { ...policy, rules };
  }

  private registeredAddressRequired(snapshot: Record<string, unknown>): boolean {
    const requirements = snapshot['participantRequirements'];
    if (requirements === undefined) return false;
    if (
      !requirements ||
      typeof requirements !== 'object' ||
      Array.isArray(requirements) ||
      typeof (requirements as Record<string, unknown>)['registeredAddressRequired'] !== 'boolean'
    ) {
      throw new UnprocessableEntityException({ code: 'BOOKING_PARTICIPANT_REQUIREMENTS_INVALID' });
    }
    return (requirements as Record<string, unknown>)['registeredAddressRequired'] as boolean;
  }

  private assertParticipantEligibility(body: CreateBookingDto, now: Date): void {
    if (!(now instanceof Date) || !Number.isFinite(now.getTime())) {
      throw new ConflictException({ code: 'BOOKING_DATABASE_TIME_UNAVAILABLE' });
    }
    const jakartaNow = new Date(now.getTime() + 7 * 60 * 60 * 1000);
    const jakartaToday = Date.UTC(
      jakartaNow.getUTCFullYear(),
      jakartaNow.getUTCMonth(),
      jakartaNow.getUTCDate(),
    );
    const ageCutoff = Date.UTC(
      jakartaNow.getUTCFullYear() - 17,
      jakartaNow.getUTCMonth(),
      jakartaNow.getUTCDate(),
    );
    for (const participant of body.participants) {
      const dob = new Date(participant.dateOfBirth + 'T00:00:00.000Z');
      if (
        !Number.isFinite(dob.getTime()) ||
        dob.toISOString().slice(0, 10) !== participant.dateOfBirth ||
        dob.getTime() > jakartaToday
      ) {
        throw new UnprocessableEntityException({ code: 'PARTICIPANT_DATE_OF_BIRTH_INVALID' });
      }
      if (dob.getTime() > ageCutoff)
        throw new UnprocessableEntityException({ code: 'PARTICIPANT_MINIMUM_AGE_NOT_MET' });
    }
  }

  private buildResponse(
    bookingReference: string,
    participantCount: number,
    currency: string,
    grandTotal: string,
    paymentPlan: 'FULL' | 'DEPOSIT_AND_BALANCE',
    depositAmount: string | null,
  ): Record<string, unknown> {
    const balanceAmount =
      depositAmount === null ? null : this.subtractMoney(grandTotal, depositAmount);
    return {
      bookingReference,
      status: 'PENDING_PAYMENT',
      participantCount,
      participantSummary: { requiredCount: participantCount, completedCount: participantCount },
      currency,
      grandTotal,
      paymentObligation: {
        paymentPlan,
        amountDue: grandTotal,
        ...(depositAmount === null
          ? {}
          : {
              depositPercentage: 50,
              depositAmount,
              balanceAmount,
            }),
        status: 'UNPAID',
      },
    };
  }

  private halfAmount(value: string): string {
    const minor = this.toMinorUnits(value);
    const wholeRupiah = minor / 100n;
    const roundedHalf = ((wholeRupiah + 1n) / 2n) * 100n;
    return this.formatMoney(roundedHalf);
  }

  private subtractMoney(left: string, right: string): string {
    return this.formatMoney(this.toMinorUnits(left) - this.toMinorUnits(right));
  }

  private toMinorUnits(value: string): bigint {
    const match = /^([0-9]+)(?:\.00)?$/.exec(value);
    if (!match) throw new BadRequestException({ code: 'BOOKING_AMOUNT_INVALID' });
    return BigInt(match[1]!) * 100n;
  }

  private formatMoney(value: bigint): string {
    if (value % 100n !== 0n)
      throw new BadRequestException({ code: 'BOOKING_AMOUNT_NOT_WHOLE_RUPIAH' });
    return (value / 100n).toString();
  }

  private normalizePhone(value: string): string {
    const normalized = value.trim();
    return normalized.startsWith('0') ? '+62' + normalized.slice(1) : normalized;
  }

  private createReference(prefix: string): string {
    return prefix + '-' + randomUUID().replace(/-/g, '').slice(0, 24).toUpperCase();
  }

  private validateIdempotencyKey(value: string | undefined): string {
    if (!value || value.length > 200 || !/^[A-Za-z0-9._:-]{8,200}$/.test(value)) {
      throw new BadRequestException({ code: 'IDEMPOTENCY_KEY_INVALID' });
    }
    return value;
  }

  private stableStringify(value: unknown): string {
    if (Array.isArray(value))
      return '[' + value.map((item) => this.stableStringify(item)).join(',') + ']';
    if (value && typeof value === 'object') {
      const object = value as Record<string, unknown>;
      return (
        '{' +
        Object.keys(object)
          .sort()
          .map((key) => JSON.stringify(key) + ':' + this.stableStringify(object[key]))
          .join(',') +
        '}'
      );
    }
    return JSON.stringify(value) ?? 'null';
  }

  private hashAccessToken(token: string): Buffer {
    return createHmac('sha256', this.publicAccessKey())
      .update('booking')
      .update('\0')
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

  private bookingAccessGraceDays(): number {
    const raw = process.env.PUBLIC_BOOKING_ACCESS_GRACE_DAYS;
    const days = raw === undefined || raw === '' ? 30 : Number(raw);
    if (!Number.isSafeInteger(days) || days < 1 || days > 365) {
      throw new Error('PUBLIC_BOOKING_ACCESS_GRACE_DAYS must be an integer from 1 to 365');
    }
    return days;
  }

  private buildAccessCookie(reference: string, token: string, expiresAt: Date): string {
    const production = process.env.NODE_ENV === 'production';
    const name = (production ? '__Secure-booking-access-' : 'zc_booking_access_') + reference;
    const maxAge = Math.max(0, Math.floor((expiresAt.getTime() - Date.now()) / 1000));
    return (
      name +
      '=' +
      encodeURIComponent(token) +
      '; Path=/api/v1/public/bookings/' +
      encodeURIComponent(reference) +
      '; HttpOnly; SameSite=Lax; Max-Age=' +
      maxAge +
      '; Expires=' +
      expiresAt.toUTCString() +
      (production ? '; Secure' : '')
    );
  }
}
