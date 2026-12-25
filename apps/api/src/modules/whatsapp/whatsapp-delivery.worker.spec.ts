import { describe, expect, it, vi } from 'vitest';
import type { PrismaService } from '@zirocraft/database';
import { WhatsAppCloudApiClient } from './whatsapp-cloud-api.client.js';
import { WhatsAppDeliveryPersistence } from './whatsapp-delivery.persistence.js';
import { WhatsAppDeliveryWorker } from './whatsapp-delivery.worker.js';

const messageId = '11111111-1111-4111-8111-111111111111';
const deliveryId = '22222222-2222-4222-8222-222222222222';

function fixture(options: { eventType?: string; enabled?: boolean } = {}) {
  const eventType = options.eventType ?? 'WHATSAPP_MANUAL_TEMPLATE_V1';
  const txQuery = vi.fn(async (sql: string, ...args: unknown[]) => {
    if (sql.includes('UPDATE outbox_messages message SET status =')) {
      return options.enabled === false && args[0] === 'WHATSAPP_AUTOMATIC_TEMPLATE_V1' ? [{ id: messageId }] : [];
    }
    return [];
  });
  const txExecute = vi.fn(async () => 1);
  const tx = { $queryRawUnsafe: txQuery, $executeRawUnsafe: txExecute };
  const query = vi.fn(async (sql: string) => {
    if (sql.includes('WITH candidate AS')) {
      if (options.enabled === false && eventType === 'WHATSAPP_AUTOMATIC_TEMPLATE_V1') return [];
      return query.mock.calls.filter(call => call[0].includes('WITH candidate AS')).length === 1
        ? [{ id: messageId, attempt_count: 1 }]
        : [];
    }
    if (sql.includes('SELECT message.event_type, message.payload')) {
      return [{
        id: deliveryId, event_type: eventType,
        payload: { templateName: 'booking_confirmation', languageCode: 'id' },
      }];
    }
    if (sql.includes('SELECT COALESCE((SELECT setting_value')) return [{ enabled: options.enabled ?? true }];
    return [];
  });
  const execute = vi.fn(async () => 1);
  const prisma = {
    $queryRawUnsafe: query,
    $executeRawUnsafe: execute,
    $transaction: vi.fn(async (callback: (transaction: typeof tx) => Promise<unknown>) => callback(tx)),
  };
  const deliveries = {
    revealForActiveLease: vi.fn().mockResolvedValue('+6281234567890'),
  };
  const client = { sendTemplate: vi.fn().mockResolvedValue({ providerMessageId: 'wamid.test' }) };
  const worker = new WhatsAppDeliveryWorker(
    prisma as unknown as PrismaService,
    client as unknown as WhatsAppCloudApiClient,
    deliveries as unknown as WhatsAppDeliveryPersistence,
  );
  return { worker, prisma, query, execute, tx, txQuery, txExecute, deliveries, client };
}

describe('WhatsAppDeliveryWorker', () => {
  it('cancels queued automatic messages while automation is OFF before claiming work', async () => {
    const f = fixture({ eventType: 'WHATSAPP_AUTOMATIC_TEMPLATE_V1', enabled: false });
    await f.worker.processBatch();

    expect(f.txQuery).toHaveBeenCalledWith(
      expect.stringContaining("message.event_type = $1"),
      'WHATSAPP_AUTOMATIC_TEMPLATE_V1',
      'whatsapp.automation.enabled',
    );
    expect(f.txExecute).toHaveBeenCalledWith(
      expect.stringContaining("SET status = 'CANCELLED'"),
      [messageId],
    );
    expect(f.client.sendTemplate).not.toHaveBeenCalled();
  });

  it('sends manual templates independently of the automation toggle and omits absent body parameters', async () => {
    const f = fixture({ eventType: 'WHATSAPP_MANUAL_TEMPLATE_V1', enabled: false });
    await f.worker.processBatch();

    expect(f.deliveries.revealForActiveLease).toHaveBeenCalledWith(expect.anything(), deliveryId, expect.stringMatching(/^whatsapp:/));
    expect(f.client.sendTemplate).toHaveBeenCalledOnce();
    expect(f.client.sendTemplate).toHaveBeenCalledWith({
      recipient: '+6281234567890',
      templateName: 'booking_confirmation',
      languageCode: 'id',
    });
    expect(f.txExecute).toHaveBeenCalledWith(
      expect.stringContaining("SET status = 'DELIVERED'"),
      deliveryId,
      'wamid.test',
    );
  });
});
