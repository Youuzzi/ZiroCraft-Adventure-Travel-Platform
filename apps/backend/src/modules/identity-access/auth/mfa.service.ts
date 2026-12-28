import {
  ConflictException,
  Injectable,
  NotFoundException,
  UnauthorizedException,
} from '@nestjs/common';
import { createHash, randomBytes } from 'node:crypto';
import { PrismaService } from '@zirocraft/database';
import type { AuditRequestContext } from '../../../common/request-context.js';
import { AuditService } from '../audit/audit.service.js';
import { MfaEncryptionService } from '../security/mfa-encryption.service.js';
import { TotpService } from '../security/totp.service.js';
import type { AuthenticatedUser } from './auth.types.js';
import { hashSessionToken } from './session-token.js';

interface PendingCredentialRow {
  id: string;
  secret_ciphertext: string;
  last_accepted_counter: bigint | null;
}

interface ChallengeSessionRow {
  session_id: string;
  user_id: string;
  expires_at: Date;
}

interface ActiveCredentialRow {
  id: string;
  secret_ciphertext: string;
  last_accepted_counter: bigint | null;
}

function hashRecoveryCode(code: string): string {
  return createHash('sha256').update(code.trim()).digest('hex');
}

function generateRecoveryCodes(): string[] {
  return Array.from({ length: 10 }, () => randomBytes(16).toString('base64url'));
}

@Injectable()
export class MfaService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
    private readonly encryption: MfaEncryptionService,
    private readonly totp: TotpService,
  ) {}

  async startEnrollment(
    user: AuthenticatedUser,
    context: AuditRequestContext,
  ): Promise<{
    credentialId: string;
    secret: string;
    otpauthUrl: string;
  }> {
    if (user.mfaEnabled) {
      throw new ConflictException('MFA is already enabled');
    }

    const secret = this.totp.generateSecret();
    const encryptedSecret = this.encryption.encrypt(secret);

    const credentialId = await this.prisma.$transaction(async (tx) => {
      await tx.$queryRaw<Array<{ id: string }>>`
        SELECT id FROM users WHERE id = ${user.userId}::uuid FOR UPDATE
      `;
      const sessions = await tx.$queryRaw<Array<{ id: string }>>`
        SELECT id FROM sessions
        WHERE id = ${user.sessionId}::uuid
          AND user_id = ${user.userId}::uuid
          AND revoked_at IS NULL
          AND expires_at > NOW()
          AND COALESCE(device_metadata->>'auth_level', 'PASSWORD_ONLY') <> 'MFA_PENDING'
        FOR UPDATE
      `;
      if (sessions.length === 0) {
        throw new UnauthorizedException('Session is no longer active');
      }

      const active = await tx.$queryRaw<Array<{ id: string }>>`
        SELECT id
        FROM mfa_credentials
        WHERE user_id = ${user.userId}::uuid
          AND verified_at IS NOT NULL
          AND revoked_at IS NULL
        LIMIT 1
      `;
      if (active.length > 0) {
        throw new ConflictException('MFA is already enabled');
      }

      await tx.$executeRaw`
        UPDATE mfa_credentials
        SET revoked_at = NOW()
        WHERE user_id = ${user.userId}::uuid
          AND verified_at IS NULL
          AND revoked_at IS NULL
      `;

      const rows = await tx.$queryRaw<Array<{ id: string }>>`
        INSERT INTO mfa_credentials (user_id, type, secret_ciphertext, created_at)
        VALUES (${user.userId}::uuid, 'TOTP', ${encryptedSecret}, NOW())
        RETURNING id
      `;
      const credential = rows[0];
      if (!credential) {
        throw new Error('Unable to create MFA credential');
      }

      await this.audit.record(tx, {
        actorType: 'HUMAN',
        actorUserId: user.userId,
        action: 'MFA_ENROLLMENT_STARTED',
        entityType: 'MFA_CREDENTIAL',
        entityId: credential.id,
        outcome: 'SUCCESS',
        requestId: context.requestId,
        sourceIp: context.sourceIp,
        userAgent: context.userAgent,
        metadata: { method: 'TOTP' },
      });
      return credential.id;
    });

    return {
      credentialId,
      secret,
      otpauthUrl: this.totp.buildOtpAuthUri(secret, user.email),
    };
  }

  async confirmEnrollment(
    user: AuthenticatedUser,
    credentialId: string,
    code: string,
    context: AuditRequestContext,
  ): Promise<{ recoveryCodes: string[] }> {
    const recoveryCodes = generateRecoveryCodes();
    const recoveryHashes = recoveryCodes.map((recoveryCode) => hashRecoveryCode(recoveryCode));

    const result = await this.prisma.$transaction(async (tx) => {
      await tx.$queryRaw<Array<{ id: string }>>`
        SELECT id FROM users WHERE id = ${user.userId}::uuid FOR UPDATE
      `;
      const sessions = await tx.$queryRaw<Array<{ id: string }>>`
        SELECT id FROM sessions
        WHERE id = ${user.sessionId}::uuid
          AND user_id = ${user.userId}::uuid
          AND revoked_at IS NULL
          AND expires_at > NOW()
          AND COALESCE(device_metadata->>'auth_level', 'PASSWORD_ONLY') <> 'MFA_PENDING'
        FOR UPDATE
      `;
      if (sessions.length === 0) {
        return 'SESSION_INVALID' as const;
      }
      const credentials = await tx.$queryRaw<PendingCredentialRow[]>`
        SELECT id, secret_ciphertext, last_accepted_counter
        FROM mfa_credentials
        WHERE id = ${credentialId}::uuid
          AND user_id = ${user.userId}::uuid
          AND type = 'TOTP'
          AND verified_at IS NULL
          AND revoked_at IS NULL
        FOR UPDATE
      `;
      const credential = credentials[0];
      if (!credential) {
        return 'NOT_FOUND' as const;
      }

      const secret = this.encryption.decrypt(credential.secret_ciphertext);
      const matchedCounter = this.totp.matchCounter(secret, code);
      if (matchedCounter === null) {
        await this.audit.record(tx, {
          actorType: 'HUMAN',
          actorUserId: user.userId,
          action: 'MFA_ENROLLMENT_VERIFY',
          entityType: 'MFA_CREDENTIAL',
          entityId: credential.id,
          outcome: 'DENIED',
          requestId: context.requestId,
          sourceIp: context.sourceIp,
          userAgent: context.userAgent,
          reason: 'INVALID_TOTP',
        });
        return 'INVALID_CODE' as const;
      }

      const consumedCounter = await tx.$executeRaw`
        UPDATE mfa_credentials
        SET last_accepted_counter = ${BigInt(matchedCounter)}
        WHERE id = ${credential.id}::uuid
          AND revoked_at IS NULL
          AND (last_accepted_counter IS NULL OR last_accepted_counter < ${BigInt(matchedCounter)})
      `;
      if (consumedCounter !== 1) {
        return 'REPLAYED_CODE' as const;
      }

      const existingActive = await tx.$queryRaw<Array<{ id: string }>>`
        SELECT id
        FROM mfa_credentials
        WHERE user_id = ${user.userId}::uuid
          AND verified_at IS NOT NULL
          AND revoked_at IS NULL
        LIMIT 1
      `;
      if (existingActive.length > 0) {
        return 'ALREADY_ENABLED' as const;
      }

      await tx.$executeRaw`
        UPDATE mfa_credentials
        SET verified_at = NOW()
        WHERE id = ${credential.id}::uuid
          AND verified_at IS NULL
          AND revoked_at IS NULL
      `;

      for (const recoveryHash of recoveryHashes) {
        await tx.$executeRaw`
          INSERT INTO recovery_codes (user_id, code_hash, created_at)
          VALUES (${user.userId}::uuid, ${recoveryHash}, NOW())
        `;
      }

      await tx.$executeRaw`
        UPDATE sessions
        SET revoked_at = NOW()
        WHERE user_id = ${user.userId}::uuid
          AND id <> ${user.sessionId}::uuid
          AND revoked_at IS NULL
      `;
      await tx.$executeRaw`
        UPDATE sessions
        SET challenge_expires_at = NULL,
            device_metadata = COALESCE(device_metadata, '{}'::jsonb)
          || jsonb_build_object(
            'auth_level', 'MFA_VERIFIED',
            'mfa_verified_at', NOW(),
            'mfa_method', 'TOTP'
          )
        WHERE id = ${user.sessionId}::uuid
          AND user_id = ${user.userId}::uuid
          AND revoked_at IS NULL
      `;

      await this.audit.record(tx, {
        actorType: 'HUMAN',
        actorUserId: user.userId,
        action: 'MFA_ENROLLMENT_CONFIRMED',
        entityType: 'MFA_CREDENTIAL',
        entityId: credential.id,
        outcome: 'SUCCESS',
        requestId: context.requestId,
        sourceIp: context.sourceIp,
        userAgent: context.userAgent,
        metadata: { method: 'TOTP', recoveryCodeCount: recoveryCodes.length },
      });
      return 'CONFIRMED' as const;
    });

    if (result === 'SESSION_INVALID') {
      throw new UnauthorizedException('Session is no longer active');
    }
    if (result === 'NOT_FOUND') {
      throw new NotFoundException('Pending MFA enrollment not found');
    }
    if (result === 'INVALID_CODE') {
      throw new UnauthorizedException('Invalid authenticator code');
    }
    if (result === 'REPLAYED_CODE') {
      throw new UnauthorizedException('Authenticator code has already been used');
    }
    if (result === 'ALREADY_ENABLED') {
      throw new ConflictException('An active MFA credential already exists');
    }

    return { recoveryCodes };
  }

  async verifyLoginChallenge(
    token: string | undefined,
    code: string,
    context: AuditRequestContext,
  ): Promise<{ token: string; expiresAt: Date }> {
    if (!token) {
      throw new UnauthorizedException('Authentication challenge required');
    }

    const tokenHash = hashSessionToken(token);
    const rotatedToken = randomBytes(32).toString('base64url');
    const result = await this.prisma.$transaction(async (tx) => {
      const sessions = await tx.$queryRaw<ChallengeSessionRow[]>`
        SELECT s.id AS session_id, s.user_id, s.expires_at
        FROM sessions s
        INNER JOIN users u ON u.id = s.user_id
        WHERE s.token_hash = ${tokenHash}
          AND s.revoked_at IS NULL
          AND s.expires_at > NOW()
          AND s.challenge_expires_at IS NOT NULL
          AND s.challenge_expires_at > NOW()
          AND u.status = 'ACTIVE'
          AND s.device_metadata->>'auth_level' = 'MFA_PENDING'
        FOR UPDATE OF s
      `;
      const session = sessions[0];
      if (!session) {
        return false;
      }

      const credentials = await tx.$queryRaw<ActiveCredentialRow[]>`
        SELECT id, secret_ciphertext, last_accepted_counter
        FROM mfa_credentials
        WHERE user_id = ${session.user_id}::uuid
          AND type = 'TOTP'
          AND verified_at IS NOT NULL
          AND revoked_at IS NULL
      `;
      const matched = credentials
        .map((item) => ({
          credentialId: item.id,
          counter: this.totp.matchCounter(this.encryption.decrypt(item.secret_ciphertext), code),
        }))
        .find((item) => item.counter !== null);

      if (!matched || matched.counter === null) {
        await this.audit.record(tx, {
          actorType: 'HUMAN',
          actorUserId: session.user_id,
          action: 'AUTH_MFA_VERIFY',
          entityType: 'SESSION',
          entityId: session.session_id,
          outcome: 'DENIED',
          requestId: context.requestId,
          sourceIp: context.sourceIp,
          userAgent: context.userAgent,
          reason: 'INVALID_TOTP',
        });
        return false;
      }

      const consumedCounter = await tx.$executeRaw`
        UPDATE mfa_credentials
        SET last_accepted_counter = ${BigInt(matched.counter)}
        WHERE id = ${matched.credentialId}::uuid
          AND revoked_at IS NULL
          AND verified_at IS NOT NULL
          AND (last_accepted_counter IS NULL OR last_accepted_counter < ${BigInt(matched.counter)})
      `;
      if (consumedCounter !== 1) {
        await this.audit.record(tx, {
          actorType: 'HUMAN',
          actorUserId: session.user_id,
          action: 'AUTH_MFA_VERIFY',
          entityType: 'SESSION',
          entityId: session.session_id,
          outcome: 'DENIED',
          requestId: context.requestId,
          sourceIp: context.sourceIp,
          userAgent: context.userAgent,
          reason: 'TOTP_REPLAY',
        });
        return false;
      }

      const rotated = await tx.$executeRaw`
        UPDATE sessions
        SET token_hash = ${hashSessionToken(rotatedToken)},
            challenge_expires_at = NULL,
            device_metadata = COALESCE(device_metadata, '{}'::jsonb)
          || jsonb_build_object(
            'auth_level', 'MFA_VERIFIED',
            'mfa_verified_at', NOW(),
            'mfa_method', 'TOTP'
          )
        WHERE id = ${session.session_id}::uuid AND token_hash = ${tokenHash} AND revoked_at IS NULL
      `;
      if (rotated !== 1) throw new ConflictException('MFA session rotation conflict');
      await this.audit.record(tx, {
        actorType: 'HUMAN',
        actorUserId: session.user_id,
        action: 'AUTH_MFA_VERIFIED',
        entityType: 'SESSION',
        entityId: session.session_id,
        outcome: 'SUCCESS',
        requestId: context.requestId,
        sourceIp: context.sourceIp,
        userAgent: context.userAgent,
        metadata: { method: 'TOTP' },
      });
      return { token: rotatedToken, expiresAt: session.expires_at };
    });

    if (!result) {
      throw new UnauthorizedException('Invalid or expired MFA challenge');
    }
    return result;
  }

  async verifyRecoveryCode(
    token: string | undefined,
    code: string,
    context: AuditRequestContext,
  ): Promise<{ token: string; expiresAt: Date }> {
    if (!token) {
      throw new UnauthorizedException('Authentication challenge required');
    }

    const tokenHash = hashSessionToken(token);
    const rotatedToken = randomBytes(32).toString('base64url');
    const codeHash = hashRecoveryCode(code);
    const result = await this.prisma.$transaction(async (tx) => {
      const sessions = await tx.$queryRaw<ChallengeSessionRow[]>`
        SELECT s.id AS session_id, s.user_id, s.expires_at
        FROM sessions s
        INNER JOIN users u ON u.id = s.user_id
        WHERE s.token_hash = ${tokenHash}
          AND s.revoked_at IS NULL
          AND s.expires_at > NOW()
          AND s.challenge_expires_at IS NOT NULL
          AND s.challenge_expires_at > NOW()
          AND u.status = 'ACTIVE'
          AND s.device_metadata->>'auth_level' = 'MFA_PENDING'
        FOR UPDATE OF s
      `;
      const session = sessions[0];
      if (!session) {
        return false;
      }

      const codes = await tx.$queryRaw<Array<{ id: string }>>`
        SELECT id
        FROM recovery_codes
        WHERE user_id = ${session.user_id}::uuid
          AND code_hash = ${codeHash}
          AND used_at IS NULL
          AND revoked_at IS NULL
        FOR UPDATE
      `;
      const recoveryCode = codes[0];
      if (!recoveryCode) {
        await this.audit.record(tx, {
          actorType: 'HUMAN',
          actorUserId: session.user_id,
          action: 'AUTH_MFA_RECOVERY',
          entityType: 'SESSION',
          entityId: session.session_id,
          outcome: 'DENIED',
          requestId: context.requestId,
          sourceIp: context.sourceIp,
          userAgent: context.userAgent,
          reason: 'INVALID_RECOVERY_CODE',
        });
        return false;
      }

      await tx.$executeRaw`
        UPDATE recovery_codes
        SET used_at = NOW()
        WHERE id = ${recoveryCode.id}::uuid
          AND used_at IS NULL
          AND revoked_at IS NULL
      `;
      await tx.$executeRaw`
        UPDATE sessions
        SET revoked_at = NOW()
        WHERE user_id = ${session.user_id}::uuid
          AND id <> ${session.session_id}::uuid
          AND revoked_at IS NULL
      `;
      const rotated = await tx.$executeRaw`
        UPDATE sessions
        SET token_hash = ${hashSessionToken(rotatedToken)},
            challenge_expires_at = NULL,
            device_metadata = COALESCE(device_metadata, '{}'::jsonb)
          || jsonb_build_object(
            'auth_level', 'MFA_VERIFIED',
            'mfa_verified_at', NOW(),
            'mfa_method', 'RECOVERY_CODE'
          )
        WHERE id = ${session.session_id}::uuid AND token_hash = ${tokenHash} AND revoked_at IS NULL
      `;
      if (rotated !== 1) throw new ConflictException('MFA session rotation conflict');
      await this.audit.record(tx, {
        actorType: 'HUMAN',
        actorUserId: session.user_id,
        action: 'AUTH_MFA_RECOVERY_USED',
        entityType: 'SESSION',
        entityId: session.session_id,
        outcome: 'SUCCESS',
        requestId: context.requestId,
        sourceIp: context.sourceIp,
        userAgent: context.userAgent,
        reason: 'RECOVERY_CODE_USED',
      });
      return { token: rotatedToken, expiresAt: session.expires_at };
    });

    if (!result) {
      throw new UnauthorizedException('Invalid or expired MFA challenge');
    }
    return result;
  }

  async rotateRecoveryCodes(
    user: AuthenticatedUser,
    context: AuditRequestContext,
  ): Promise<{ recoveryCodes: string[] }> {
    if (!user.mfaEnabled || user.mfaMethod !== 'TOTP') {
      throw new UnauthorizedException('A fresh TOTP step-up is required');
    }

    const recoveryCodes = generateRecoveryCodes();
    const recoveryHashes = recoveryCodes.map((recoveryCode) => hashRecoveryCode(recoveryCode));

    const rotated = await this.prisma.$transaction(async (tx) => {
      await tx.$queryRaw<Array<{ id: string }>>`
        SELECT id FROM users WHERE id = ${user.userId}::uuid FOR UPDATE
      `;
      const sessions = await tx.$queryRaw<Array<{ id: string }>>`
        SELECT id
        FROM sessions
        WHERE id = ${user.sessionId}::uuid
          AND user_id = ${user.userId}::uuid
          AND revoked_at IS NULL
          AND expires_at > NOW()
          AND device_metadata->>'auth_level' = 'MFA_VERIFIED'
          AND device_metadata->>'mfa_method' = 'TOTP'
          AND (device_metadata->>'mfa_verified_at')::timestamptz > NOW() - INTERVAL '300 seconds'
        FOR UPDATE
      `;
      if (sessions.length === 0) {
        return false;
      }

      const credentials = await tx.$queryRaw<Array<{ id: string }>>`
        SELECT id
        FROM mfa_credentials
        WHERE user_id = ${user.userId}::uuid
          AND type = 'TOTP'
          AND verified_at IS NOT NULL
          AND revoked_at IS NULL
        FOR UPDATE
      `;
      if (credentials.length === 0) {
        return false;
      }

      await tx.$executeRaw`
        UPDATE recovery_codes
        SET revoked_at = NOW()
        WHERE user_id = ${user.userId}::uuid
          AND used_at IS NULL
          AND revoked_at IS NULL
      `;

      for (const recoveryHash of recoveryHashes) {
        await tx.$executeRaw`
          INSERT INTO recovery_codes (user_id, code_hash, created_at)
          VALUES (${user.userId}::uuid, ${recoveryHash}, NOW())
        `;
      }

      await tx.$executeRaw`
        UPDATE sessions
        SET device_metadata = jsonb_set(
          COALESCE(device_metadata, '{}'::jsonb),
          '{mfa_verified_at}',
          to_jsonb((NOW() - INTERVAL '301 seconds')::text)
        )
        WHERE id = ${user.sessionId}::uuid
          AND user_id = ${user.userId}::uuid
          AND revoked_at IS NULL
      `;

      await this.audit.record(tx, {
        actorType: 'HUMAN',
        actorUserId: user.userId,
        action: 'MFA_RECOVERY_CODES_ROTATED',
        entityType: 'MFA_CREDENTIAL',
        entityId: credentials[0]!.id,
        outcome: 'SUCCESS',
        requestId: context.requestId,
        sourceIp: context.sourceIp,
        userAgent: context.userAgent,
        metadata: { recoveryCodeCount: recoveryCodes.length },
      });
      return true;
    });

    if (!rotated) {
      throw new UnauthorizedException('A fresh MFA step-up is required');
    }
    return { recoveryCodes };
  }

  async verifyStepUp(
    user: AuthenticatedUser,
    code: string,
    context: AuditRequestContext,
  ): Promise<void> {
    if (!user.mfaEnabled) {
      throw new UnauthorizedException('MFA is not enabled for this account');
    }

    const updated = await this.prisma.$transaction(async (tx) => {
      const sessions = await tx.$queryRaw<Array<{ id: string }>>`
        SELECT id
        FROM sessions
        WHERE id = ${user.sessionId}::uuid
          AND user_id = ${user.userId}::uuid
          AND revoked_at IS NULL
          AND expires_at > NOW()
          AND device_metadata->>'auth_level' = 'MFA_VERIFIED'
        FOR UPDATE
      `;
      if (sessions.length === 0) {
        return 'SESSION_INVALID' as const;
      }

      const credentials = await tx.$queryRaw<ActiveCredentialRow[]>`
        SELECT id, secret_ciphertext, last_accepted_counter
        FROM mfa_credentials
        WHERE user_id = ${user.userId}::uuid
          AND type = 'TOTP'
          AND verified_at IS NOT NULL
          AND revoked_at IS NULL
        FOR UPDATE
      `;
      const matched = credentials
        .map((item) => ({
          credentialId: item.id,
          counter: this.totp.matchCounter(this.encryption.decrypt(item.secret_ciphertext), code),
        }))
        .find((item) => item.counter !== null);

      if (!matched || matched.counter === null) {
        await this.audit.record(tx, {
          actorType: 'HUMAN',
          actorUserId: user.userId,
          action: 'AUTH_MFA_STEP_UP',
          entityType: 'SESSION',
          entityId: user.sessionId,
          outcome: 'DENIED',
          requestId: context.requestId,
          sourceIp: context.sourceIp,
          userAgent: context.userAgent,
          reason: 'INVALID_TOTP',
        });
        return 'INVALID_CODE' as const;
      }

      const consumedCounter = await tx.$executeRaw`
        UPDATE mfa_credentials
        SET last_accepted_counter = ${BigInt(matched.counter)}
        WHERE id = ${matched.credentialId}::uuid
          AND revoked_at IS NULL
          AND verified_at IS NOT NULL
          AND (last_accepted_counter IS NULL OR last_accepted_counter < ${BigInt(matched.counter)})
      `;
      if (consumedCounter !== 1) {
        await this.audit.record(tx, {
          actorType: 'HUMAN',
          actorUserId: user.userId,
          action: 'AUTH_MFA_STEP_UP',
          entityType: 'SESSION',
          entityId: user.sessionId,
          outcome: 'DENIED',
          requestId: context.requestId,
          sourceIp: context.sourceIp,
          userAgent: context.userAgent,
          reason: 'TOTP_REPLAY',
        });
        return 'REPLAYED_CODE' as const;
      }

      await tx.$executeRaw`
        UPDATE sessions
        SET device_metadata = COALESCE(device_metadata, '{}'::jsonb)
          || jsonb_build_object('mfa_verified_at', NOW(), 'mfa_method', 'TOTP')
        WHERE id = ${user.sessionId}::uuid
          AND user_id = ${user.userId}::uuid
          AND revoked_at IS NULL
      `;
      await this.audit.record(tx, {
        actorType: 'HUMAN',
        actorUserId: user.userId,
        action: 'AUTH_MFA_STEP_UP',
        entityType: 'SESSION',
        entityId: user.sessionId,
        outcome: 'SUCCESS',
        requestId: context.requestId,
        sourceIp: context.sourceIp,
        userAgent: context.userAgent,
        metadata: { method: 'TOTP' },
      });
      return 'UPDATED' as const;
    });

    if (updated === 'SESSION_INVALID') {
      throw new UnauthorizedException('Session is no longer active');
    }
    if (updated === 'INVALID_CODE') {
      throw new UnauthorizedException('Invalid authenticator code');
    }
    if (updated === 'REPLAYED_CODE') {
      throw new UnauthorizedException('Authenticator code has already been used');
    }
  }
}
