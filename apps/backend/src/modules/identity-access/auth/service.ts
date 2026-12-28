import { Injectable, UnauthorizedException } from '@nestjs/common';
import { randomBytes, randomUUID } from 'node:crypto';
import { PrismaService } from '@zirocraft/database';
import type { AuditRequestContext } from '../../../common/request-context.js';
import { AuditService } from '../audit/audit.service.js';
import { PasswordHasher } from '../security/password-hasher.js';
import type { AuthenticatedSession, AuthenticatedUser } from './auth.types.js';
import { hashSessionToken } from './session-token.js';

interface UserCredentialRow {
  id: string;
  email: string;
  normalized_email: string;
  display_name: string;
  password_hash: string;
  status: string;
}

interface SessionRow {
  session_id: string;
  user_id: string;
  email: string;
  display_name: string;
  mfa_enabled: boolean;
  is_owner: boolean;
  mfa_verified_at: string | null;
  mfa_method: string | null;
}

function sessionTtlSeconds(): number {
  const configured = Number(process.env.SESSION_TTL_SECONDS ?? 28_800);
  if (!Number.isSafeInteger(configured) || configured < 900 || configured > 604_800) {
    throw new Error('SESSION_TTL_SECONDS must be an integer between 900 and 604800');
  }
  return configured;
}

function mfaChallengeTtlSeconds(): number {
  const configured = Number(process.env.MFA_CHALLENGE_TTL_SECONDS ?? 300);
  if (!Number.isSafeInteger(configured) || configured < 60 || configured > 900) {
    throw new Error('MFA_CHALLENGE_TTL_SECONDS must be an integer between 60 and 900');
  }
  return configured;
}

@Injectable()
export class AuthService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly passwordHasher: PasswordHasher,
    private readonly audit: AuditService,
  ) {}

  async login(
    email: string,
    password: string,
    context: AuditRequestContext,
  ): Promise<AuthenticatedSession> {
    const normalizedEmail = email.trim().toLowerCase();
    const rows = await this.prisma.$queryRaw<UserCredentialRow[]>`
      SELECT id, email, normalized_email, display_name, password_hash, status
      FROM users
      WHERE normalized_email = ${normalizedEmail}
      LIMIT 1
    `;
    const user = rows[0];
    const passwordMatches = user
      ? await this.passwordHasher.verify(password, user.password_hash)
      : (await this.passwordHasher.hash(password), false);

    if (!user || !passwordMatches || user.status !== 'ACTIVE') {
      await this.audit.record(this.prisma, {
        actorType: 'SYSTEM_WORKER',
        actorUserId: null,
        actorReference: 'identity.auth-service',
        action: 'AUTH_LOGIN',
        entityType: user ? 'USER' : 'AUTHENTICATION_ATTEMPT',
        entityId: user?.id ?? randomUUID(),
        outcome: 'DENIED',
        requestId: context.requestId,
        sourceIp: context.sourceIp,
        userAgent: context.userAgent,
        reason: user && user.status !== 'ACTIVE' ? 'ACCOUNT_NOT_ACTIVE' : 'INVALID_CREDENTIALS',
      });
      throw new UnauthorizedException('Invalid email or password');
    }

    const activeMfa = await this.prisma.$queryRaw<Array<{ id: string }>>`
      SELECT id
      FROM mfa_credentials
      WHERE user_id = ${user.id}::uuid
        AND verified_at IS NOT NULL
        AND revoked_at IS NULL
      LIMIT 1
    `;
    const mfaRequired = activeMfa.length > 0;
    const sessionMetadata = JSON.stringify({
      auth_level: mfaRequired ? 'MFA_PENDING' : 'PASSWORD_ONLY',
    });

    const token = randomBytes(32).toString('base64url');
    const tokenHash = hashSessionToken(token);
    const expiresAt = new Date(Date.now() + sessionTtlSeconds() * 1000);
    const challengeExpiresAt = mfaRequired
      ? new Date(Date.now() + mfaChallengeTtlSeconds() * 1000)
      : null;

    await this.prisma.$transaction(async (tx) => {
      await tx.$executeRaw`
        INSERT INTO sessions (
          user_id, token_hash, expires_at, challenge_expires_at, device_metadata, created_at
        )
        VALUES (
          ${user.id}::uuid, ${tokenHash}, ${expiresAt}, ${challengeExpiresAt},
          ${sessionMetadata}::jsonb, NOW()
        )
      `;
      await tx.$executeRaw`
        UPDATE users
        SET last_login_at = NOW(), updated_at = NOW()
        WHERE id = ${user.id}::uuid
      `;
      await this.audit.record(tx, {
        actorType: 'HUMAN',
        actorUserId: user.id,
        action: mfaRequired ? 'AUTH_PASSWORD_VERIFIED' : 'AUTH_LOGIN',
        entityType: 'USER',
        entityId: user.id,
        outcome: 'SUCCESS',
        requestId: context.requestId,
        sourceIp: context.sourceIp,
        userAgent: context.userAgent,
      });
    });

    return {
      token,
      expiresAt,
      mfaRequired,
      user: {
        id: user.id,
        email: user.email,
        displayName: user.display_name,
      },
    };
  }

  async authenticateSession(token: string): Promise<AuthenticatedUser> {
    const tokenHash = hashSessionToken(token);
    const rows = await this.prisma.$queryRaw<SessionRow[]>`
      SELECT
        s.id AS session_id,
        u.id AS user_id,
        u.email,
        u.display_name,
        EXISTS (
          SELECT 1
          FROM mfa_credentials mc
          WHERE mc.user_id = u.id
            AND mc.verified_at IS NOT NULL
            AND mc.revoked_at IS NULL
        ) AS mfa_enabled,
        EXISTS (
          SELECT 1
          FROM user_roles ur
          INNER JOIN roles r ON r.id = ur.role_id
          WHERE ur.user_id = u.id AND r.code = 'OWNER' AND r.is_system = true
        ) AS is_owner,
        s.device_metadata->>'mfa_verified_at' AS mfa_verified_at,
        s.device_metadata->>'mfa_method' AS mfa_method
      FROM sessions s
      INNER JOIN users u ON u.id = s.user_id
      WHERE s.token_hash = ${tokenHash}
        AND s.revoked_at IS NULL
        AND s.expires_at > NOW()
        AND u.status = 'ACTIVE'
        AND COALESCE(s.device_metadata->>'auth_level', 'PASSWORD_ONLY') <> 'MFA_PENDING'
        AND (
          NOT EXISTS (
            SELECT 1
            FROM mfa_credentials mc
            WHERE mc.user_id = u.id
              AND mc.verified_at IS NOT NULL
              AND mc.revoked_at IS NULL
          )
          OR s.device_metadata->>'auth_level' = 'MFA_VERIFIED'
        )
      LIMIT 1
    `;
    const session = rows[0];
    if (!session) {
      throw new UnauthorizedException('Authentication required');
    }

    const permissionRows = await this.prisma.$queryRaw<Array<{ code: string }>>`
      SELECT DISTINCT permission.code
      FROM (
        SELECT assignment.user_id, role_grant.permission_id
        FROM user_roles assignment
        INNER JOIN roles role ON role.id = assignment.role_id
        INNER JOIN role_permissions role_grant ON role_grant.role_id = role.id
        WHERE assignment.user_id = ${session.user_id}::uuid
          AND role.code = 'OWNER' AND role.is_system = true
        UNION ALL
        SELECT user_grant.user_id, user_grant.permission_id
        FROM user_permission_grants user_grant
        WHERE user_grant.user_id = ${session.user_id}::uuid
          AND user_grant.revoked_at IS NULL
          AND EXISTS (
            SELECT 1
            FROM user_roles assignment
            INNER JOIN roles role ON role.id = assignment.role_id
            WHERE assignment.user_id = user_grant.user_id
              AND role.code = 'ADMIN' AND role.is_system = true
          )
      ) effective
      INNER JOIN permissions permission ON permission.id = effective.permission_id
      ORDER BY permission.code
    `;

    return {
      sessionId: session.session_id,
      userId: session.user_id,
      email: session.email,
      displayName: session.display_name,
      isOwner: session.is_owner,
      // First Owner bootstrap policy: no privileged permissions before TOTP enrollment is verified.
      permissions:
        session.is_owner && !session.mfa_enabled
          ? []
          : permissionRows.map((permission) => permission.code),
      mfaEnabled: session.mfa_enabled,
      ...(session.mfa_verified_at ? { mfaVerifiedAt: session.mfa_verified_at } : {}),
      ...(session.mfa_method ? { mfaMethod: session.mfa_method } : {}),
    };
  }

  async logout(token: string | undefined, context: AuditRequestContext): Promise<void> {
    if (!token) {
      return;
    }

    const tokenHash = hashSessionToken(token);
    await this.prisma.$transaction(async (tx) => {
      const rows = await tx.$queryRaw<Array<{ session_id: string; user_id: string }>>`
        SELECT id AS session_id, user_id
        FROM sessions
        WHERE token_hash = ${tokenHash}
          AND revoked_at IS NULL
        FOR UPDATE
      `;
      const session = rows[0];
      if (!session) {
        return;
      }

      await tx.$executeRaw`
        UPDATE sessions
        SET revoked_at = NOW()
        WHERE id = ${session.session_id}::uuid
          AND revoked_at IS NULL
      `;
      await this.audit.record(tx, {
        actorType: 'HUMAN',
        actorUserId: session.user_id,
        action: 'AUTH_LOGOUT',
        entityType: 'SESSION',
        entityId: session.session_id,
        outcome: 'SUCCESS',
        requestId: context.requestId,
        sourceIp: context.sourceIp,
        userAgent: context.userAgent,
      });
    });
  }

  getSessionTtlSeconds(): number {
    return sessionTtlSeconds();
  }
}
