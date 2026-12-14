import { createDecipheriv, createHash, randomUUID } from 'node:crypto';
import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { PrismaService } from '@zirocraft/database';
import { AuditService } from '../audit/audit.service.js';
import { IdentityLifecycleService } from './identity-lifecycle.service.js';
import { PasswordHasher } from '../security/password-hasher.js';
import { IdentityEmailDeliveryWorker } from '../security/identity-email-delivery.worker.js';
import type { IdentityDeliveryEnvelope } from '../security/identity-delivery-envelope.js';

interface DeliveryPayload {
  recipient: string;
  template: 'IDENTITY_INVITATION' | 'PASSWORD_RESET';
  token: string;
  expiresAt: string;
}

const integrationDescribe = process.env.DATABASE_URL ? describe : describe.skip;
const originalDeliveryKey = process.env.IDENTITY_DELIVERY_ENCRYPTION_KEY_V1;
const originalActiveKey = process.env.IDENTITY_DELIVERY_ACTIVE_KEY_VERSION;
const originalRateLimitKey = process.env.RATE_LIMIT_HMAC_KEY;

function context(sourceIp = '127.0.0.1') {
  return { requestId: randomUUID(), sourceIp, userAgent: 'm2b-lifecycle-integration-test' };
}

function decryptPayload(envelope: IdentityDeliveryEnvelope): DeliveryPayload {
  const key = Buffer.from(process.env.IDENTITY_DELIVERY_ENCRYPTION_KEY_V1 ?? '', 'base64');
  const decipher = createDecipheriv('aes-256-gcm', key, Buffer.from(envelope.nonce, 'base64url'));
  decipher.setAuthTag(Buffer.from(envelope.tag, 'base64url'));
  const plaintext = Buffer.concat([
    decipher.update(Buffer.from(envelope.ciphertext, 'base64url')),
    decipher.final(),
  ]).toString('utf8');
  return JSON.parse(plaintext) as DeliveryPayload;
}

integrationDescribe('M2B identity lifecycle PostgreSQL integration', () => {
  let firstDb!: PrismaService;
  let secondDb!: PrismaService;
  let first!: IdentityLifecycleService;
  let second!: IdentityLifecycleService;
  let actorId!: string;

  beforeAll(async () => {
    process.env.IDENTITY_DELIVERY_ENCRYPTION_KEY_V1 = Buffer.alloc(32, 23).toString('base64');
    process.env.IDENTITY_DELIVERY_ACTIVE_KEY_VERSION = 'v1';
    process.env.RATE_LIMIT_HMAC_KEY = Buffer.alloc(32, 31).toString('base64');
    firstDb = new PrismaService();
    secondDb = new PrismaService();
    await Promise.all([firstDb.$connect(), secondDb.$connect()]);
    const actorEmail = `m2b-actor-${randomUUID()}@example.invalid`;
    const users = await firstDb.$queryRaw<Array<{ id: string }>>`
      INSERT INTO users (email, normalized_email, display_name, password_hash, status, email_verified_at)
      VALUES (${actorEmail},
              ${`m2b-actor-${randomUUID()}@example.invalid`},
              'M2B Integration Actor', '!', 'ACTIVE', NOW())
      RETURNING id
    `;
    actorId = users[0]!.id;
    const audit = new AuditService();
    const hasher = new PasswordHasher();
    first = new IdentityLifecycleService(firstDb, audit, hasher);
    second = new IdentityLifecycleService(secondDb, audit, hasher);
  }, 30_000);

  afterAll(async () => {
    if (firstDb) await firstDb.$disconnect();
    if (secondDb) await secondDb.$disconnect();
    if (originalDeliveryKey === undefined) delete process.env.IDENTITY_DELIVERY_ENCRYPTION_KEY_V1;
    else process.env.IDENTITY_DELIVERY_ENCRYPTION_KEY_V1 = originalDeliveryKey;
    if (originalActiveKey === undefined) delete process.env.IDENTITY_DELIVERY_ACTIVE_KEY_VERSION;
    else process.env.IDENTITY_DELIVERY_ACTIVE_KEY_VERSION = originalActiveKey;
    if (originalRateLimitKey === undefined) delete process.env.RATE_LIMIT_HMAC_KEY;
    else process.env.RATE_LIMIT_HMAC_KEY = originalRateLimitKey;
  });

  it('accepts an invitation once, rolls back on audit failure, and keeps delivery token encrypted', async () => {
    const email = `m2b-invite-${randomUUID()}@example.invalid`;
    const key = `m2b-create-${randomUUID()}`;
    const created = await first.createInvitation(
      { email, displayName: 'M2B Invitee', reason: 'Initial staff onboarding' },
      key,
      actorId,
      context(),
    );
    const replay = await first.createInvitation(
      { email, displayName: 'M2B Invitee', reason: 'Initial staff onboarding' },
      key,
      actorId,
      context(),
    );
    expect(replay.id).toBe(created.id);

    const deliveries = await firstDb.$queryRaw<Array<{ payload: IdentityDeliveryEnvelope }>>`
      SELECT payload FROM outbox_messages
      WHERE aggregate_id = ${created.id}::uuid AND event_type = 'IDENTITY_INVITATION_EMAIL'
      ORDER BY created_at DESC LIMIT 1
    `;
    const envelope = deliveries[0]!.payload;
    const delivery = decryptPayload(envelope);
    expect(JSON.stringify(envelope)).not.toContain(delivery.token);

    await expect(first.acceptInvitation(delivery.token, 'InvitePassword#2026!', context('not-an-ip'))).rejects.toThrow();
    const beforeRetry = await firstDb.$queryRaw<Array<{ status: string; consumed_at: Date | null }>>`
      SELECT u.status, i.consumed_at FROM users u
      INNER JOIN user_invitations i ON i.user_id = u.id
      WHERE u.id = ${created.id}::uuid
    `;
    expect(beforeRetry[0]?.status).toBe('INVITED');
    expect(beforeRetry[0]?.consumed_at).toBeNull();

    const outcomes = await Promise.allSettled([
      first.acceptInvitation(delivery.token, 'InvitePassword#2026!', context()),
      second.acceptInvitation(delivery.token, 'InvitePassword#2026!', context()),
    ]);
    expect(outcomes.filter((result) => result.status === 'fulfilled')).toHaveLength(1);
    const afterAccept = await firstDb.$queryRaw<Array<{ status: string; consumed_at: Date | null; email_verified_at: Date | null }>>`
      SELECT u.status, i.consumed_at, u.email_verified_at FROM users u
      INNER JOIN user_invitations i ON i.user_id = u.id
      WHERE u.id = ${created.id}::uuid
    `;
    expect(afterAccept[0]?.status).toBe('ACTIVE');
    expect(afterAccept[0]?.consumed_at).not.toBeNull();
    expect(afterAccept[0]?.email_verified_at).not.toBeNull();
  }, 30_000);

  it('resend and revoke invalidate old invitations and cancel queued encrypted messages', async () => {
    const email = `m2b-resend-${randomUUID()}@example.invalid`;
    const created = await first.createInvitation(
      { email, displayName: 'M2B Resend User', reason: 'Initial staff invitation' },
      `m2b-create-${randomUUID()}`,
      actorId,
      context(),
    );
    const initial = await firstDb.$queryRaw<Array<{ id: string; payload: IdentityDeliveryEnvelope }>>`
      SELECT o.id, o.payload FROM outbox_messages o
      WHERE o.aggregate_id = ${created.id}::uuid AND o.event_type = 'IDENTITY_INVITATION_EMAIL'
      ORDER BY o.created_at DESC LIMIT 1
    `;
    const initialToken = decryptPayload(initial[0]!.payload).token;

    await first.resendInvitation(created.id, 'Replacement invitation requested', `m2b-resend-${randomUUID()}`, actorId, context());
    const replacement = await firstDb.$queryRaw<Array<{ id: string; payload: IdentityDeliveryEnvelope; status: string }>>`
      SELECT id, payload, status FROM outbox_messages
      WHERE aggregate_id = ${created.id}::uuid AND event_type = 'IDENTITY_INVITATION_EMAIL'
      ORDER BY created_at DESC LIMIT 1
    `;
    const superseded = await firstDb.$queryRaw<Array<{ status: string; payload: unknown }>>`
      SELECT status, payload FROM outbox_messages WHERE id = ${initial[0]!.id}::uuid
    `;
    expect(superseded[0]?.status).toBe('CANCELLED');
    expect(JSON.stringify(superseded[0]?.payload)).not.toContain(initialToken);
    await expect(first.acceptInvitation(initialToken, 'InvitePassword#2026!', context())).rejects.toThrow();

    const replacementToken = decryptPayload(replacement[0]!.payload).token;
    await first.revokeInvitation(created.id, 'Invitation withdrawn by administrator', `m2b-revoke-${randomUUID()}`, actorId, context());
    const replacementHash = createHash('sha256').update(replacementToken, 'utf8').digest('hex');
    const revoked = await firstDb.$queryRaw<Array<{ revoked_at: Date | null }>>`
      SELECT revoked_at FROM user_invitations
      WHERE user_id = ${created.id}::uuid AND token_hash = ${replacementHash}
    `;
    expect(revoked[0]?.revoked_at).not.toBeNull();
    await expect(first.acceptInvitation(replacementToken, 'InvitePassword#2026!', context())).rejects.toThrow();
    const replacementOutbox = await firstDb.$queryRaw<Array<{ status: string; payload: unknown }>>`
      SELECT status, payload FROM outbox_messages WHERE id = ${replacement[0]!.id}::uuid
    `;
    expect(replacementOutbox[0]?.status).toBe('CANCELLED');
    expect(JSON.stringify(replacementOutbox[0]?.payload)).not.toContain(replacementToken);
  }, 30_000);

  it('atomically resets password and revokes every session; concurrent replay has one winner', async () => {
    const email = `m2b-reset-${randomUUID()}@example.invalid`;
    const users = await firstDb.$queryRaw<Array<{ id: string }>>`
      INSERT INTO users (email, normalized_email, display_name, password_hash, status, email_verified_at)
      VALUES (${email}, ${email.toLowerCase()}, 'M2B Reset User', '!', 'ACTIVE', NOW())
      RETURNING id
    `;
    const userId = users[0]!.id;
    const sessionHash = randomUUID().replaceAll('-', '').padEnd(64, 'a');
    await firstDb.$executeRaw`
      INSERT INTO sessions (user_id, token_hash, expires_at, device_metadata, created_at)
      VALUES (${userId}::uuid, ${sessionHash}, NOW() + INTERVAL '1 day',
        '{"auth_level":"MFA_PENDING"}'::jsonb, NOW())
    `;

    await first.requestPasswordReset(email, context());
    const firstDelivery = await firstDb.$queryRaw<Array<{ id: string; payload: IdentityDeliveryEnvelope }>>`
      SELECT id, payload FROM outbox_messages
      WHERE aggregate_id = ${userId}::uuid AND event_type = 'IDENTITY_PASSWORD_RESET_EMAIL'
      ORDER BY created_at DESC LIMIT 1
    `;
    const firstToken = decryptPayload(firstDelivery[0]!.payload).token;
    await first.requestPasswordReset(email, context());
    const deliveries = await firstDb.$queryRaw<Array<{ id: string; payload: IdentityDeliveryEnvelope }>>`
      SELECT id, payload FROM outbox_messages
      WHERE aggregate_id = ${userId}::uuid AND event_type = 'IDENTITY_PASSWORD_RESET_EMAIL'
      ORDER BY created_at DESC LIMIT 1
    `;
    const supersededReset = await firstDb.$queryRaw<Array<{ status: string; payload: unknown }>>`
      SELECT status, payload FROM outbox_messages WHERE id = ${firstDelivery[0]!.id}::uuid
    `;
    expect(supersededReset[0]?.status).toBe('CANCELLED');
    expect(JSON.stringify(supersededReset[0]?.payload)).not.toContain(firstToken);
    await expect(first.confirmPasswordReset(firstToken, 'ResetPassword#2026!', context())).rejects.toThrow();
    const delivery = decryptPayload(deliveries[0]!.payload);
    const activeResetHash = createHash('sha256').update(delivery.token, 'utf8').digest('hex');

    await expect(first.confirmPasswordReset(delivery.token, 'ResetPassword#2026!', context('not-an-ip'))).rejects.toThrow();
    const rolledBack = await firstDb.$queryRaw<Array<{ password_hash: string; consumed_at: Date | null; revoked_at: Date | null }>>`
      SELECT u.password_hash, t.consumed_at, s.revoked_at
      FROM users u
      INNER JOIN password_reset_tokens t ON t.user_id = u.id
      INNER JOIN sessions s ON s.user_id = u.id
      WHERE u.id = ${userId}::uuid AND t.token_hash = ${activeResetHash}
    `;
    expect(rolledBack[0]?.password_hash).toBe('!');
    expect(rolledBack[0]?.consumed_at).toBeNull();
    expect(rolledBack[0]?.revoked_at).toBeNull();

    const outcomes = await Promise.allSettled([
      first.confirmPasswordReset(delivery.token, 'ResetPassword#2026!', context()),
      second.confirmPasswordReset(delivery.token, 'ResetPassword#2026!', context()),
    ]);
    expect(outcomes.filter((result) => result.status === 'fulfilled')).toHaveLength(1);
    const finalState = await firstDb.$queryRaw<Array<{ password_hash: string; consumed_at: Date | null; revoked_at: Date | null }>>`
      SELECT u.password_hash, t.consumed_at, s.revoked_at
      FROM users u
      INNER JOIN password_reset_tokens t ON t.user_id = u.id
      INNER JOIN sessions s ON s.user_id = u.id
      WHERE u.id = ${userId}::uuid AND t.token_hash = ${activeResetHash}
    `;
    expect(finalState[0]?.password_hash).not.toBe('!');
    expect(finalState[0]?.consumed_at).not.toBeNull();
    expect(finalState[0]?.revoked_at).not.toBeNull();
  }, 30_000);

  it('delivers the encrypted outbox token through the configured HTTPS adapter contract', async () => {
    const originalNodeEnv = process.env.NODE_ENV;
    const originalDeliveryUrl = process.env.IDENTITY_EMAIL_DELIVERY_URL;
    const originalDeliveryApiKey = process.env.IDENTITY_EMAIL_DELIVERY_API_KEY;
    const received: Array<{ authorization: string | undefined; idempotencyKey: string | undefined; body: { to: string; template: DeliveryPayload['template']; token: string; expiresAt: string } }> = [];
    const server = createServer((request, response) => {
      let body = '';
      request.on('data', (chunk: Buffer) => { body += chunk.toString('utf8'); });
      request.on('end', () => {
        received.push({
          authorization: typeof request.headers.authorization === 'string' ? request.headers.authorization : undefined,
          idempotencyKey: typeof request.headers['x-idempotency-key'] === 'string' ? request.headers['x-idempotency-key'] : undefined,
          body: JSON.parse(body) as { to: string; template: DeliveryPayload['template']; token: string; expiresAt: string },
        });
        response.writeHead(200, { 'content-type': 'application/json' });
        response.end(JSON.stringify({ id: 'm2b-test-provider-reference' }));
      });
    });
    let worker: IdentityEmailDeliveryWorker | undefined;
    try {
      await new Promise<void>((resolve, reject) => {
        server.once('error', reject);
        server.listen(0, '127.0.0.1', resolve);
      });
      const address = server.address() as AddressInfo;
      process.env.NODE_ENV = 'test';
      process.env.IDENTITY_EMAIL_DELIVERY_URL = `http://127.0.0.1:${address.port}/send`;
      process.env.IDENTITY_EMAIL_DELIVERY_API_KEY = 'm2b-test-provider-key';

      const email = `m2b-delivery-${randomUUID()}@example.invalid`;
      const created = await first.createInvitation(
        { email, displayName: 'M2B Delivery User', reason: 'Delivery adapter integration' },
        `m2b-delivery-${randomUUID()}`,
        actorId,
        context(),
      );
      const outboxRows = await firstDb.$queryRaw<Array<{ id: string; payload: IdentityDeliveryEnvelope }>>`
        SELECT id, payload FROM outbox_messages
        WHERE aggregate_id = ${created.id}::uuid AND event_type = 'IDENTITY_INVITATION_EMAIL'
        ORDER BY created_at DESC LIMIT 1
      `;
      const outbox = outboxRows[0]!;
      const expectedPayload = decryptPayload(outbox.payload);
      await firstDb.$executeRaw`
        UPDATE outbox_messages SET status = 'PROCESSED', processed_at = NOW()
        WHERE event_type IN ('IDENTITY_INVITATION_EMAIL', 'IDENTITY_PASSWORD_RESET_EMAIL')
          AND id <> ${outbox.id}::uuid AND status IN ('PENDING', 'RETRY')
      `;

      worker = new IdentityEmailDeliveryWorker(firstDb);
      worker.onModuleInit();
      const startedAt = Date.now();
      let status = 'PENDING';
      while (Date.now() - startedAt < 8_000) {
        const rows = await firstDb.$queryRaw<Array<{ status: string }>>`
          SELECT status FROM outbox_messages WHERE id = ${outbox.id}::uuid
        `;
        status = rows[0]?.status ?? 'MISSING';
        if (status === 'PROCESSED' || status === 'DEAD_LETTER') break;
        await new Promise((resolve) => setTimeout(resolve, 25));
      }

      expect(status).toBe('PROCESSED');
      expect(received).toHaveLength(1);
      expect(received[0]?.authorization).toBe('Bearer m2b-test-provider-key');
      expect(received[0]?.idempotencyKey).toBe(outbox.id);
      expect(received[0]?.body).toEqual({
        to: expectedPayload.recipient,
        template: expectedPayload.template,
        token: expectedPayload.token,
        expiresAt: expectedPayload.expiresAt,
      });
      const deliveryRows = await firstDb.$queryRaw<Array<{ status: string; provider_reference: string; attempt_status: string }>>`
        SELECT d.status, d.provider_reference, a.status AS attempt_status
        FROM notification_deliveries d
        INNER JOIN notification_delivery_attempts a ON a.notification_delivery_id = d.id
        WHERE d.outbox_message_id = ${outbox.id}::uuid
      `;
      expect(deliveryRows[0]?.status).toBe('DELIVERED');
      expect(deliveryRows[0]?.provider_reference).toBe('m2b-test-provider-reference');
      expect(deliveryRows[0]?.attempt_status).toBe('SUCCEEDED');
      const redacted = await firstDb.$queryRaw<Array<{ payload: unknown }>>`
        SELECT payload FROM outbox_messages WHERE id = ${outbox.id}::uuid
      `;
      expect(redacted[0]?.payload).toEqual(outbox.payload);
      expect(JSON.stringify(redacted[0]?.payload)).not.toContain(expectedPayload.token);
    } finally {
      worker?.onModuleDestroy();
      await new Promise<void>((resolve) => server.close(() => resolve()));
      if (originalNodeEnv === undefined) delete process.env.NODE_ENV;
      else process.env.NODE_ENV = originalNodeEnv;
      if (originalDeliveryUrl === undefined) delete process.env.IDENTITY_EMAIL_DELIVERY_URL;
      else process.env.IDENTITY_EMAIL_DELIVERY_URL = originalDeliveryUrl;
      if (originalDeliveryApiKey === undefined) delete process.env.IDENTITY_EMAIL_DELIVERY_API_KEY;
      else process.env.IDENTITY_EMAIL_DELIVERY_API_KEY = originalDeliveryApiKey;
    }
  }, 30_000);

});
