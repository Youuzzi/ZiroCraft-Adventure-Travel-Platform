import { createHash, createHmac, randomBytes, randomUUID } from 'node:crypto';
import { HttpException } from '@nestjs/common';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { PrismaService } from '@zirocraft/database';
import { AuditService } from '../../../../../src/modules/identity-access/audit/audit.service.js';
import { MfaService } from '../../../../../src/modules/identity-access/auth/mfa.service.js';
import { AuthService } from '../../../../../src/modules/identity-access/auth/auth.service.js';
import { PasswordHasher } from '../../../../../src/modules/identity-access/security/password-hasher.js';
import { hashSessionToken } from '../../../../../src/modules/identity-access/auth/session-token.js';
import { MfaEncryptionService } from '../../../../../src/modules/identity-access/security/mfa-encryption.service.js';
import { RateLimitService } from '../../../../../src/modules/identity-access/security/rate-limit.service.js';
import { TotpService } from '../../../../../src/modules/identity-access/security/totp.service.js';

const enabled = Boolean(process.env.DATABASE_URL);
const previousMfaKey = process.env.MFA_ENCRYPTION_KEY_V1;
const previousRateKey = process.env.RATE_LIMIT_HMAC_KEY;

function totpCode(secret: string, counter: number): string {
  const alphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
  let bits = 0;
  let value = 0;
  const decoded: number[] = [];
  for (const char of secret) {
    value = (value << 5) | alphabet.indexOf(char);
    bits += 5;
    if (bits >= 8) {
      bits -= 8;
      decoded.push((value >>> bits) & 0xff);
      value &= (1 << bits) - 1;
    }
  }
  const counterBuffer = Buffer.alloc(8);
  counterBuffer.writeBigUInt64BE(BigInt(counter));
  const digest = createHmac('sha1', Buffer.from(decoded)).update(counterBuffer).digest();
  const offset = digest[digest.length - 1]! & 0x0f;
  const binary = digest.readUInt32BE(offset) & 0x7fffffff;
  return String(binary % 1_000_000).padStart(6, '0');
}

describe.skipIf(!enabled)('Identity security PostgreSQL integration', () => {
  const dbA = enabled ? new PrismaService() : (undefined as unknown as PrismaService);
  const dbB = enabled ? new PrismaService() : (undefined as unknown as PrismaService);
  const audit = new AuditService();
  const totp = new TotpService();
  const encryption = new MfaEncryptionService();
  const userId = randomUUID();
  const email = `mfa-integration-${userId}@example.test`;
  const secret = totp.generateSecret();
  const tokens = [randomBytes(32).toString('base64url'), randomBytes(32).toString('base64url')];
  const sessionIds = [randomUUID(), randomUUID()];
  const rateAction = `IT_${userId.slice(0, 8)}`;
  let verifiedSessionId: string | undefined;
  let verifiedToken: string | undefined;
  let pendingToken: string | undefined;

  beforeAll(async () => {
    process.env.MFA_ENCRYPTION_KEY_V1 = randomBytes(32).toString('base64');
    process.env.RATE_LIMIT_HMAC_KEY = randomBytes(32).toString('base64');
    await Promise.all([dbA.$connect(), dbB.$connect()]);
    await dbA.$executeRaw`
      INSERT INTO users (id, email, normalized_email, display_name, password_hash, status, created_at, updated_at)
      VALUES (${userId}::uuid, ${email}, ${email}, 'MFA Integration', 'not-a-login-hash', 'ACTIVE', NOW(), NOW())
    `;
    await dbA.$executeRaw`
      INSERT INTO mfa_credentials (user_id, type, secret_ciphertext, verified_at, created_at)
      VALUES (${userId}::uuid, 'TOTP', ${encryption.encrypt(secret)}, NOW(), NOW())
    `;
    for (let i = 0; i < 2; i += 1) {
      await dbA.$executeRaw`
        INSERT INTO sessions (
          id, user_id, token_hash, expires_at, challenge_expires_at, device_metadata, created_at
        )
        VALUES (
          ${sessionIds[i]}::uuid, ${userId}::uuid, ${hashSessionToken(tokens[i]!)},
          NOW() + INTERVAL '1 hour', NOW() + INTERVAL '5 minutes',
          '{"auth_level":"MFA_PENDING"}'::jsonb, NOW()
        )
      `;
    }
  });

  afterAll(async () => {
    await dbA.$executeRaw`DELETE FROM sessions WHERE user_id = ${userId}::uuid`;
    await dbA.$executeRaw`DELETE FROM recovery_codes WHERE user_id = ${userId}::uuid`;
    await dbA.$executeRaw`DELETE FROM mfa_credentials WHERE user_id = ${userId}::uuid`;
    await dbA.$executeRaw`DELETE FROM rate_limit_buckets WHERE action LIKE ${rateAction + '%'}`;
    await Promise.all([dbA.$disconnect(), dbB.$disconnect()]);
    if (previousMfaKey === undefined) delete process.env.MFA_ENCRYPTION_KEY_V1;
    else process.env.MFA_ENCRYPTION_KEY_V1 = previousMfaKey;
    if (previousRateKey === undefined) delete process.env.RATE_LIMIT_HMAC_KEY;
    else process.env.RATE_LIMIT_HMAC_KEY = previousRateKey;
  });

  it('allows exactly one concurrent use of a TOTP counter across API instances', async () => {
    const counter = Math.floor(Date.now() / 30_000);
    const code = totpCode(secret, counter);
    const serviceA = new MfaService(dbA, audit, encryption, totp);
    const serviceB = new MfaService(dbB, audit, encryption, totp);
    const context = { requestId: randomUUID() };
    const results = await Promise.allSettled([
      serviceA.verifyLoginChallenge(tokens[0], code, context),
      serviceB.verifyLoginChallenge(tokens[1], code, { requestId: randomUUID() }),
    ]);

    expect(results.filter((result) => result.status === 'fulfilled')).toHaveLength(1);
    expect(results.filter((result) => result.status === 'rejected')).toHaveLength(1);
    const successfulVerification = results.find((result) => result.status === 'fulfilled');
    if (!successfulVerification || successfulVerification.status !== 'fulfilled') {
      throw new Error('Expected one successful MFA challenge');
    }
    const rows = await dbA.$queryRaw<
      Array<{ last_accepted_counter: bigint; verified_sessions: number }>
    >`
      SELECT mc.last_accepted_counter,
        (SELECT count(*)::int FROM sessions s
          WHERE s.user_id = mc.user_id AND s.device_metadata->>'auth_level' = 'MFA_VERIFIED') AS verified_sessions
      FROM mfa_credentials mc
      WHERE mc.user_id = ${userId}::uuid
    `;
    expect(rows[0]?.last_accepted_counter).toBe(BigInt(counter));
    expect(rows[0]?.verified_sessions).toBe(1);
    const verified = await dbA.$queryRaw<Array<{ id: string }>>`
      SELECT id FROM sessions WHERE user_id = ${userId}::uuid AND device_metadata->>'auth_level' = 'MFA_VERIFIED' LIMIT 1
    `;
    verifiedSessionId = verified[0]?.id;
    const verifiedIndex = sessionIds.findIndex((id) => id === verifiedSessionId);
    const previousVerifiedToken = verifiedIndex >= 0 ? tokens[verifiedIndex] : undefined;
    verifiedToken = successfulVerification.value.token;
    pendingToken = tokens.find((token) => token !== previousVerifiedToken);
    const auth = new AuthService(dbA, new PasswordHasher(), audit);
    const authenticated = await auth.authenticateSession(verifiedToken);
    expect(authenticated.sessionId).toBe(verifiedSessionId);
    await expect(auth.authenticateSession(previousVerifiedToken!)).rejects.toThrow(HttpException);
    const pendingError = await auth
      .authenticateSession(pendingToken!)
      .catch((error: unknown) => error);
    expect(pendingError).toBeInstanceOf(HttpException);
    expect((pendingError as HttpException).getStatus()).toBe(401);
  });

  it('rotates recovery codes once per fresh step-up and consumes a code only once', async () => {
    expect(verifiedSessionId).toBeTruthy();
    expect(verifiedToken).toBeTruthy();
    expect(pendingToken).toBeTruthy();

    const serviceA = new MfaService(dbA, audit, encryption, totp);
    const serviceB = new MfaService(dbB, audit, encryption, totp);
    const sessionRows = await dbA.$queryRaw<Array<{ mfa_verified_at: string }>>`
      SELECT device_metadata->>'mfa_verified_at' AS mfa_verified_at
      FROM sessions WHERE id = ${verifiedSessionId}::uuid
    `;
    const user = {
      sessionId: verifiedSessionId!,
      userId,
      email,
      displayName: 'MFA Integration',
      permissions: [],
      mfaEnabled: true,
      mfaVerifiedAt: sessionRows[0]?.mfa_verified_at,
      mfaMethod: 'TOTP',
    };
    const futureCounter = Math.floor(Date.now() / 30_000) + 1;
    await serviceA.verifyStepUp(user, totpCode(secret, futureCounter), { requestId: randomUUID() });

    const oldRecoveryHash = createHash('sha256')
      .update('existing-recovery-code-for-rollback')
      .digest('hex');
    await dbA.$executeRaw`
      INSERT INTO recovery_codes (user_id, code_hash, created_at)
      VALUES (${userId}::uuid, ${oldRecoveryHash}, NOW())
    `;
    const failingAudit = {
      record: async () => {
        throw new Error('injected audit failure');
      },
    };
    const failingService = new MfaService(dbA, failingAudit as never, encryption, totp);
    await expect(
      failingService.rotateRecoveryCodes(user, { requestId: randomUUID() }),
    ).rejects.toThrow('injected audit failure');
    const afterRollback = await dbA.$queryRaw<Array<{ count: number }>>`
      SELECT count(*)::int AS count FROM recovery_codes
      WHERE user_id = ${userId}::uuid AND used_at IS NULL AND revoked_at IS NULL
    `;
    expect(afterRollback[0]?.count).toBe(1);

    const rotations = await Promise.allSettled([
      serviceA.rotateRecoveryCodes(user, { requestId: randomUUID() }),
      serviceB.rotateRecoveryCodes(user, { requestId: randomUUID() }),
    ]);
    expect(rotations.filter((result) => result.status === 'fulfilled')).toHaveLength(1);
    expect(rotations.filter((result) => result.status === 'rejected')).toHaveLength(1);
    const successfulRotation = rotations.find((result) => result.status === 'fulfilled');
    if (!successfulRotation || successfulRotation.status !== 'fulfilled') {
      throw new Error('Expected one successful recovery-code rotation');
    }
    expect(successfulRotation.value.recoveryCodes).toHaveLength(10);

    const activeCodes = await dbA.$queryRaw<Array<{ count: number }>>`
      SELECT count(*)::int AS count FROM recovery_codes
      WHERE user_id = ${userId}::uuid AND used_at IS NULL AND revoked_at IS NULL
    `;
    expect(activeCodes[0]?.count).toBe(10);

    const recoveryAttempts = await Promise.allSettled([
      serviceA.verifyRecoveryCode(pendingToken, successfulRotation.value.recoveryCodes[0]!, {
        requestId: randomUUID(),
      }),
      serviceB.verifyRecoveryCode(pendingToken, successfulRotation.value.recoveryCodes[0]!, {
        requestId: randomUUID(),
      }),
    ]);
    expect(recoveryAttempts.filter((result) => result.status === 'fulfilled')).toHaveLength(1);
    expect(recoveryAttempts.filter((result) => result.status === 'rejected')).toHaveLength(1);
    const successfulRecovery = recoveryAttempts.find((result) => result.status === 'fulfilled');
    if (!successfulRecovery || successfulRecovery.status !== 'fulfilled') {
      throw new Error('Expected one successful recovery-code challenge');
    }
    const auth = new AuthService(dbA, new PasswordHasher(), audit);
    await expect(auth.authenticateSession(pendingToken!)).rejects.toThrow(HttpException);
    const recoveredSession = await auth.authenticateSession(successfulRecovery.value.token);
    expect(recoveredSession.userId).toBe(userId);

    const used = await dbA.$queryRaw<Array<{ used_at: Date | null }>>`
      SELECT used_at FROM recovery_codes
      WHERE user_id = ${userId}::uuid
        AND code_hash = ${createHash('sha256').update(successfulRotation.value.recoveryCodes[0]!).digest('hex')}
    `;
    expect(used[0]?.used_at).toBeTruthy();
  });

  it('rejects expired MFA_PENDING challenges', async () => {
    const expiredSessionId = randomUUID();
    const expiredToken = randomBytes(32).toString('base64url');
    await dbA.$executeRaw`
      INSERT INTO sessions (
        id, user_id, token_hash, expires_at, challenge_expires_at, device_metadata, created_at
      )
      VALUES (
        ${expiredSessionId}::uuid, ${userId}::uuid, ${hashSessionToken(expiredToken)},
        NOW() + INTERVAL '1 hour', NOW() - INTERVAL '1 second',
        '{"auth_level":"MFA_PENDING"}'::jsonb, NOW()
      )
    `;
    const service = new MfaService(dbA, audit, encryption, totp);
    const expiredError = await service
      .verifyLoginChallenge(expiredToken, '000000', { requestId: randomUUID() })
      .catch((error: unknown) => error);
    expect(expiredError).toBeInstanceOf(HttpException);
    expect((expiredError as HttpException).getStatus()).toBe(401);
    await dbA.$executeRaw`DELETE FROM sessions WHERE id = ${expiredSessionId}::uuid`;
  });

  it('shares durable account/IP rate limits across independent Prisma clients', async () => {
    const rateA = new RateLimitService(dbA, audit);
    const rateB = new RateLimitService(dbB, audit);
    const response = () => ({ setHeader: () => undefined }) as never;
    const attempts = await Promise.allSettled(
      Array.from({ length: 5 }, (_, index) =>
        (index % 2 === 0 ? rateA : rateB).consume(
          rateAction,
          email,
          '198.51.100.42',
          response(),
          randomUUID(),
        ),
      ),
    );
    expect(attempts.filter((result) => result.status === 'rejected')).toHaveLength(1);
    const blockedError = await rateB
      .consume(rateAction, email, '198.51.100.42', response(), randomUUID())
      .catch((error: unknown) => error);
    expect(blockedError).toBeInstanceOf(HttpException);
    expect((blockedError as HttpException).getStatus()).toBe(429);
  });
});
