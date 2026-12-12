import { createDecipheriv, randomUUID } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { PrismaService } from '@zirocraft/database';
import { AuditService } from '../audit/audit.service.js';
import { IdentityLifecycleService } from './identity-lifecycle.service.js';
import { PasswordHasher } from '../security/password-hasher.js';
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
    const deliveries = await firstDb.$queryRaw<Array<{ payload: IdentityDeliveryEnvelope }>>`
      SELECT payload FROM outbox_messages
      WHERE aggregate_id = ${userId}::uuid AND event_type = 'IDENTITY_PASSWORD_RESET_EMAIL'
      ORDER BY created_at DESC LIMIT 1
    `;
    const delivery = decryptPayload(deliveries[0]!.payload);

    await expect(first.confirmPasswordReset(delivery.token, 'ResetPassword#2026!', context('not-an-ip'))).rejects.toThrow();
    const rolledBack = await firstDb.$queryRaw<Array<{ password_hash: string; consumed_at: Date | null; revoked_at: Date | null }>>`
      SELECT u.password_hash, t.consumed_at, s.revoked_at
      FROM users u
      INNER JOIN password_reset_tokens t ON t.user_id = u.id
      INNER JOIN sessions s ON s.user_id = u.id
      WHERE u.id = ${userId}::uuid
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
      WHERE u.id = ${userId}::uuid
    `;
    expect(finalState[0]?.password_hash).not.toBe('!');
    expect(finalState[0]?.consumed_at).not.toBeNull();
    expect(finalState[0]?.revoked_at).not.toBeNull();
  }, 30_000);
});
