import { HttpException, HttpStatus, Injectable, Logger } from '@nestjs/common';
import type { Response } from 'express';
import { createHmac, randomUUID } from 'node:crypto';
import { AuditService } from '../audit/audit.service.js';
import { PrismaService } from '@zirocraft/database';
import { hashSessionToken } from '../auth/session-token.js';

function configuredInteger(
  name: string,
  fallback: number,
  minimum: number,
  maximum: number,
): number {
  const value = Number(process.env[name] ?? fallback);
  if (!Number.isSafeInteger(value) || value < minimum || value > maximum) {
    throw new Error(`${name} must be an integer between ${minimum} and ${maximum}`);
  }
  return value;
}

@Injectable()
export class RateLimitService {
  private readonly logger = new Logger(RateLimitService.name);
  private cleanupTimer: NodeJS.Timeout | undefined;

  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
  ) {}

  onModuleInit(): void {
    this.cleanupTimer = setInterval(
      () => {
        void this.prisma
          .$executeRaw`DELETE FROM rate_limit_buckets WHERE expires_at <= NOW()`.catch(
          (error: unknown) => this.logger.error('Rate limit bucket cleanup failed', error),
        );
      },
      60 * 60 * 1000,
    );
    this.cleanupTimer.unref();
  }

  onModuleDestroy(): void {
    if (this.cleanupTimer) clearInterval(this.cleanupTimer);
  }

  async consume(
    action: string,
    accountScope: string,
    clientIp: string | undefined,
    response: Response,
    requestId: string,
  ): Promise<void> {
    const windowSeconds = configuredInteger('RATE_LIMIT_WINDOW_SECONDS', 300, 60, 3_600);
    const maxAttempts = configuredInteger('RATE_LIMIT_MAX_ATTEMPTS', 5, 2, 50);
    const blockSeconds = configuredInteger('RATE_LIMIT_BLOCK_SECONDS', 300, 60, 3_600);
    const scopes = [
      { kind: 'ACCOUNT', value: accountScope.trim().toLowerCase() || 'unknown' },
      ...(clientIp ? [{ kind: 'IP', value: clientIp }] : []),
    ];

    for (const scope of scopes) {
      const scopeHash = this.hashScope(action, scope.kind, scope.value);
      const rows = await this.prisma.$queryRaw<
        Array<{ attempt_count: number; blocked_until: Date | null }>
      >`
        INSERT INTO rate_limit_buckets (
          action, scope_hash, window_started_at, attempt_count, expires_at, created_at, updated_at
        )
        VALUES (
          ${action + ':' + scope.kind},
          ${scopeHash},
          to_timestamp(floor(extract(epoch FROM NOW()) / ${windowSeconds}) * ${windowSeconds}),
          1,
          NOW() + INTERVAL '1 day',
          NOW(),
          NOW()
        )
        ON CONFLICT (action, scope_hash, window_started_at)
        DO UPDATE SET
          attempt_count = rate_limit_buckets.attempt_count + 1,
          blocked_until = CASE
            WHEN rate_limit_buckets.blocked_until > NOW() THEN rate_limit_buckets.blocked_until
            WHEN rate_limit_buckets.attempt_count + 1 >= ${maxAttempts}
              THEN NOW() + (${blockSeconds} * INTERVAL '1 second')
            ELSE NULL
          END,
          updated_at = NOW()
        RETURNING attempt_count, blocked_until
      `;
      const bucket = rows[0];
      if (bucket?.blocked_until && bucket.blocked_until.getTime() > Date.now()) {
        const retryAfter = Math.max(
          1,
          Math.ceil((bucket.blocked_until.getTime() - Date.now()) / 1000),
        );
        response.setHeader('Retry-After', String(retryAfter));
        await this.audit.record(this.prisma, {
          actorType: 'SYSTEM_WORKER',
          actorUserId: null,
          actorReference: 'identity.rate-limit-service',
          action: 'RATE_LIMIT_TRIGGERED',
          entityType: 'AUTHENTICATION_ATTEMPT',
          entityId: randomUUID(),
          outcome: 'DENIED',
          requestId,
          sourceIp: clientIp,
          reason: action,
          metadata: { action, scopeKind: scope.kind, retryAfterSeconds: retryAfter },
        });
        throw new HttpException(
          {
            code: 'RATE_LIMITED',
            message: 'Too many attempts. Try again later.',
            retryAfterSeconds: retryAfter,
          },
          HttpStatus.TOO_MANY_REQUESTS,
        );
      }
    }
  }

  async consumeChallenge(
    action: string,
    sessionToken: string | undefined,
    clientIp: string | undefined,
    response: Response,
    requestId: string,
  ): Promise<void> {
    let accountScope = 'missing-challenge';
    if (sessionToken) {
      const tokenHash = hashSessionToken(sessionToken);
      const sessions = await this.prisma.$queryRaw<Array<{ user_id: string }>>`
        SELECT user_id
        FROM sessions
        WHERE token_hash = ${tokenHash}
          AND revoked_at IS NULL
          AND expires_at > NOW()
        LIMIT 1
      `;
      accountScope = sessions[0]?.user_id ?? tokenHash;
    }
    await this.consume(action, accountScope, clientIp, response, requestId);
  }

  private getKey(): Buffer {
    const encodedKey = process.env.RATE_LIMIT_HMAC_KEY;
    if (!encodedKey) {
      throw new Error('RATE_LIMIT_HMAC_KEY must be configured; rate limiting fails closed');
    }
    const key = Buffer.from(encodedKey, 'base64');
    if (key.length !== 32) {
      throw new Error('RATE_LIMIT_HMAC_KEY must be a base64-encoded 32-byte key');
    }
    return key;
  }

  private hashScope(action: string, kind: string, value: string): string {
    const key = this.getKey();
    return createHmac('sha256', key).update(`${action}:${kind}:${value}`).digest('hex');
  }
}
