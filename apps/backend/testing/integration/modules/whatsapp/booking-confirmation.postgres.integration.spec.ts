import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { PrismaService } from '@zirocraft/database';
import type { WhatsAppCloudApiClient } from '../../../../src/modules/whatsapp/cloud-api.client.js';
import { WhatsAppDeliveryPersistence } from '../../../../src/modules/whatsapp/delivery.persistence.js';
import type { WhatsAppRecipientProtectionService } from '../../../../src/modules/whatsapp/recipient-protection.service.js';
import { WhatsAppDeliveryWorker } from '../../../../src/modules/whatsapp/delivery.worker.js';
import { WhatsAppWebhookService } from '../../../../src/modules/whatsapp/webhook.service.js';
import { ParticipantPiiEncryptionService } from '../../../../src/modules/booking/security/participant-pii-encryption.service.js';
import { OutboxService } from '../../../../src/modules/outbox/outbox.service.js';
import { PaymentAllocationService } from '../../../../src/modules/payment/allocation.service.js';

const enabled = Boolean(process.env.DATABASE_URL);
const bookingId = randomUUID();
const productId = randomUUID();
const departureId = randomUUID();
const bookerId = randomUUID();
const participantIds = Array.from({ length: 5 }, () => randomUUID());
const outboxId = randomUUID();
const outboxKey = 'whatsapp-booking-confirmation-test:' + bookingId;
const settingKey = 'whatsapp.automation.enabled';
const previousTemplateName = process.env.WHATSAPP_BOOKING_CONFIRMATION_TEMPLATE_NAME;
const previousTemplateLanguage = process.env.WHATSAPP_BOOKING_CONFIRMATION_TEMPLATE_LANGUAGE_CODE;
const previousSummaryTemplateName = process.env.WHATSAPP_BOOKING_SUMMARY_TEMPLATE_NAME;
const previousSummaryTemplateLanguage = process.env.WHATSAPP_BOOKING_SUMMARY_TEMPLATE_LANGUAGE_CODE;
const previousPhoneNumberId = process.env.WHATSAPP_PHONE_NUMBER_ID;

describe.skipIf(!enabled)('WhatsApp booking confirmation PostgreSQL integration', () => {
  const db = enabled ? new PrismaService() : (undefined as unknown as PrismaService);
  let previousSetting:
    | { setting_value: unknown; updated_by_user_id: string | null; updated_at: Date }
    | undefined;

  beforeAll(async () => {
    await db.$connect();
    const settings = await db.$queryRawUnsafe<
      Array<{ setting_value: unknown; updated_by_user_id: string | null; updated_at: Date }>
    >(
      'SELECT setting_value, updated_by_user_id::text AS updated_by_user_id, updated_at FROM app_settings WHERE setting_key = $1',
      settingKey,
    );
    previousSetting = settings[0];
    await db.$executeRawUnsafe(
      'INSERT INTO app_settings (setting_key, setting_value, updated_at) ' +
        "VALUES ($1, 'true'::jsonb, clock_timestamp() - INTERVAL '1 minute') " +
        'ON CONFLICT (setting_key) DO UPDATE SET setting_value = EXCLUDED.setting_value, updated_at = EXCLUDED.updated_at',
      settingKey,
    );
    await db.$transaction(async (tx) => {
      await tx.$executeRawUnsafe("SET LOCAL session_replication_role = 'replica'");
      await tx.$executeRawUnsafe(
        'INSERT INTO bookers (id, full_name, email, phone) VALUES ($1::uuid, $2, $3, $4)',
        bookerId,
        'Test Booker',
        'wa-confirm-' + bookingId.slice(0, 8) + '@example.test',
        '+6281234567890',
      );
      await tx.$executeRawUnsafe(
        'INSERT INTO travel_products (id, slug, participation_type, status) VALUES ($1::uuid, $2, $3, $4)',
        productId,
        'wa-confirm-' + bookingId,
        'OPEN_TRIP',
        'DRAFT',
      );
      await tx.$executeRawUnsafe(
        'INSERT INTO departures (id, departure_reference, travel_product_id, price_package_id, starts_at, ends_at, booking_opens_at, booking_closes_at, status, capacity_unit, capacity_total, capacity_allocated) ' +
          "VALUES ($1::uuid, $2, $3::uuid, NULL, NOW() + INTERVAL '20 days', NOW() + INTERVAL '21 days', NOW() - INTERVAL '1 day', NOW() + INTERVAL '19 days', 'PUBLISHED', 'PARTICIPANT', 20, 5)",
        departureId,
        'WA-' + bookingId.slice(0, 8),
        productId,
      );
      await tx.$executeRawUnsafe(
        'INSERT INTO bookings (id, booking_reference, booker_id, travel_product_id, departure_id, price_package_id, meeting_point_id, status, participation_type_snapshot, participant_count, currency, grand_total, confirmed_at) ' +
          "VALUES ($1::uuid, $2, $3::uuid, $4::uuid, $5::uuid, $6::uuid, $7::uuid, 'CONFIRMED', 'OPEN_TRIP', 5, 'IDR', 500000, NOW())",
        bookingId,
        'BKG-WA-' + bookingId.slice(0, 8),
        bookerId,
        productId,
        departureId,
        randomUUID(),
        randomUUID(),
      );
      for (const [index, participantId] of participantIds.entries()) {
        await tx.$executeRawUnsafe(
          'INSERT INTO booking_participants (id, participant_reference, booking_id, full_name, phone_ciphertext, phone_lookup_hash, phone_masked, status) ' +
            "VALUES ($1::uuid, $2, $3::uuid, $4, $5, repeat('c', 64), '••••7890', 'ACTIVE')",
          participantId,
          'P-WA-' + index,
          bookingId,
          'Participant ' + index,
          'test-participant-phone-ciphertext-' + index,
        );
        await tx.$executeRawUnsafe(
          'INSERT INTO booking_participant_departure_assignments (booking_id, booking_participant_id, departure_id, assignment_sequence, status) ' +
            "VALUES ($1::uuid, $2::uuid, $3::uuid, 1, 'ACTIVE')",
          bookingId,
          participantId,
          departureId,
        );
      }
      await tx.$executeRawUnsafe(
        'INSERT INTO outbox_messages (id, deduplication_key, event_type, event_version, aggregate_type, aggregate_id, payload, status) ' +
          "VALUES ($1::uuid, $2, 'BOOKING_CONFIRMED', 1, 'BOOKING', $3::uuid, '{}'::jsonb, 'PENDING')",
        outboxId,
        outboxKey,
        bookingId,
      );
    });
  });

  afterAll(async () => {
    if (!db) return;
    await db.$transaction(async (tx) => {
      await tx.$executeRawUnsafe("SET LOCAL session_replication_role = 'replica'");
      await tx.$executeRawUnsafe(
        'DELETE FROM notification_delivery_attempts WHERE notification_delivery_id IN ' +
          '(SELECT id FROM notification_deliveries WHERE outbox_message_id IN ' +
          '(SELECT id FROM outbox_messages WHERE deduplication_key LIKE $1))',
        'whatsapp:booking-confirmed:' + outboxId + ':%',
      );
      await tx.$executeRawUnsafe(
        'DELETE FROM notification_delivery_attempts WHERE notification_delivery_id IN ' +
          '(SELECT id FROM notification_deliveries WHERE outbox_message_id IN ' +
          '(SELECT id FROM outbox_messages WHERE deduplication_key LIKE $1))',
        'whatsapp:booking-summary:' + outboxId + ':%',
      );
      await tx.$executeRawUnsafe(
        'DELETE FROM notification_deliveries WHERE outbox_message_id IN ' +
          '(SELECT id FROM outbox_messages WHERE deduplication_key LIKE $1)',
        'whatsapp:booking-summary:' + outboxId + ':%',
      );
      await tx.$executeRawUnsafe(
        'DELETE FROM notification_deliveries WHERE outbox_message_id IN ' +
          '(SELECT id FROM outbox_messages WHERE deduplication_key LIKE $1)',
        'whatsapp:booking-confirmed:' + outboxId + ':%',
      );
      await tx.$executeRawUnsafe(
        'DELETE FROM outbox_messages WHERE deduplication_key = $1',
        outboxKey,
      );
      await tx.$executeRawUnsafe(
        'DELETE FROM outbox_messages WHERE deduplication_key LIKE $1',
        'whatsapp:booking-confirmed:' + outboxId + ':%',
      );
      await tx.$executeRawUnsafe(
        'DELETE FROM outbox_messages WHERE deduplication_key LIKE $1',
        'whatsapp:booking-summary:' + outboxId + ':%',
      );
      await tx.$executeRawUnsafe(
        'DELETE FROM booking_participant_departure_assignments WHERE booking_id = $1::uuid',
        bookingId,
      );
      await tx.$executeRawUnsafe(
        'DELETE FROM booking_participants WHERE booking_id = $1::uuid',
        bookingId,
      );
      await tx.$executeRawUnsafe('DELETE FROM bookings WHERE id = $1::uuid', bookingId);
      await tx.$executeRawUnsafe('DELETE FROM departures WHERE id = $1::uuid', departureId);
      await tx.$executeRawUnsafe('DELETE FROM travel_products WHERE id = $1::uuid', productId);
      await tx.$executeRawUnsafe('DELETE FROM bookers WHERE id = $1::uuid', bookerId);
      if (previousSetting) {
        await tx.$executeRawUnsafe(
          'UPDATE app_settings SET setting_value = $2::jsonb, updated_by_user_id = $3::uuid, updated_at = $4::timestamptz WHERE setting_key = $1',
          settingKey,
          JSON.stringify(previousSetting.setting_value),
          previousSetting.updated_by_user_id,
          previousSetting.updated_at,
        );
      } else {
        await tx.$executeRawUnsafe('DELETE FROM app_settings WHERE setting_key = $1', settingKey);
      }
    });
    if (previousTemplateName === undefined)
      vi.stubEnv('WHATSAPP_BOOKING_CONFIRMATION_TEMPLATE_NAME', '');
    else vi.stubEnv('WHATSAPP_BOOKING_CONFIRMATION_TEMPLATE_NAME', previousTemplateName);
    if (previousTemplateLanguage === undefined)
      vi.stubEnv('WHATSAPP_BOOKING_CONFIRMATION_TEMPLATE_LANGUAGE_CODE', '');
    else
      vi.stubEnv('WHATSAPP_BOOKING_CONFIRMATION_TEMPLATE_LANGUAGE_CODE', previousTemplateLanguage);
    if (previousSummaryTemplateName === undefined)
      vi.stubEnv('WHATSAPP_BOOKING_SUMMARY_TEMPLATE_NAME', '');
    else vi.stubEnv('WHATSAPP_BOOKING_SUMMARY_TEMPLATE_NAME', previousSummaryTemplateName);
    if (previousSummaryTemplateLanguage === undefined)
      vi.stubEnv('WHATSAPP_BOOKING_SUMMARY_TEMPLATE_LANGUAGE_CODE', '');
    else
      vi.stubEnv(
        'WHATSAPP_BOOKING_SUMMARY_TEMPLATE_LANGUAGE_CODE',
        previousSummaryTemplateLanguage,
      );
    if (previousPhoneNumberId === undefined) vi.stubEnv('WHATSAPP_PHONE_NUMBER_ID', '');
    else vi.stubEnv('WHATSAPP_PHONE_NUMBER_ID', previousPhoneNumberId);
    await db.$disconnect();
  });

  it('sends personal mock-provider messages without merging recipients', async () => {
    const protection = {
      protect: () => ({
        ciphertext: 'protected-recipient',
        lookupHash: 'b'.repeat(64),
        masked: '••••7890',
      }),
      reveal: () => '+6281234567890',
    } as unknown as WhatsAppRecipientProtectionService;
    const deliveries = new WhatsAppDeliveryPersistence(protection);
    const provider = {
      sendTemplate: vi.fn().mockImplementation(async () => ({
        providerMessageId: 'wamid.' + randomUUID(),
      })),
    };
    const worker = new WhatsAppDeliveryWorker(
      db,
      provider as unknown as WhatsAppCloudApiClient,
      deliveries,
      new OutboxService(),
      new PaymentAllocationService(),
      new ParticipantPiiEncryptionService(),
    );

    vi.stubEnv('WHATSAPP_BOOKING_CONFIRMATION_TEMPLATE_NAME', 'booking_confirmation');
    vi.stubEnv('WHATSAPP_BOOKING_CONFIRMATION_TEMPLATE_LANGUAGE_CODE', 'id');
    vi.stubEnv('WHATSAPP_BOOKING_SUMMARY_TEMPLATE_NAME', 'booking_summary');
    vi.stubEnv('WHATSAPP_BOOKING_SUMMARY_TEMPLATE_LANGUAGE_CODE', 'id');
    const gate = await db.$queryRawUnsafe<
      Array<{
        setting_value: unknown;
        setting_updated_at: Date;
        event_created_at: Date;
        enabled: boolean;
      }>
    >(
      'SELECT setting.setting_value, setting.updated_at AS setting_updated_at, message.created_at AS event_created_at, ' +
        "(setting.setting_value = 'true'::jsonb AND setting.updated_at <= message.created_at) AS enabled " +
        'FROM app_settings setting CROSS JOIN outbox_messages message WHERE setting.setting_key = $1 AND message.id = $2::uuid',
      settingKey,
      outboxId,
    );
    expect(gate[0]?.enabled).toBe(true);
    await worker.processBatch();

    const messages = await db.$queryRawUnsafe<
      Array<{ event_type: string; status: string; payload: unknown }>
    >(
      'SELECT event_type, status, payload FROM outbox_messages WHERE deduplication_key LIKE $1 ORDER BY aggregate_id',
      'whatsapp:booking-confirmed:' + outboxId + ':%',
    );
    const deliveriesRows = await db.$queryRawUnsafe<
      Array<{
        id: string;
        status: string;
        provider_reference: string | null;
        recipient: string | null;
        recipient_normalized: string | null;
        recipient_ciphertext: string | null;
      }>
    >(
      'SELECT delivery.id::text AS id, delivery.status, delivery.provider_reference, delivery.recipient, ' +
        'delivery.recipient_normalized, delivery.recipient_ciphertext ' +
        'FROM notification_deliveries delivery WHERE delivery.outbox_message_id IN ' +
        '(SELECT id FROM outbox_messages WHERE deduplication_key LIKE $1) ' +
        'ORDER BY delivery.created_at ASC, delivery.id ASC',
      'whatsapp:booking-confirmed:' + outboxId + ':%',
    );
    expect(provider.sendTemplate).toHaveBeenCalledTimes(6);
    const summaryMessages = await db.$queryRawUnsafe<
      Array<{ event_type: string; status: string; payload: unknown }>
    >(
      'SELECT event_type, status, payload FROM outbox_messages WHERE deduplication_key LIKE $1',
      'whatsapp:booking-summary:' + outboxId + ':%',
    );
    expect(summaryMessages).toHaveLength(1);
    expect(summaryMessages[0]).toMatchObject({
      event_type: 'WHATSAPP_BOOKING_SUMMARY_V1',
      status: 'PROCESSED',
    });
    const summaryDelivery = await db.$queryRawUnsafe<
      Array<{
        status: string;
        provider_reference: string | null;
        recipient: string | null;
        recipient_normalized: string | null;
        recipient_ciphertext: string | null;
      }>
    >(
      'SELECT status, provider_reference, recipient, recipient_normalized, recipient_ciphertext FROM notification_deliveries WHERE outbox_message_id IN (SELECT id FROM outbox_messages WHERE deduplication_key LIKE $1)',
      'whatsapp:booking-summary:' + outboxId + ':%',
    );
    expect(summaryDelivery).toHaveLength(1);
    expect(summaryDelivery[0]).toMatchObject({
      status: 'ACCEPTED',
      recipient: null,
      recipient_normalized: null,
    });
    expect(summaryDelivery[0]?.recipient_ciphertext).not.toBeNull();
    expect(
      provider.sendTemplate.mock.calls.some((call) => call[0].bodyParameters?.includes('P-WA-0')),
    ).toBe(true);
    const summaryCall = provider.sendTemplate.mock.calls.find(
      (call) => call[0].templateName === 'booking_summary',
    );
    expect(summaryCall?.[0].bodyParameters).toEqual([
      'BKG-WA-' + bookingId.slice(0, 8),
      'wa-confirm-' + bookingId,
      'WA-' + bookingId.slice(0, 8),
      '5',
      'Terkonfirmasi',
    ]);
    expect(
      summaryCall?.[0].bodyParameters?.some((parameter: string) => parameter.startsWith('P-WA-')),
    ).toBe(false);
    expect(provider.sendTemplate.mock.calls.map((call) => call[0].bodyParameters)).toEqual(
      expect.arrayContaining([
        [
          'Participant 0',
          'BKG-WA-' + bookingId.slice(0, 8),
          'wa-confirm-' + bookingId,
          'WA-' + bookingId.slice(0, 8),
          'P-WA-0',
        ],
        [
          'Participant 1',
          'BKG-WA-' + bookingId.slice(0, 8),
          'wa-confirm-' + bookingId,
          'WA-' + bookingId.slice(0, 8),
          'P-WA-1',
        ],
        [
          'Participant 2',
          'BKG-WA-' + bookingId.slice(0, 8),
          'wa-confirm-' + bookingId,
          'WA-' + bookingId.slice(0, 8),
          'P-WA-2',
        ],
        [
          'Participant 3',
          'BKG-WA-' + bookingId.slice(0, 8),
          'wa-confirm-' + bookingId,
          'WA-' + bookingId.slice(0, 8),
          'P-WA-3',
        ],
        [
          'Participant 4',
          'BKG-WA-' + bookingId.slice(0, 8),
          'wa-confirm-' + bookingId,
          'WA-' + bookingId.slice(0, 8),
          'P-WA-4',
        ],
      ]),
    );
    expect(messages).toHaveLength(5);
    expect(
      messages.every((message) => message.event_type === 'WHATSAPP_BOOKING_CONFIRMATION_V1'),
    ).toBe(true);
    expect(messages.every((message) => message.status === 'PROCESSED')).toBe(true);
    expect(
      messages.every((message) => !JSON.stringify(message.payload).includes('Participant ')),
    ).toBe(true);
    expect(deliveriesRows).toHaveLength(5);
    expect(deliveriesRows.every((delivery) => delivery.status === 'ACCEPTED')).toBe(true);
    expect(deliveriesRows.every((delivery) => delivery.recipient === null)).toBe(true);
    expect(deliveriesRows.every((delivery) => delivery.recipient_normalized === null)).toBe(true);
    expect(deliveriesRows.every((delivery) => delivery.recipient_ciphertext !== null)).toBe(true);
    expect(deliveriesRows.every((delivery) => delivery.provider_reference !== null)).toBe(true);
    expect(summaryDelivery[0]?.provider_reference).toBeTruthy();

    vi.stubEnv('WHATSAPP_PHONE_NUMBER_ID', '123456789012345');
    const webhook = new WhatsAppWebhookService(db);
    const statusResult = await webhook.applyDeliveryStatuses({
      entry: [
        {
          changes: [
            {
              value: {
                metadata: { phone_number_id: '123456789012345' },
                statuses: [
                  { id: deliveriesRows[0]!.provider_reference!, status: 'sent' },
                  { id: deliveriesRows[1]!.provider_reference!, status: 'delivered' },
                  { id: deliveriesRows[2]!.provider_reference!, status: 'read' },
                  { id: deliveriesRows[2]!.provider_reference!, status: 'delivered' },
                  {
                    id: deliveriesRows[1]!.provider_reference!,
                    status: 'failed',
                    errors: [{ code: 131026 }],
                  },
                ],
              },
            },
          ],
        },
      ],
    });
    expect(statusResult).toEqual({ received: 5, updated: 4, ignored: 1 });

    const finalDeliveryStatuses = await db.$queryRawUnsafe<
      Array<{ id: string; status: string; delivered_at: Date | null }>
    >(
      'SELECT id::text AS id, status, delivered_at FROM notification_deliveries ' +
        'WHERE id = ANY($1::uuid[])',
      deliveriesRows.map((delivery) => delivery.id),
    );
    const finalStatusById = new Map(
      finalDeliveryStatuses.map((delivery) => [delivery.id, delivery]),
    );
    expect(finalStatusById.get(deliveriesRows[0]!.id)?.status).toBe('SENT');
    expect(finalStatusById.get(deliveriesRows[1]!.id)?.status).toBe('DELIVERED');
    expect(finalStatusById.get(deliveriesRows[1]!.id)?.delivered_at).not.toBeNull();
    expect(finalStatusById.get(deliveriesRows[2]!.id)?.status).toBe('READ');
    expect(finalStatusById.get(deliveriesRows[2]!.id)?.delivered_at).not.toBeNull();
    expect(finalStatusById.get(deliveriesRows[3]!.id)?.status).toBe('ACCEPTED');
    expect(finalStatusById.get(deliveriesRows[4]!.id)?.status).toBe('ACCEPTED');
  });

  it('dead-letters an expired provider outcome and fences the stale lease owner', async () => {
    const expiredOutboxId = randomUUID();
    const expiredDeliveryId = randomUUID();
    const expiredKey = 'whatsapp-recovery-test:' + expiredOutboxId;
    await db.$transaction(async (tx) => {
      await tx.$executeRawUnsafe(
        'INSERT INTO outbox_messages ' +
          '(id, deduplication_key, event_type, event_version, aggregate_type, aggregate_id, payload, status, attempt_count, lease_owner, lease_until) ' +
          "VALUES ($1::uuid, $2, 'WHATSAPP_MANUAL_TEMPLATE_V1', 1, 'TEST', $3::uuid, '{}'::jsonb, 'PROCESSING', 2, 'whatsapp:expired-test', NOW() - INTERVAL '1 minute')",
        expiredOutboxId,
        expiredKey,
        randomUUID(),
      );
      await tx.$executeRawUnsafe(
        'INSERT INTO notification_deliveries ' +
          '(id, outbox_message_id, recipient, recipient_normalized, recipient_ciphertext, recipient_lookup_hash, recipient_masked, channel, status) ' +
          "VALUES ($1::uuid, $2::uuid, NULL, NULL, 'test-ciphertext', repeat('a', 64), '••••7890', 'WHATSAPP', 'PROCESSING')",
        expiredDeliveryId,
        expiredOutboxId,
      );
    });

    try {
      const provider = { sendTemplate: vi.fn() };
      const worker = new WhatsAppDeliveryWorker(
        db,
        provider as unknown as WhatsAppCloudApiClient,
        {} as WhatsAppDeliveryPersistence,
        {} as OutboxService,
        new PaymentAllocationService(),
        new ParticipantPiiEncryptionService(),
      );
      await worker.processBatch();

      const outboxRows = await db.$queryRawUnsafe<
        Array<{ status: string; lease_owner: string | null; dead_lettered_at: Date | null }>
      >(
        'SELECT status, lease_owner, dead_lettered_at FROM outbox_messages WHERE id = $1::uuid',
        expiredOutboxId,
      );
      const deliveryRows = await db.$queryRawUnsafe<Array<{ status: string }>>(
        'SELECT status FROM notification_deliveries WHERE id = $1::uuid',
        expiredDeliveryId,
      );
      const attemptRows = await db.$queryRawUnsafe<
        Array<{ error_code: string; attempt_number: number }>
      >(
        'SELECT error_code, attempt_number FROM notification_delivery_attempts WHERE notification_delivery_id = $1::uuid',
        expiredDeliveryId,
      );
      const staleCompletion = await db.$executeRawUnsafe(
        "UPDATE outbox_messages SET status = 'PROCESSED', processed_at = NOW(), lease_owner = NULL, lease_until = NULL " +
          "WHERE id = $1::uuid AND status = 'PROCESSING' AND lease_owner = 'whatsapp:expired-test' AND lease_until > NOW()",
        expiredOutboxId,
      );

      expect(outboxRows[0]).toMatchObject({ status: 'DEAD_LETTER', lease_owner: null });
      expect(outboxRows[0]?.dead_lettered_at).toBeInstanceOf(Date);
      expect(deliveryRows[0]?.status).toBe('FAILED');
      expect(attemptRows).toEqual([
        { error_code: 'WHATSAPP_DELIVERY_OUTCOME_UNKNOWN', attempt_number: 2 },
      ]);
      expect(staleCompletion).toBe(0);
      expect(provider.sendTemplate).not.toHaveBeenCalled();
    } finally {
      await db.$transaction(async (tx) => {
        await tx.$executeRawUnsafe("SET LOCAL session_replication_role = 'replica'");
        await tx.$executeRawUnsafe(
          'DELETE FROM notification_delivery_attempts WHERE notification_delivery_id = $1::uuid',
          expiredDeliveryId,
        );
        await tx.$executeRawUnsafe(
          'DELETE FROM notification_deliveries WHERE id = $1::uuid',
          expiredDeliveryId,
        );
        await tx.$executeRawUnsafe(
          'DELETE FROM outbox_messages WHERE id = $1::uuid',
          expiredOutboxId,
        );
      });
    }
  });
});
