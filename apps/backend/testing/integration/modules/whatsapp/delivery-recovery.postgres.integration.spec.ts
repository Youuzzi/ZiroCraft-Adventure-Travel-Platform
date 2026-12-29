import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { PrismaService } from '@zirocraft/database';
import type { WhatsAppCloudApiClient } from '../../../../src/modules/whatsapp/cloud-api.client.js';
import type { WhatsAppDeliveryPersistence } from '../../../../src/modules/whatsapp/delivery.persistence.js';
import { WhatsAppDeliveryWorker } from '../../../../src/modules/whatsapp/delivery.worker.js';
import type { OutboxService } from '../../../../src/modules/outbox/outbox.service.js';

const enabled = Boolean(process.env.DATABASE_URL);
const outboxId = randomUUID();
const deliveryId = randomUUID();

describe.skipIf(!enabled)('WhatsApp expired delivery recovery PostgreSQL integration', () => {
  const db = enabled ? new PrismaService() : (undefined as unknown as PrismaService);

  beforeAll(async () => {
    await db.$connect();
    await db.$transaction(async (tx) => {
      await tx.$executeRawUnsafe("SET LOCAL session_replication_role = 'replica'");
      await tx.$executeRawUnsafe(
        'DELETE FROM outbox_messages WHERE deduplication_key LIKE $1',
        'whatsapp-recovery-test:%',
      );
      await tx.$executeRawUnsafe("SET LOCAL session_replication_role = 'origin'");
      await tx.$executeRawUnsafe(
        'INSERT INTO outbox_messages ' +
          '(id, deduplication_key, event_type, event_version, aggregate_type, aggregate_id, payload, status, attempt_count, lease_owner, lease_until) ' +
          "VALUES ($1::uuid, $2, 'WHATSAPP_MANUAL_TEMPLATE_V1', 1, 'TEST', $3::uuid, '{}'::jsonb, 'PROCESSING', 2, 'whatsapp:expired-test', NOW() - INTERVAL '1 minute')",
        outboxId,
        'whatsapp-recovery-test:' + outboxId,
        randomUUID(),
      );
      await tx.$executeRawUnsafe(
        'INSERT INTO notification_deliveries ' +
          '(id, outbox_message_id, recipient, recipient_normalized, recipient_ciphertext, recipient_lookup_hash, recipient_masked, channel, status) ' +
          "VALUES ($1::uuid, $2::uuid, NULL, NULL, 'test-ciphertext', repeat('a', 64), '••••7890', 'WHATSAPP', 'PROCESSING')",
        deliveryId,
        outboxId,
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
        'whatsapp-recovery-test:%',
      );
      await tx.$executeRawUnsafe(
        'DELETE FROM notification_deliveries WHERE outbox_message_id IN ' +
          '(SELECT id FROM outbox_messages WHERE deduplication_key LIKE $1)',
        'whatsapp-recovery-test:%',
      );
      await tx.$executeRawUnsafe(
        'DELETE FROM outbox_messages WHERE deduplication_key LIKE $1',
        'whatsapp-recovery-test:%',
      );
    });
    await db.$disconnect();
  });

  it('dead-letters an unknown provider outcome and fences the expired lease owner', async () => {
    const client = { sendTemplate: vi.fn() };
    const worker = new WhatsAppDeliveryWorker(
      db,
      client as unknown as WhatsAppCloudApiClient,
      {} as WhatsAppDeliveryPersistence,
      {} as OutboxService,
    );

    await worker.processBatch();

    const messages = await db.$queryRawUnsafe<
      Array<{ status: string; lease_owner: string | null; dead_lettered_at: Date | null }>
    >(
      'SELECT status, lease_owner, dead_lettered_at FROM outbox_messages WHERE id = $1::uuid',
      outboxId,
    );
    const deliveries = await db.$queryRawUnsafe<Array<{ status: string }>>(
      'SELECT status FROM notification_deliveries WHERE id = $1::uuid',
      deliveryId,
    );
    const attempts = await db.$queryRawUnsafe<
      Array<{ error_code: string; attempt_number: number }>
    >(
      'SELECT error_code, attempt_number FROM notification_delivery_attempts WHERE notification_delivery_id = $1::uuid',
      deliveryId,
    );
    const staleCompletion = await db.$executeRawUnsafe(
      "UPDATE outbox_messages SET status = 'PROCESSED', processed_at = NOW(), lease_owner = NULL, lease_until = NULL " +
        "WHERE id = $1::uuid AND status = 'PROCESSING' AND lease_owner = 'whatsapp:expired-test' AND lease_until > NOW()",
      outboxId,
    );

    expect(messages[0]).toMatchObject({ status: 'DEAD_LETTER', lease_owner: null });
    expect(messages[0]?.dead_lettered_at).toBeInstanceOf(Date);
    expect(deliveries[0]?.status).toBe('FAILED');
    expect(attempts).toEqual([
      { error_code: 'WHATSAPP_DELIVERY_OUTCOME_UNKNOWN', attempt_number: 2 },
    ]);
    expect(staleCompletion).toBe(0);
    expect(client.sendTemplate).not.toHaveBeenCalled();
  });
});
