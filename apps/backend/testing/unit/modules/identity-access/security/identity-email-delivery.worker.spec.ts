import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { PrismaService } from '@zirocraft/database';
import { sealIdentityDeliveryPayload } from '../../../../../src/modules/identity-access/security/identity-delivery-envelope.js';
import { IdentityEmailDeliveryWorker } from '../../../../../src/modules/identity-access/security/identity-email-delivery.worker.js';

const originalEnvironment = {
  deliveryUrl: process.env.IDENTITY_EMAIL_DELIVERY_URL,
  deliveryApiKey: process.env.IDENTITY_EMAIL_DELIVERY_API_KEY,
  encryptionKey: process.env.IDENTITY_DELIVERY_ENCRYPTION_KEY_V1,
  activeKeyVersion: process.env.IDENTITY_DELIVERY_ACTIVE_KEY_VERSION,
};

afterEach(() => {
  if (originalEnvironment.deliveryUrl === undefined) delete process.env.IDENTITY_EMAIL_DELIVERY_URL;
  else process.env.IDENTITY_EMAIL_DELIVERY_URL = originalEnvironment.deliveryUrl;
  if (originalEnvironment.deliveryApiKey === undefined)
    delete process.env.IDENTITY_EMAIL_DELIVERY_API_KEY;
  else process.env.IDENTITY_EMAIL_DELIVERY_API_KEY = originalEnvironment.deliveryApiKey;
  if (originalEnvironment.encryptionKey === undefined)
    delete process.env.IDENTITY_DELIVERY_ENCRYPTION_KEY_V1;
  else process.env.IDENTITY_DELIVERY_ENCRYPTION_KEY_V1 = originalEnvironment.encryptionKey;
  if (originalEnvironment.activeKeyVersion === undefined)
    delete process.env.IDENTITY_DELIVERY_ACTIVE_KEY_VERSION;
  else process.env.IDENTITY_DELIVERY_ACTIVE_KEY_VERSION = originalEnvironment.activeKeyVersion;
  vi.unstubAllGlobals();
});

function createWorker(prisma: {
  $queryRaw: ReturnType<typeof vi.fn>;
  $executeRaw: ReturnType<typeof vi.fn>;
  $transaction: ReturnType<typeof vi.fn>;
}) {
  return new IdentityEmailDeliveryWorker(prisma as unknown as PrismaService);
}

function configureDelivery() {
  process.env.IDENTITY_EMAIL_DELIVERY_URL = 'https://mail.example.test/send';
  process.env.IDENTITY_EMAIL_DELIVERY_API_KEY = 'test-provider-key';
  process.env.IDENTITY_DELIVERY_ENCRYPTION_KEY_V1 = Buffer.alloc(32, 7).toString('base64');
  process.env.IDENTITY_DELIVERY_ACTIVE_KEY_VERSION = 'v1';
}

function claimedMessage() {
  return {
    id: '00000000-0000-4000-8000-000000000001',
    aggregate_id: '00000000-0000-4000-8000-000000000002',
    event_type: 'IDENTITY_INVITATION_EMAIL',
    payload: sealIdentityDeliveryPayload({
      recipient: 'staff@example.test',
      template: 'IDENTITY_INVITATION',
      token: 'one-time-invitation-token',
      expiresAt: new Date(Date.now() + 60_000).toISOString(),
    }),
    attempt_count: 1,
  };
}

describe('IdentityEmailDeliveryWorker lease fencing', () => {
  beforeEach(() => configureDelivery());

  it('claims one message at a time and does not send when the delivery row cannot be claimed', async () => {
    const prisma = {
      $queryRaw: vi.fn().mockResolvedValueOnce([claimedMessage()]).mockResolvedValueOnce([]),
      $executeRaw: vi.fn().mockResolvedValue(0),
      $transaction: vi.fn(),
    };
    const worker = createWorker(prisma);

    await worker['processBatch']();

    expect(prisma.$queryRaw).toHaveBeenCalledTimes(2);
    expect(prisma.$queryRaw.mock.calls[0]?.[0].join(' ')).toContain('LIMIT 1');
    expect(prisma.$executeRaw).toHaveBeenCalledTimes(2);
    expect(prisma.$executeRaw.mock.calls[0]?.[0].join(' ')).toContain('lease_until > NOW()');
    expect(prisma.$executeRaw.mock.calls[1]?.[0].join(' ')).toContain("SET status = 'CANCELLED'");
  });

  it('does not update delivery status or record success after the outbox lease has been lost', async () => {
    const transactionExecute = vi.fn().mockResolvedValue(0);
    const prisma = {
      $queryRaw: vi
        .fn()
        .mockResolvedValueOnce([claimedMessage()])
        .mockResolvedValueOnce([{ id: '00000000-0000-4000-8000-000000000003' }])
        .mockResolvedValueOnce([{ id: 'active-token' }])
        .mockResolvedValueOnce([]),
      $executeRaw: vi.fn().mockResolvedValue(1),
      $transaction: vi.fn(
        async (callback: (tx: { $executeRaw: typeof transactionExecute }) => Promise<unknown>) =>
          callback({ $executeRaw: transactionExecute }),
      ),
    };
    vi.stubGlobal(
      'fetch',
      vi
        .fn()
        .mockResolvedValue(
          new Response(JSON.stringify({ id: 'provider-reference' }), { status: 200 }),
        ),
    );
    const worker = createWorker(prisma);

    await worker['processBatch']();

    expect(prisma.$queryRaw).toHaveBeenCalledTimes(4);
    expect(prisma.$transaction).toHaveBeenCalledTimes(1);
    expect(transactionExecute).toHaveBeenCalledTimes(1);
    expect(transactionExecute.mock.calls[0]?.[0].join(' ')).toContain('lease_until > NOW()');
  });

  it('rolls back completion when the notification delivery row is no longer PROCESSING', async () => {
    const transactionExecute = vi
      .fn()
      .mockResolvedValueOnce(1)
      .mockResolvedValueOnce(0)
      .mockResolvedValueOnce(0);
    const prisma = {
      $queryRaw: vi
        .fn()
        .mockResolvedValueOnce([claimedMessage()])
        .mockResolvedValueOnce([{ id: '00000000-0000-4000-8000-000000000003' }])
        .mockResolvedValueOnce([{ id: 'active-token' }])
        .mockResolvedValueOnce([]),
      $executeRaw: vi.fn().mockResolvedValue(1),
      $transaction: vi.fn(
        async (callback: (tx: { $executeRaw: typeof transactionExecute }) => Promise<unknown>) =>
          callback({ $executeRaw: transactionExecute }),
      ),
    };
    vi.stubGlobal(
      'fetch',
      vi
        .fn()
        .mockResolvedValue(
          new Response(JSON.stringify({ id: 'provider-reference' }), { status: 200 }),
        ),
    );
    const worker = createWorker(prisma);

    await worker['processBatch']();

    expect(prisma.$transaction).toHaveBeenCalledTimes(2);
    expect(transactionExecute).toHaveBeenCalledTimes(3);
    expect(transactionExecute.mock.calls[0]?.[0].join(' ')).toContain("SET status = 'PROCESSED'");
    expect(transactionExecute.mock.calls[1]?.[0].join(' ')).toContain("SET status = 'DELIVERED'");
    const retryOutboxQuery = transactionExecute.mock.calls[2];
    expect(retryOutboxQuery?.[0].join(' ')).toContain('UPDATE outbox_messages SET status = ');
    expect(retryOutboxQuery?.[1]).toBe('RETRY_WAIT');
  });
});
