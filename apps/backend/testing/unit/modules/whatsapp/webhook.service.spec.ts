import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { PrismaService } from '@zirocraft/database';
import { WhatsAppWebhookService } from '../../../../src/modules/whatsapp/webhook.service.js';

describe('WhatsAppWebhookService', () => {
  const previousPhoneNumberId = process.env.WHATSAPP_PHONE_NUMBER_ID;
  beforeEach(() => {
    process.env.WHATSAPP_PHONE_NUMBER_ID = '123456789012345';
  });
  afterEach(() => {
    if (previousPhoneNumberId === undefined) delete process.env.WHATSAPP_PHONE_NUMBER_ID;
    else process.env.WHATSAPP_PHONE_NUMBER_ID = previousPhoneNumberId;
  });

  it('applies provider status callbacks without regressing delivery state', async () => {
    const execute = vi
      .fn()
      .mockImplementation((_query: string, messageId: string, status: string) =>
        Promise.resolve(
          messageId === 'wamid.foreign-01' ||
            !['SENT', 'DELIVERED', 'READ'].includes(status)
            ? 0
            : 1,
        ),
      );
    const prisma = {
      $executeRawUnsafe: execute,
      $queryRawUnsafe: vi.fn().mockResolvedValue([]),
    };
    const service = new WhatsAppWebhookService(prisma as unknown as PrismaService);
    const result = await service.applyDeliveryStatuses({
      entry: [
        {
          changes: [
            {
              value: {
                metadata: { phone_number_id: '123456789012345' },
                statuses: [
                  { id: 'wamid.delivered-001', status: 'delivered' },
                  { id: 'wamid.read-0001', status: 'read' },
                  { id: 'wamid.sent-00001', status: 'sent' },
                ],
              },
            },
            {
              value: {
                metadata: { phone_number_id: '999999999999999' },
                statuses: [{ id: 'wamid.foreign-01', status: 'delivered' }],
              },
            },
          ],
        },
      ],
    });
    expect(result).toEqual({ received: 4, updated: 3, ignored: 1 });
    expect(execute).toHaveBeenCalledTimes(3);
    expect(execute.mock.calls[0]?.[1]).toBe('wamid.delivered-001');
    expect(execute.mock.calls[0]?.[2]).toBe('DELIVERED');
    expect(execute.mock.calls[1]?.[1]).toBe('wamid.read-0001');
    expect(execute.mock.calls[1]?.[2]).toBe('READ');
    expect(execute.mock.calls[2]?.[1]).toBe('wamid.sent-00001');
    expect(execute.mock.calls[2]?.[2]).toBe('SENT');
    expect(execute.mock.calls[0]?.[0]).toContain(
      "WHEN status = 'READ' OR $2 = 'READ' THEN 'READ'",
    );
    expect(execute.mock.calls[0]?.[0]).toContain(
      "WHEN status = 'DELIVERED' OR $2 = 'DELIVERED' THEN 'DELIVERED'",
    );
    expect(execute.mock.calls[0]?.[0]).toContain("'ACCEPTED', 'SENT', 'DELIVERED', 'READ'");
  });

  it('marks provider delivery failures without storing raw provider details', async () => {
    const query = vi
      .fn()
      .mockResolvedValue([{ outbox_message_id: '11111111-1111-4111-8111-111111111111' }]);
    const execute = vi.fn().mockResolvedValue(1);
    const prisma = { $queryRawUnsafe: query, $executeRawUnsafe: execute };
    const service = new WhatsAppWebhookService(prisma as unknown as PrismaService);
    const result = await service.applyDeliveryStatuses({
      entry: [
        {
          changes: [
            {
              value: {
                metadata: { phone_number_id: '123456789012345' },
                statuses: [
                  {
                    id: 'wamid.failed-0001',
                    status: 'failed',
                    errors: [{ code: 131026, title: 'Private provider detail' }],
                  },
                ],
              },
            },
          ],
        },
      ],
    });
    expect(result).toEqual({ received: 1, updated: 1, ignored: 0 });
    expect(query).toHaveBeenCalledWith(
      expect.stringContaining("SET status = 'FAILED'"),
      'wamid.failed-0001',
    );
    expect(query.mock.calls[0]?.[0]).toContain("status IN ('ACCEPTED', 'SENT')");
    expect(execute).toHaveBeenCalledWith(
      expect.stringContaining('UPDATE outbox_messages'),
      '11111111-1111-4111-8111-111111111111',
      'WHATSAPP_PROVIDER_DELIVERY_FAILED_131026',
    );
    expect(JSON.stringify(execute.mock.calls)).not.toContain('Private provider detail');
  });

  it('ignores a failed callback when no delivery row is returned', async () => {
    const query = vi.fn().mockResolvedValue([]);
    const execute = vi.fn();
    const prisma = { $queryRawUnsafe: query, $executeRawUnsafe: execute };
    const service = new WhatsAppWebhookService(prisma as unknown as PrismaService);
    const result = await service.applyDeliveryStatuses({
      entry: [
        {
          changes: [
            {
              value: {
                metadata: { phone_number_id: '123456789012345' },
                statuses: [{ id: 'wamid.missing-001', status: 'failed' }],
              },
            },
          ],
        },
      ],
    });
    expect(result).toEqual({ received: 1, updated: 0, ignored: 1 });
    expect(execute).not.toHaveBeenCalled();
  });

  it('fails closed for malformed callbacks or a missing sender configuration', async () => {
    const execute = vi.fn();
    const prisma = { $executeRawUnsafe: execute, $queryRawUnsafe: vi.fn() };
    const service = new WhatsAppWebhookService(prisma as unknown as PrismaService);
    expect(await service.applyDeliveryStatuses({ entry: 'invalid' })).toEqual({
      received: 0,
      updated: 0,
      ignored: 0,
    });
    delete process.env.WHATSAPP_PHONE_NUMBER_ID;
    expect(
      await service.applyDeliveryStatuses({
        entry: [
          {
            changes: [
              {
                value: {
                  metadata: { phone_number_id: '123456789012345' },
                  statuses: [{ id: 'wamid.unknown-1', status: 'delivered' }],
                },
              },
            ],
          },
        ],
      }),
    ).toEqual({ received: 1, updated: 0, ignored: 1 });
    expect(execute).not.toHaveBeenCalled();
  });
});
