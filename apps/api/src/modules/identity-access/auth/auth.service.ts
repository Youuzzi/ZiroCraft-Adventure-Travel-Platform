import { ForbiddenException, Injectable, UnauthorizedException } from '@nestjs/common';
import { createHash, randomBytes, randomUUID } from 'node:crypto';
import { PrismaService } from '@zirocraft/database';
import type { AuditRequestContext } from '../../../common/request-context.js';
import { AuditService } from '../audit/audit.service.js';
import { PasswordHasher } from '../security/password-hasher.js';
import type { AuthenticatedSession, AuthenticatedUser } from './auth.types.js';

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
}

function hashSessionToken(token: string): string {
  return createHash('sha256').update(token).digest('hex');
}

function sessionTtlSeconds(): number {
  const configured = Number(process.env.SESSION_TTL_SECONDS ?? 28_800);
  if (!Number.isSafeInteger(configured) || configured < 900 || configured > 604_800) {
    throw new Error('SESSION_TTL_SECONDS must be an integer between 900 and 604800');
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
        actorUserId: user?.id ?? null,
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
    if (activeMfa.length > 0) {
      await this.audit.record(this.prisma, {
        actorUserId: user.id,
        action: 'AUTH_LOGIN',
        entityType: 'USER',
        entityId: user.id,
        outcome: 'DENIED',
        requestId: context.requestId,
        sourceIp: context.sourceIp,
        userAgent: context.userAgent,
        reason: 'MFA_CHALLENGE_NOT_AVAILABLE',
      });
      throw new ForbiddenException({
        code: 'MFA_REQUIRED',
        message: 'Additional authentication is required',
      });
    }

    const token = randomBytes(32).toString('base64url');
    const tokenHash = hashSessionToken(token);
    const expiresAt = new Date(Date.now() + sessionTtlSeconds() * 1000);

    await this.prisma.$transaction(async (tx) => {
      await tx.$executeRaw`
        INSERT INTO sessions (user_id, token_hash, expires_at, created_at)
        VALUES (${user.id}::uuid, ${tokenHash}, ${expiresAt}, NOW())
      `;
      await tx.$executeRaw`
        UPDATE users
        SET last_login_at = NOW(), updated_at = NOW()
        WHERE id = ${user.id}::uuid
      `;
      await this.audit.record(tx, {
        actorUserId: user.id,
        action: 'AUTH_LOGIN',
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
        u.display_name
      FROM sessions s
      INNER JOIN users u ON u.id = s.user_id
      WHERE s.token_hash = ${tokenHash}
        AND s.revoked_at IS NULL
        AND s.expires_at > NOW()
        AND u.status = 'ACTIVE'
        AND NOT EXISTS (
          SELECT 1
          FROM mfa_credentials mc
          WHERE mc.user_id = u.id
            AND mc.verified_at IS NOT NULL
            AND mc.revoked_at IS NULL
        )
      LIMIT 1
    `;
    const session = rows[0];
    if (!session) {
      throw new UnauthorizedException('Authentication required');
    }

    const permissionRows = await this.prisma.$queryRaw<Array<{ code: string }>>`
      SELECT DISTINCT p.code
      FROM user_roles ur
      INNER JOIN role_permissions rp ON rp.role_id = ur.role_id
      INNER JOIN permissions p ON p.id = rp.permission_id
      WHERE ur.user_id = ${session.user_id}::uuid
      ORDER BY p.code
    `;

    return {
      sessionId: session.session_id,
      userId: session.user_id,
      email: session.email,
      displayName: session.display_name,
      permissions: permissionRows.map((permission) => permission.code),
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
