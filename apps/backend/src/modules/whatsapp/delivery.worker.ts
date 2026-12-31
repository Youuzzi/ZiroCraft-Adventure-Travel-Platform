import { Injectable, Logger } from '@nestjs/common';
import type { OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import { isRuntimeMaintenanceActive, PrismaService } from '@zirocraft/database';
import { WhatsAppCloudApiClient } from './cloud-api.client.js';
import { WhatsAppDeliveryPersistence } from './delivery.persistence.js';
import { OutboxService } from '../outbox/outbox.service.js';
import { ParticipantPiiEncryptionService } from '../booking/security/participant-pii-encryption.service.js';
import { PaymentAllocationService, minorUnitsToMoney } from '../payment/allocation.service.js';

type ClaimedMessage = {
  id: string;
  attempt_count: number;
  event_type: string;
  aggregate_id: string;
};
type ExpiredMessage = {
  id: string;
  attempt_count: number;
  event_type: string;
  delivery_id: string | null;
  delivery_status: string | null;
};
type Envelope = {
  templateName?: string;
  languageCode?: string;
  bodyParameters?: string[];
  notificationKind?: 'BOOKING_CONFIRMED' | 'BOOKING_SUMMARY' | 'BALANCE_REMINDER';
  reminderDay?: 3 | 7;
};
type BookingConfirmationRecipient = {
  participant_id: string;
  phone_ciphertext: string | null;
};
type BookingSummaryRecipient = {
  booker_id: string;
  phone: string | null;
  phone_ciphertext: string | null;
};
type BookingSummaryParameters = {
  booking_reference: string;
  trip_title: string;
  departure_references: string;
  participant_count: number;
  confirmation_status: string;
};
type BookingConfirmationParameters = {
  full_name: string;
  full_name_ciphertext: string | null;
  booking_reference: string;
  participant_reference: string;
  departure_reference: string;
  trip_title: string;
};
type BalanceReminderCandidate = {
  participant_id: string;
  booking_id: string;
  departure_id: string;
  phone_ciphertext: string;
  reminder_day: 3 | 7;
};
type BalanceReminderSource = {
  participant_id: string;
  booking_id: string;
  full_name: string | null;
  full_name_ciphertext: string | null;
  booking_reference: string;
  departure_reference: string;
};

const AUTOMATIC_EVENT = 'WHATSAPP_AUTOMATIC_TEMPLATE_V1';
const MANUAL_EVENT = 'WHATSAPP_MANUAL_TEMPLATE_V1';
const FORFEITURE_EVENT = 'booking.participant.forfeited.v1';
const BOOKING_CONFIRMED_EVENT = 'BOOKING_CONFIRMED';
const BOOKING_CONFIRMATION_EVENT = 'WHATSAPP_BOOKING_CONFIRMATION_V1';
const BOOKING_SUMMARY_EVENT = 'WHATSAPP_BOOKING_SUMMARY_V1';
const SETTING_KEY = 'whatsapp.automation.enabled';
const E164_PATTERN = /^\+[1-9]\d{7,14}$/;

function parseEnvelope(value: unknown): Envelope {
  if (!value || typeof value !== 'object' || Array.isArray(value))
    throw new Error('WHATSAPP_EVENT_PAYLOAD_INVALID');
  const row = value as Record<string, unknown>;
  if (
    (row.notificationKind !== 'BOOKING_SUMMARY' &&
      (typeof row.templateName !== 'string' ||
        !/^[a-z][a-z0-9_]{0,511}$/.test(row.templateName) ||
        typeof row.languageCode !== 'string' ||
        !/^[a-z]{2,3}(?:_[A-Z]{2})?$/.test(row.languageCode))) ||
    (row.notificationKind !== undefined &&
      !['BOOKING_CONFIRMED', 'BOOKING_SUMMARY', 'BALANCE_REMINDER'].includes(
        String(row.notificationKind),
      )) ||
    (row.notificationKind === 'BALANCE_REMINDER' &&
      row.reminderDay !== 3 &&
      row.reminderDay !== 7) ||
    (row.bodyParameters !== undefined &&
      (!Array.isArray(row.bodyParameters) ||
        row.bodyParameters.length > 20 ||
        row.bodyParameters.some((item) => typeof item !== 'string' || item.length > 1_024)))
  ) {
    throw new Error('WHATSAPP_EVENT_PAYLOAD_INVALID');
  }
  return {
    ...(typeof row.templateName === 'string' ? { templateName: row.templateName } : {}),
    ...(typeof row.languageCode === 'string' ? { languageCode: row.languageCode } : {}),
    ...(row.bodyParameters === undefined ? {} : { bodyParameters: row.bodyParameters as string[] }),
    ...(row.notificationKind === undefined
      ? {}
      : {
          notificationKind: row.notificationKind as Envelope['notificationKind'],
        }),
    ...(row.reminderDay === 3 || row.reminderDay === 7
      ? { reminderDay: row.reminderDay }
      : {}),
  };
}

@Injectable()
export class WhatsAppDeliveryWorker implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(WhatsAppDeliveryWorker.name);
  private timer: NodeJS.Timeout | undefined;
  private running = false;
  private paused = false;
  private lastBalanceReminderScanAt = 0;
  private readonly workerId = 'whatsapp:' + randomUUID();

  constructor(
    private readonly prisma: PrismaService,
    private readonly client: WhatsAppCloudApiClient,
    private readonly deliveries: WhatsAppDeliveryPersistence,
    private readonly outbox: OutboxService,
    private readonly allocation: PaymentAllocationService,
    private readonly pii: ParticipantPiiEncryptionService,
  ) {}

  async onModuleInit(): Promise<void> {
    if (this.paused || (await isRuntimeMaintenanceActive())) {
      this.paused = true;
      return;
    }
    this.timer = setInterval(() => {
      void this.processBatch().catch(() => this.logger.error('WhatsApp delivery batch failed'));
    }, 5_000);
    this.timer.unref();
    void this.processBatch().catch(() =>
      this.logger.error('WhatsApp delivery initial batch failed'),
    );
  }

  async pauseForMaintenance(): Promise<void> {
    this.paused = true;
    if (this.timer) clearInterval(this.timer);
    this.timer = undefined;
    const deadline = Date.now() + 120_000;
    while (this.running && Date.now() < deadline)
      await new Promise((resolve) => setTimeout(resolve, 25));
    if (this.running) throw new Error('WHATSAPP_WORKER_DRAIN_TIMEOUT');
  }

  async resumeAfterMaintenance(): Promise<void> {
    this.paused = false;
    await this.onModuleInit();
  }
  async onModuleDestroy(): Promise<void> {
    await this.pauseForMaintenance();
  }

  async processBatch(): Promise<void> {
    if (this.paused || this.running || (await isRuntimeMaintenanceActive())) return;
    this.running = true;
    try {
      await this.enqueueDueBalanceReminders();
      await this.cancelDisabledAutomaticMessages();
      await this.recoverExpiredLeases();
      for (let count = 0; count < 10 && !this.paused; count += 1) {
        const claimed = await this.prisma.$queryRawUnsafe<ClaimedMessage[]>(
          'WITH candidate AS (SELECT id, event_type FROM outbox_messages WHERE event_type = ANY($1::varchar[]) ' +
            "AND status IN ('PENDING', 'RETRY_WAIT') AND available_at <= NOW() " +
            'AND (lease_until IS NULL OR lease_until <= NOW()) ORDER BY available_at, created_at ' +
            'FOR UPDATE SKIP LOCKED LIMIT 1) ' +
            "UPDATE outbox_messages message SET status = 'PROCESSING', lease_owner = $2, " +
            "lease_until = NOW() + INTERVAL '45 seconds', attempt_count = message.attempt_count + 1 " +
            'FROM candidate WHERE message.id = candidate.id RETURNING message.id::text AS id, message.attempt_count, message.event_type, message.aggregate_id::text AS aggregate_id',
          [
            AUTOMATIC_EVENT,
            MANUAL_EVENT,
            FORFEITURE_EVENT,
            BOOKING_CONFIRMED_EVENT,
            BOOKING_CONFIRMATION_EVENT,
            BOOKING_SUMMARY_EVENT,
          ],
          this.workerId,
        );
        const message = claimed[0];
        if (!message) break;
        if (message.event_type === FORFEITURE_EVENT) {
          try {
            await this.enqueueForfeitureNotification(message);
          } catch (error) {
            const code =
              error instanceof Error && /^WHATSAPP_[A-Z0-9_]{1,100}$/.test(error.message)
                ? error.message
                : 'WHATSAPP_FORFEITURE_ENQUEUE_FAILED';
            await this.recordFailure(message, undefined, code);
          }
          continue;
        }
        if (message.event_type === BOOKING_CONFIRMED_EVENT) {
          try {
            await this.enqueueBookingConfirmations(message);
          } catch (error) {
            const code =
              error instanceof Error && /^WHATSAPP_[A-Z0-9_]{1,100}$/.test(error.message)
                ? error.message
                : 'WHATSAPP_BOOKING_CONFIRMATION_ENQUEUE_FAILED';
            await this.recordFailure(message, undefined, code);
          }
          continue;
        }
        const deliveryClaimed = await this.prisma.$executeRawUnsafe(
          "UPDATE notification_deliveries SET status = 'PROCESSING', updated_at = NOW() " +
            "WHERE outbox_message_id = $1::uuid AND channel = 'WHATSAPP' AND status IN ('PENDING', 'RETRY_WAIT') " +
            "AND EXISTS (SELECT 1 FROM outbox_messages WHERE id = $1::uuid AND status = 'PROCESSING' " +
            'AND lease_owner = $2 AND lease_until > NOW())',
          message.id,
          this.workerId,
        );
        if (deliveryClaimed !== 1) {
          await this.finishWithoutDelivery(message.id);
          continue;
        }
        await this.deliver(message);
      }
    } finally {
      this.running = false;
    }
  }

  private async recoverExpiredLeases(): Promise<void> {
    await this.prisma.$transaction(async (tx) => {
      const expired = await tx.$queryRawUnsafe<ExpiredMessage[]>(
        'SELECT message.id::text AS id, message.attempt_count, message.event_type, ' +
          'delivery.id::text AS delivery_id, delivery.status AS delivery_status ' +
          'FROM outbox_messages message LEFT JOIN notification_deliveries delivery ' +
          "ON delivery.outbox_message_id = message.id AND delivery.channel = 'WHATSAPP' " +
          "WHERE message.event_type = ANY($1::varchar[]) AND message.status = 'PROCESSING' " +
          'AND message.lease_until <= NOW() ORDER BY message.lease_until, message.created_at ' +
          'FOR UPDATE OF message SKIP LOCKED LIMIT 50',
        [
          AUTOMATIC_EVENT,
          MANUAL_EVENT,
          FORFEITURE_EVENT,
          BOOKING_CONFIRMED_EVENT,
          BOOKING_CONFIRMATION_EVENT,
          BOOKING_SUMMARY_EVENT,
        ],
      );

      for (const message of expired) {
        if (
          message.event_type === FORFEITURE_EVENT ||
          message.event_type === BOOKING_CONFIRMED_EVENT
        ) {
          await tx.$executeRawUnsafe(
            "UPDATE outbox_messages SET status = 'RETRY_WAIT', available_at = NOW(), " +
              'lease_owner = NULL, lease_until = NULL, last_error = NULL ' +
              "WHERE id = $1::uuid AND status = 'PROCESSING' AND lease_until <= NOW()",
            message.id,
          );
          continue;
        }

        // A PROCESSING recipient may already have been accepted by Meta. Since the
        // provider does not offer a verified idempotency contract, never resend it
        // automatically after a worker crash or an uncertain network outcome.
        const outcomeUnknown = message.delivery_status === 'PROCESSING';
        const safeToRetry = ['PENDING', 'RETRY_WAIT'].includes(message.delivery_status ?? '');
        const errorCode = outcomeUnknown
          ? 'WHATSAPP_DELIVERY_OUTCOME_UNKNOWN'
          : safeToRetry
            ? 'WHATSAPP_DELIVERY_LEASE_EXPIRED_BEFORE_SEND'
            : message.delivery_id
              ? 'WHATSAPP_DELIVERY_STATE_UNRECOVERABLE'
              : 'WHATSAPP_DELIVERY_RECORD_MISSING';
        const status = safeToRetry ? 'RETRY_WAIT' : 'DEAD_LETTER';
        const rows = await tx.$queryRawUnsafe<Array<{ id: string }>>(
          'UPDATE outbox_messages SET status = $2, available_at = NOW(), lease_owner = NULL, ' +
            'lease_until = NULL, last_error = $3, ' +
            "dead_lettered_at = CASE WHEN $2::varchar = 'DEAD_LETTER' THEN NOW() ELSE NULL END " +
            "WHERE id = $1::uuid AND status = 'PROCESSING' AND lease_until <= NOW() " +
            'RETURNING id::text AS id',
          message.id,
          status,
          errorCode,
        );
        if (!rows.length || !outcomeUnknown || !message.delivery_id) continue;

        await tx.$executeRawUnsafe(
          "UPDATE notification_deliveries SET status = 'FAILED', updated_at = NOW() " +
            "WHERE id = $1::uuid AND status = 'PROCESSING'",
          message.delivery_id,
        );
        await tx.$executeRawUnsafe(
          'INSERT INTO notification_delivery_attempts ' +
            '(notification_delivery_id, attempt_number, status, error_code, attempted_at) ' +
            "VALUES ($1::uuid, $2, 'FAILED', $3, NOW()) " +
            'ON CONFLICT (notification_delivery_id, attempt_number) DO NOTHING',
          message.delivery_id,
          message.attempt_count,
          errorCode,
        );
      }
    });
  }

  private async enqueueBookingConfirmations(message: ClaimedMessage): Promise<void> {
    if (!(await this.automationEnabledForEvent(message.id))) {
      await this.finishSourceEvent(message, 'AUTOMATION_DISABLED');
      return;
    }
    const templateName = process.env.WHATSAPP_BOOKING_CONFIRMATION_TEMPLATE_NAME?.trim() ?? '';
    const languageCode =
      process.env.WHATSAPP_BOOKING_CONFIRMATION_TEMPLATE_LANGUAGE_CODE?.trim() ?? '';
    if (
      !/^[a-z][a-z0-9_]{0,511}$/.test(templateName) ||
      !/^[a-z]{2,3}(?:_[A-Z]{2})?$/.test(languageCode)
    ) {
      await this.recordFailure(
        message,
        undefined,
        'WHATSAPP_BOOKING_CONFIRMATION_TEMPLATE_NOT_CONFIGURED',
      );
      return;
    }

    await this.prisma.$transaction(async (tx) => {
      const recipients = await tx.$queryRawUnsafe<BookingConfirmationRecipient[]>(
        'SELECT participant.id::text AS participant_id, participant.phone_ciphertext ' +
          'FROM booking_participants participant ' +
          "INNER JOIN bookings booking ON booking.id = participant.booking_id AND booking.status = 'CONFIRMED' " +
          'INNER JOIN booking_participant_departure_assignments assignment ' +
          'ON assignment.booking_participant_id = participant.id AND assignment.booking_id = booking.id ' +
          "AND assignment.status = 'ACTIVE' " +
          "WHERE booking.id = $1::uuid AND participant.status = 'ACTIVE' " +
          'ORDER BY participant.participant_reference FOR UPDATE OF participant',
        message.aggregate_id,
      );
      for (const recipient of recipients) {
        const created = await this.outbox.enqueue(tx, {
          deduplicationKey:
            'whatsapp:booking-confirmed:' + message.id + ':' + recipient.participant_id,
          eventType: BOOKING_CONFIRMATION_EVENT,
          eventVersion: 1,
          aggregateType: 'BOOKING_PARTICIPANT',
          aggregateId: recipient.participant_id,
          payload: { templateName, languageCode, notificationKind: 'BOOKING_CONFIRMED' },
        });
        if (!recipient.phone_ciphertext) {
          await tx.$executeRawUnsafe(
            "UPDATE outbox_messages SET status = 'DEAD_LETTER', dead_lettered_at = NOW(), " +
              "last_error = 'WHATSAPP_RECIPIENT_UNAVAILABLE' WHERE id = $1::uuid AND status = 'PENDING'",
            created.outboxMessageId,
          );
          continue;
        }
        await this.deliveries.createPending(
          tx,
          created.outboxMessageId,
          this.deliveries.revealRecipient(recipient.phone_ciphertext),
        );
      }
      const bookers = await tx.$queryRawUnsafe<BookingSummaryRecipient[]>(
        'SELECT booker.id::text AS booker_id, booker.phone, booker.phone_ciphertext FROM bookings booking ' +
          'INNER JOIN bookers booker ON booker.id = booking.booker_id ' +
          "WHERE booking.id = $1::uuid AND booking.status = 'CONFIRMED' FOR UPDATE OF booker",
        message.aggregate_id,
      );
      const booker = bookers[0];
      if (booker) {
        const summary = await this.outbox.enqueue(tx, {
          deduplicationKey: 'whatsapp:booking-summary:' + message.id + ':' + booker.booker_id,
          eventType: BOOKING_SUMMARY_EVENT,
          eventVersion: 1,
          aggregateType: 'BOOKING',
          aggregateId: message.aggregate_id,
          payload: { notificationKind: 'BOOKING_SUMMARY' },
        });
        const bookerPhone = booker.phone_ciphertext
          ? this.pii.decrypt(booker.phone_ciphertext, 'BOOKER_PHONE')
          : booker.phone;
        if (!bookerPhone || !E164_PATTERN.test(bookerPhone)) {
          await tx.$executeRawUnsafe(
            "UPDATE outbox_messages SET status = 'DEAD_LETTER', dead_lettered_at = NOW(), " +
              "last_error = 'WHATSAPP_BOOKER_RECIPIENT_UNAVAILABLE' WHERE id = $1::uuid AND status = 'PENDING'",
            summary.outboxMessageId,
          );
        } else {
          await this.deliveries.createPending(tx, summary.outboxMessageId, bookerPhone);
        }
      }
      const completed = await tx.$executeRawUnsafe(
        "UPDATE outbox_messages SET status = 'PROCESSED', processed_at = NOW(), lease_owner = NULL, " +
          'lease_until = NULL, last_error = NULL WHERE id = $1::uuid AND event_type = $2 ' +
          "AND status = 'PROCESSING' AND lease_owner = $3 AND lease_until > NOW()",
        message.id,
        BOOKING_CONFIRMED_EVENT,
        this.workerId,
      );
      if (completed !== 1) throw new Error('WHATSAPP_BOOKING_CONFIRMATION_LEASE_LOST');
    });
  }

  private async finishSourceEvent(message: ClaimedMessage, reason: string): Promise<void> {
    const completed = await this.prisma.$executeRawUnsafe(
      "UPDATE outbox_messages SET status = 'PROCESSED', processed_at = NOW(), lease_owner = NULL, " +
        'lease_until = NULL, last_error = $4 WHERE id = $1::uuid AND event_type = $2 ' +
        "AND status = 'PROCESSING' AND lease_owner = $3 AND lease_until > NOW()",
      message.id,
      message.event_type,
      this.workerId,
      reason,
    );
    if (completed !== 1) throw new Error('WHATSAPP_SOURCE_EVENT_LEASE_LOST');
  }

  private async automationEnabledForEvent(messageId: string): Promise<boolean> {
    const rows = await this.prisma.$queryRawUnsafe<Array<{ enabled: boolean }>>(
      'SELECT EXISTS (' +
        'SELECT 1 FROM outbox_messages message INNER JOIN app_settings setting ' +
        "ON setting.setting_key = $2 AND setting.setting_value = 'true'::jsonb " +
        'AND setting.updated_at <= message.created_at WHERE message.id = $1::uuid' +
        ') AS enabled',
      messageId,
      SETTING_KEY,
    );
    return rows[0]?.enabled === true;
  }

  private async bookingConfirmationParameters(
    participantId: string,
  ): Promise<BookingConfirmationParameters | null> {
    const rows = await this.prisma.$queryRawUnsafe<BookingConfirmationParameters[]>(
      'SELECT participant.full_name, participant.full_name_ciphertext, booking.booking_reference, participant.participant_reference, ' +
        "departure.departure_reference, COALESCE(revision.content_snapshot #>> '{content,title}', product.slug) AS trip_title " +
        'FROM booking_participants participant ' +
        "INNER JOIN bookings booking ON booking.id = participant.booking_id AND booking.status = 'CONFIRMED' " +
        'INNER JOIN booking_participant_departure_assignments assignment ' +
        'ON assignment.booking_participant_id = participant.id AND assignment.booking_id = booking.id ' +
        "AND assignment.status = 'ACTIVE' " +
        'INNER JOIN departures departure ON departure.id = assignment.departure_id ' +
        'INNER JOIN travel_products product ON product.id = booking.travel_product_id ' +
        'LEFT JOIN travel_product_revisions revision ON revision.id = product.published_revision_id ' +
        "WHERE participant.id = $1::uuid AND participant.status = 'ACTIVE' " +
        'ORDER BY assignment.assignment_sequence DESC LIMIT 1',
      participantId,
    );
    const row = rows[0];
    if (!row) return null;
    return {
      ...row,
      full_name: row.full_name_ciphertext
        ? this.pii.decrypt(row.full_name_ciphertext, 'PARTICIPANT_NAME')
        : row.full_name,
    };
  }

  private async bookingSummaryParameters(
    bookingId: string,
  ): Promise<BookingSummaryParameters | null> {
    const rows = await this.prisma.$queryRawUnsafe<BookingSummaryParameters[]>(
      'SELECT booking.booking_reference, ' +
        "COALESCE(revision.content_snapshot #>> '{content,title}', product.slug) AS trip_title, " +
        "COALESCE(STRING_AGG(DISTINCT departure.departure_reference, ', ' ORDER BY departure.departure_reference), 'Belum ditetapkan') AS departure_references, " +
        'COUNT(DISTINCT participant.id)::int AS participant_count, ' +
        "'Terkonfirmasi'::text AS confirmation_status " +
        'FROM bookings booking ' +
        'INNER JOIN travel_products product ON product.id = booking.travel_product_id ' +
        'LEFT JOIN travel_product_revisions revision ON revision.id = product.published_revision_id ' +
        "LEFT JOIN booking_participants participant ON participant.booking_id = booking.id AND participant.status = 'ACTIVE' " +
        "LEFT JOIN booking_participant_departure_assignments assignment ON assignment.booking_participant_id = participant.id AND assignment.booking_id = booking.id AND assignment.status = 'ACTIVE' " +
        'LEFT JOIN departures departure ON departure.id = assignment.departure_id ' +
        "WHERE booking.id = $1::uuid AND booking.status = 'CONFIRMED' " +
        'GROUP BY booking.id, product.slug, revision.content_snapshot',
      bookingId,
    );
    return rows[0] ?? null;
  }

  private async enqueueDueBalanceReminders(): Promise<void> {
    const now = Date.now();
    if (now - this.lastBalanceReminderScanAt < 60_000) return;
    const templateName = process.env.WHATSAPP_BALANCE_REMINDER_TEMPLATE_NAME?.trim() ?? '';
    const languageCode =
      process.env.WHATSAPP_BALANCE_REMINDER_TEMPLATE_LANGUAGE_CODE?.trim() ?? '';
    if (
      !/^[a-z][a-z0-9_]{0,511}$/.test(templateName) ||
      !/^[a-z]{2,3}(?:_[A-Z]{2})?$/.test(languageCode)
    ) {
      return;
    }
    this.lastBalanceReminderScanAt = now;

    try {
      await this.prisma.$transaction(async (tx) => {
        const candidates = await tx.$queryRawUnsafe<BalanceReminderCandidate[]>(
          'WITH jakarta_clock AS (' +
            "SELECT (clock_timestamp() AT TIME ZONE 'Asia/Jakarta')::date AS today) " +
            'SELECT participant.id::text AS participant_id, booking.id::text AS booking_id, ' +
            'departure.id::text AS departure_id, participant.phone_ciphertext, ' +
            '((departure.starts_at AT TIME ZONE \'Asia/Jakarta\')::date - jakarta_clock.today)::integer AS reminder_day ' +
            'FROM booking_participant_departure_assignments assignment ' +
            'INNER JOIN booking_participants participant ON participant.id = assignment.booking_participant_id ' +
            'AND participant.booking_id = assignment.booking_id AND participant.status = \'ACTIVE\' ' +
            'INNER JOIN bookings booking ON booking.id = assignment.booking_id AND booking.status = \'CONFIRMED\' ' +
            'INNER JOIN payment_obligations obligation ON obligation.booking_id = booking.id ' +
            'AND obligation.payment_plan = \'DEPOSIT_AND_BALANCE\' AND obligation.balance_due_at IS NOT NULL ' +
            'INNER JOIN departures departure ON departure.id = assignment.departure_id AND departure.status = \'PUBLISHED\' ' +
            'INNER JOIN capacity_allocation_participants membership ON membership.assignment_id = assignment.id ' +
            'AND membership.status = \'ACTIVE\' ' +
            'INNER JOIN capacity_allocations allocation ON allocation.id = membership.capacity_allocation_id ' +
            'AND allocation.status = \'ACTIVE\' AND allocation.departure_id = assignment.departure_id ' +
            'INNER JOIN app_settings setting ON setting.setting_key = $1 AND setting.setting_value = \'true\'::jsonb ' +
            'CROSS JOIN jakarta_clock ' +
            'WHERE assignment.status = \'ACTIVE\' AND assignment.balance_due_at IS NOT NULL ' +
            'AND participant.phone_ciphertext IS NOT NULL ' +
            'AND ((departure.starts_at AT TIME ZONE \'Asia/Jakarta\')::date - jakarta_clock.today) IN (7, 3) ' +
            'AND setting.updated_at <= (jakarta_clock.today::timestamp AT TIME ZONE \'Asia/Jakarta\') ' +
            'AND NOT EXISTS (SELECT 1 FROM outbox_messages existing WHERE existing.deduplication_key = ' +
            "'whatsapp:balance-reminder:' || departure.id::text || ':' || participant.id::text || ':H-' || " +
            '((departure.starts_at AT TIME ZONE \'Asia/Jakarta\')::date - jakarta_clock.today)::text) ' +
            'ORDER BY departure.starts_at ASC, participant.id ASC LIMIT 5000',
          SETTING_KEY,
        );

        const remainingByBooking = new Map<string, Map<string, bigint>>();
        for (const candidate of candidates) {
          if (!remainingByBooking.has(candidate.booking_id)) {
            const shares = await this.allocation.getRemainingActiveParticipantShares(
              tx,
              candidate.booking_id,
            );
            remainingByBooking.set(
              candidate.booking_id,
              new Map(shares.map((share) => [share.participantId, share.amountMinor] as const)),
            );
          }
          const remaining =
            remainingByBooking.get(candidate.booking_id)?.get(candidate.participant_id) ?? 0n;
          if (remaining <= 0n) continue;

          const deduplicationKey =
            'whatsapp:balance-reminder:' +
            candidate.departure_id +
            ':' +
            candidate.participant_id +
            ':H-' +
            candidate.reminder_day;
          const payload = JSON.stringify({
            templateName,
            languageCode,
            notificationKind: 'BALANCE_REMINDER',
            reminderDay: candidate.reminder_day,
          });
          const inserted = await tx.$queryRawUnsafe<Array<{ id: string }>>(
            'INSERT INTO outbox_messages (' +
              'deduplication_key, event_type, event_version, aggregate_type, aggregate_id, payload, status' +
              ") VALUES ($1, $2, 1, 'BOOKING_PARTICIPANT', $3::uuid, $4::jsonb, 'PENDING') " +
              'ON CONFLICT (deduplication_key) DO NOTHING RETURNING id::text AS id',
            deduplicationKey,
            AUTOMATIC_EVENT,
            candidate.participant_id,
            payload,
          );
          if (!inserted[0]) continue;

          try {
            const recipient = this.deliveries.revealRecipient(candidate.phone_ciphertext);
            await this.deliveries.createPending(tx, inserted[0].id, recipient);
          } catch {
            await tx.$executeRawUnsafe(
              "UPDATE outbox_messages SET status = 'DEAD_LETTER', dead_lettered_at = NOW(), " +
                "last_error = 'WHATSAPP_RECIPIENT_UNAVAILABLE' WHERE id = $1::uuid AND status = 'PENDING'",
              inserted[0].id,
            );
          }
        }
      });
    } catch {
      this.logger.warn('WhatsApp balance reminder scheduling failed');
    }
  }

  private async balanceReminderParameters(
    participantId: string,
    reminderDay: 3 | 7,
  ): Promise<string[] | null> {
    const rows = await this.prisma.$queryRawUnsafe<BalanceReminderSource[]>(
      'SELECT participant.id::text AS participant_id, booking.id::text AS booking_id, ' +
        'participant.full_name, participant.full_name_ciphertext, booking.booking_reference, ' +
        'departure.departure_reference ' +
        'FROM booking_participants participant ' +
        "INNER JOIN bookings booking ON booking.id = participant.booking_id AND booking.status = 'CONFIRMED' " +
        'INNER JOIN booking_participant_departure_assignments assignment ' +
        'ON assignment.booking_participant_id = participant.id AND assignment.booking_id = booking.id ' +
        "AND assignment.status = 'ACTIVE' " +
        "INNER JOIN payment_obligations obligation ON obligation.booking_id = booking.id AND obligation.payment_plan = 'DEPOSIT_AND_BALANCE' " +
        'AND obligation.balance_due_at IS NOT NULL ' +
        "INNER JOIN departures departure ON departure.id = assignment.departure_id AND departure.status = 'PUBLISHED' " +
        'INNER JOIN capacity_allocation_participants membership ON membership.assignment_id = assignment.id ' +
        "AND membership.status = 'ACTIVE' " +
        "INNER JOIN capacity_allocations allocation ON allocation.id = membership.capacity_allocation_id AND allocation.status = 'ACTIVE' " +
        "WHERE participant.id = $1::uuid AND participant.status = 'ACTIVE' AND participant.phone_ciphertext IS NOT NULL " +
        "AND assignment.balance_due_at IS NOT NULL " +
        "AND ((departure.starts_at AT TIME ZONE 'Asia/Jakarta')::date - " +
        "(clock_timestamp() AT TIME ZONE 'Asia/Jakarta')::date) = $2::integer LIMIT 1",
      participantId,
      reminderDay,
    );
    const row = rows[0];
    if (!row) return null;
    const shares = await this.prisma.$transaction((tx) =>
      this.allocation.getRemainingActiveParticipantShares(tx, row.booking_id),
    );
    const remaining = shares.find((share) => share.participantId === participantId)?.amountMinor ?? 0n;
    if (remaining <= 0n) return null;

    let participantName: string;
    try {
      participantName = row.full_name_ciphertext
        ? this.pii.decrypt(row.full_name_ciphertext, 'PARTICIPANT_NAME')
        : row.full_name ?? '';
    } catch {
      throw new Error('WHATSAPP_PARTICIPANT_NAME_UNAVAILABLE');
    }
    if (!participantName) return null;
    const amount = new Intl.NumberFormat('id-ID', { maximumFractionDigits: 0 }).format(
      Number(minorUnitsToMoney(remaining)),
    );
    return [
      participantName,
      row.booking_reference,
      row.departure_reference,
      'H-' + reminderDay,
      amount,
    ];
  }

  private async cancelDisabledAutomaticMessages(): Promise<void> {
    await this.prisma.$transaction(async (tx) => {
      const rows = await tx.$queryRawUnsafe<Array<{ id: string }>>(
        "UPDATE outbox_messages message SET status = 'PROCESSED', processed_at = NOW(), last_error = 'AUTOMATION_DISABLED' " +
          "WHERE message.event_type = ANY($1::varchar[]) AND message.status IN ('PENDING', 'RETRY_WAIT') " +
          "AND NOT EXISTS (SELECT 1 FROM app_settings setting WHERE setting.setting_key = $2 AND setting.setting_value = 'true'::jsonb) " +
          'RETURNING message.id::text AS id',
        [AUTOMATIC_EVENT, BOOKING_CONFIRMATION_EVENT, BOOKING_SUMMARY_EVENT],
        SETTING_KEY,
      );
      if (rows.length)
        await tx.$executeRawUnsafe(
          "UPDATE notification_deliveries SET status = 'CANCELLED', updated_at = NOW() " +
            "WHERE channel = 'WHATSAPP' AND status IN ('PENDING', 'RETRY_WAIT') " +
            'AND outbox_message_id = ANY($1::uuid[])',
          rows.map((row) => row.id),
        );
    });
  }

  private async enqueueForfeitureNotification(message: ClaimedMessage): Promise<void> {
    if (!(await this.automationEnabledForEvent(message.id))) {
      await this.finishForfeitureEvent(message.id, 'AUTOMATION_DISABLED');
      return;
    }
    const templateName = process.env.WHATSAPP_FORFEITURE_TEMPLATE_NAME?.trim() ?? '';
    const languageCode = process.env.WHATSAPP_FORFEITURE_TEMPLATE_LANGUAGE_CODE?.trim() ?? '';
    if (
      !/^[a-z][a-z0-9_]{0,511}$/.test(templateName) ||
      !/^[a-z]{2,3}(?:_[A-Z]{2})?$/.test(languageCode)
    ) {
      await this.finishForfeitureEvent(message.id, 'WHATSAPP_FORFEITURE_TEMPLATE_NOT_CONFIGURED');
      return;
    }
    const source = await this.deliveries.revealForfeitedParticipantRecipient(
      this.prisma,
      message.id,
      this.workerId,
    );
    if (!source) {
      await this.finishForfeitureEvent(message.id, 'WHATSAPP_FORFEITURE_RECIPIENT_UNAVAILABLE');
      return;
    }
    if (!(await this.automationEnabledForEvent(message.id))) {
      await this.finishForfeitureEvent(message.id, 'AUTOMATION_DISABLED');
      return;
    }
    await this.prisma.$transaction(async (tx) => {
      const created = await this.outbox.enqueue(tx, {
        deduplicationKey: 'whatsapp:participant-forfeited:' + source.participantId,
        eventType: AUTOMATIC_EVENT,
        eventVersion: 1,
        aggregateType: 'BOOKING_PARTICIPANT',
        aggregateId: source.participantId,
        payload: { templateName, languageCode },
      });
      await this.deliveries.createPending(tx, created.outboxMessageId, source.recipient);
      const completed = await tx.$executeRawUnsafe(
        "UPDATE outbox_messages SET status = 'PROCESSED', processed_at = NOW(), lease_owner = NULL, " +
          'lease_until = NULL, last_error = NULL WHERE id = $1::uuid AND event_type = $2 ' +
          "AND status = 'PROCESSING' AND lease_owner = $3 AND lease_until > NOW()",
        message.id,
        FORFEITURE_EVENT,
        this.workerId,
      );
      if (completed !== 1) throw new Error('WHATSAPP_FORFEITURE_LEASE_LOST');
    });
  }

  private async finishForfeitureEvent(messageId: string, reason: string): Promise<void> {
    const completed = await this.prisma.$executeRawUnsafe(
      "UPDATE outbox_messages SET status = 'PROCESSED', processed_at = NOW(), lease_owner = NULL, " +
        'lease_until = NULL, last_error = $4 WHERE id = $1::uuid AND event_type = $2 ' +
        "AND status = 'PROCESSING' AND lease_owner = $3 AND lease_until > NOW()",
      messageId,
      FORFEITURE_EVENT,
      this.workerId,
      reason,
    );
    if (completed !== 1) throw new Error('WHATSAPP_FORFEITURE_LEASE_LOST');
  }

  private async deliver(message: ClaimedMessage): Promise<void> {
    let deliveryId: string | undefined;
    try {
      const rows = await this.prisma.$queryRawUnsafe<
        Array<{ id: string; payload: unknown; event_type: string; aggregate_id: string }>
      >(
        'SELECT message.event_type, message.payload, message.aggregate_id::text AS aggregate_id, delivery.id::text AS id FROM outbox_messages message ' +
          'JOIN notification_deliveries delivery ON delivery.outbox_message_id = message.id ' +
          "WHERE message.id = $1::uuid AND message.status = 'PROCESSING' AND message.lease_owner = $2 " +
          "AND message.lease_until > NOW() AND delivery.channel = 'WHATSAPP' AND delivery.status = 'PROCESSING' LIMIT 1",
        message.id,
        this.workerId,
      );
      const row = rows[0];
      deliveryId = row?.id;
      if (!row || !deliveryId) throw new Error('WHATSAPP_DELIVERY_RECORD_MISSING');
      if (
        [AUTOMATIC_EVENT, BOOKING_CONFIRMATION_EVENT, BOOKING_SUMMARY_EVENT].includes(
          row.event_type,
        ) &&
        !(await this.automationEnabledForEvent(message.id))
      ) {
        await this.cancelClaimed(message.id, deliveryId);
        return;
      }
      const envelope = parseEnvelope(row.payload);
      let bodyParameters = envelope.bodyParameters;
      if (envelope.notificationKind === 'BOOKING_CONFIRMED') {
        const parameters = await this.bookingConfirmationParameters(row.aggregate_id);
        if (!parameters) {
          await this.cancelClaimed(message.id, deliveryId, 'PARTICIPANT_NOT_ELIGIBLE');
          return;
        }
        bodyParameters = [
          parameters.full_name,
          parameters.booking_reference,
          parameters.trip_title,
          parameters.departure_reference,
          parameters.participant_reference,
        ];
      } else if (envelope.notificationKind === 'BALANCE_REMINDER') {
        const parameters =
          envelope.reminderDay === 3 || envelope.reminderDay === 7
            ? await this.balanceReminderParameters(row.aggregate_id, envelope.reminderDay)
            : null;
        if (!parameters) {
          await this.cancelClaimed(message.id, deliveryId, 'BALANCE_REMINDER_NOT_ELIGIBLE');
          return;
        }
        bodyParameters = parameters;
      } else if (envelope.notificationKind === 'BOOKING_SUMMARY') {
        const parameters = await this.bookingSummaryParameters(row.aggregate_id);
        if (!parameters) {
          await this.cancelClaimed(message.id, deliveryId, 'BOOKING_NOT_ELIGIBLE');
          return;
        }
        const templateName = process.env.WHATSAPP_BOOKING_SUMMARY_TEMPLATE_NAME?.trim() ?? '';
        const languageCode =
          process.env.WHATSAPP_BOOKING_SUMMARY_TEMPLATE_LANGUAGE_CODE?.trim() ?? '';
        if (
          !/^[a-z][a-z0-9_]{0,511}$/.test(templateName) ||
          !/^[a-z]{2,3}(?:_[A-Z]{2})?$/.test(languageCode)
        ) {
          throw new Error('WHATSAPP_BOOKING_SUMMARY_TEMPLATE_NOT_CONFIGURED');
        }
        bodyParameters = [
          parameters.booking_reference,
          parameters.trip_title,
          parameters.departure_references,
          String(parameters.participant_count),
          parameters.confirmation_status,
        ];
        envelope.templateName = templateName;
        envelope.languageCode = languageCode;
      }
      const recipient = await this.deliveries.revealForActiveLease(
        this.prisma,
        deliveryId,
        this.workerId,
      );
      if (!recipient) throw new Error('WHATSAPP_RECIPIENT_LEASE_UNAVAILABLE');
      if (
        [AUTOMATIC_EVENT, BOOKING_CONFIRMATION_EVENT, BOOKING_SUMMARY_EVENT].includes(
          row.event_type,
        ) &&
        !(await this.automationEnabledForEvent(message.id))
      ) {
        await this.cancelClaimed(message.id, deliveryId);
        return;
      }
      if (!envelope.templateName || !envelope.languageCode)
        throw new Error('WHATSAPP_TEMPLATE_CONFIGURATION_INVALID');
      const result = await this.client.sendTemplate({
        recipient,
        templateName: envelope.templateName,
        languageCode: envelope.languageCode,
        ...(bodyParameters === undefined ? {} : { bodyParameters }),
      });
      await this.prisma.$transaction(async (tx) => {
        const completed = await tx.$executeRawUnsafe(
          "UPDATE outbox_messages SET status = 'PROCESSED', processed_at = NOW(), lease_owner = NULL, " +
            "lease_until = NULL, last_error = NULL WHERE id = $1::uuid AND status = 'PROCESSING' " +
            'AND lease_owner = $2 AND lease_until > NOW()',
          message.id,
          this.workerId,
        );
        if (completed !== 1) return;
        const updated = await tx.$executeRawUnsafe(
          "UPDATE notification_deliveries SET status = 'ACCEPTED', provider_reference = $2, " +
            "updated_at = NOW() WHERE id = $1::uuid AND status = 'PROCESSING'",
          deliveryId,
          result.providerMessageId,
        );
        if (updated !== 1) throw new Error('WHATSAPP_DELIVERY_STATE_CONFLICT');
        await tx.$executeRawUnsafe(
          'INSERT INTO notification_delivery_attempts (notification_delivery_id, attempt_number, status, provider_reference, attempted_at) ' +
            "VALUES ($1::uuid, $2, 'SUCCEEDED', $3, NOW())",
          deliveryId,
          message.attempt_count,
          result.providerMessageId,
        );
      });
    } catch (error) {
      const code =
        error instanceof Error && /^WHATSAPP_[A-Z0-9_]{1,100}$/.test(error.message)
          ? error.message
          : 'WHATSAPP_DELIVERY_FAILED';
      await this.recordFailure(message, deliveryId, code);
      this.logger.warn(
        'WhatsApp delivery attempt failed; message=' + message.id + '; code=' + code,
      );
    }
  }

  private async cancelClaimed(
    messageId: string,
    deliveryId: string,
    reason = 'AUTOMATION_DISABLED',
  ): Promise<void> {
    await this.prisma.$transaction(async (tx) => {
      const released = await tx.$executeRawUnsafe(
        "UPDATE outbox_messages SET status = 'PROCESSED', processed_at = NOW(), lease_owner = NULL, " +
          "lease_until = NULL, last_error = $3 WHERE id = $1::uuid AND status = 'PROCESSING' " +
          'AND lease_owner = $2 AND lease_until > NOW()',
        messageId,
        this.workerId,
        reason,
      );
      if (released !== 1) return;
      const cancelled = await tx.$executeRawUnsafe(
        "UPDATE notification_deliveries SET status = 'CANCELLED', updated_at = NOW() WHERE id = $1::uuid AND status = 'PROCESSING'",
        deliveryId,
      );
      if (cancelled !== 1) throw new Error('WHATSAPP_DELIVERY_STATE_CONFLICT');
    });
  }

  private async finishWithoutDelivery(messageId: string): Promise<void> {
    await this.prisma.$executeRawUnsafe(
      "UPDATE outbox_messages SET status = 'PROCESSED', processed_at = NOW(), lease_owner = NULL, " +
        "lease_until = NULL, last_error = 'WHATSAPP_DELIVERY_RECORD_MISSING' WHERE id = $1::uuid " +
        "AND status = 'PROCESSING' AND lease_owner = $2 AND lease_until > NOW()",
      messageId,
      this.workerId,
    );
  }

  private async recordFailure(
    message: ClaimedMessage,
    deliveryId: string | undefined,
    code: string,
  ): Promise<void> {
    await this.prisma.$transaction(async (tx) => {
      const dead = message.attempt_count >= 8;
      const delay = Math.min(3_600, 2 ** Math.min(message.attempt_count, 10));
      const released = await tx.$executeRawUnsafe(
        "UPDATE outbox_messages SET status = $3, available_at = NOW() + ($4 * INTERVAL '1 second'), " +
          'lease_owner = NULL, lease_until = NULL, last_error = $5, dead_lettered_at = CASE WHEN $6 THEN NOW() ELSE NULL END ' +
          "WHERE id = $1::uuid AND status = 'PROCESSING' AND lease_owner = $2 AND lease_until > NOW()",
        message.id,
        this.workerId,
        dead ? 'DEAD_LETTER' : 'RETRY_WAIT',
        delay,
        code,
        dead,
      );
      if (released !== 1 || !deliveryId) return;
      const updated = await tx.$executeRawUnsafe(
        "UPDATE notification_deliveries SET status = $2, updated_at = NOW() WHERE id = $1::uuid AND status = 'PROCESSING'",
        deliveryId,
        dead ? 'FAILED' : 'RETRY_WAIT',
      );
      if (updated !== 1) throw new Error('WHATSAPP_DELIVERY_STATE_CONFLICT');
      await tx.$executeRawUnsafe(
        'INSERT INTO notification_delivery_attempts (notification_delivery_id, attempt_number, status, error_code, attempted_at, next_attempt_at) ' +
          "VALUES ($1::uuid, $2, 'FAILED', $3, NOW(), CASE WHEN $4 THEN NULL ELSE NOW() + ($5 * INTERVAL '1 second') END)",
        deliveryId,
        message.attempt_count,
        code,
        dead,
        delay,
      );
    });
  }
}
