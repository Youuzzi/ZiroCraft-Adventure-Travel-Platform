import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
  UnauthorizedException,
} from '@nestjs/common';
import { createHash, createHmac, randomBytes, randomUUID } from 'node:crypto';
import { performance } from 'node:perf_hooks';
import { PrismaService } from '@zirocraft/database';
import type { AuditRequestContext } from '../../../common/request-context.js';
import { AuditService } from '../audit/audit.service.js';
import { PasswordHasher } from '../security/password-hasher.js';
import { sealIdentityDeliveryPayload } from '../security/identity-delivery-envelope.js';

type IdentityTransaction = Pick<PrismaService, '$queryRaw' | '$executeRaw'>;

interface IdentityUserRow {
  id: string;
  email: string;
  normalized_email: string;
  display_name: string;
  status: string;
}
interface IdempotencyRow {
  request_hash: string;
  response_reference: string;
}
interface IdentityTokenRow {
  id: string;
  user_id: string;
  email_normalized: string;
  expires_at: Date;
  consumed_at: Date | null;
  revoked_at: Date | null;
  status: string;
  email_verified?: boolean;
  email_matches?: boolean;
}

function digest(value: unknown): string {
  return createHash('sha256').update(JSON.stringify(value) ?? 'null').digest('hex');
}
function tokenDigest(token: string): string {
  return createHash('sha256').update(token, 'utf8').digest('hex');
}
function invitationTtlHours(): number {
  const value = Number(process.env.IDENTITY_INVITATION_TTL_HOURS ?? 72);
  if (!Number.isSafeInteger(value) || value < 1 || value > 168) {
    throw new Error('IDENTITY_INVITATION_TTL_HOURS must be between 1 and 168');
  }
  return value;
}
function passwordResetTtlMinutes(): number {
  const value = Number(process.env.IDENTITY_PASSWORD_RESET_TTL_MINUTES ?? 15);
  if (!Number.isSafeInteger(value) || value < 5 || value > 60) {
    throw new Error('IDENTITY_PASSWORD_RESET_TTL_MINUTES must be between 5 and 60');
  }
  return value;
}
function passwordPolicy(password: string): void {
  if (password.length < 12 || password.length > 128) {
    throw new BadRequestException({ code: 'PASSWORD_POLICY_VIOLATION' });
  }
}

@Injectable()
export class IdentityLifecycleService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
    private readonly passwordHasher: PasswordHasher,
  ) {}

  async bootstrapFirstOwner(input: {
    email: string;
    displayName: string;
    reason: string;
    operationReference: string;
    installationReference: string;
    actorReference: string;
  }) {
    const email = input.email.trim();
    const normalizedEmail = email.toLowerCase();
    const displayName = input.displayName.trim();
    const reason = input.reason.trim();
    const operationReference = input.operationReference.trim();
    const installationReference = input.installationReference.trim();
    const actorReference = input.actorReference.trim();
    const emailParts = email.split('@');
    const emailDomain = emailParts[1] ?? '';
    if (emailParts.length !== 2 || !emailParts[0] || !emailDomain.includes('.')
      || emailDomain.startsWith('.') || emailDomain.endsWith('.') || email.length > 320
      || !displayName || displayName.length > 160 || !reason || reason.length > 240
      || !/^[A-Za-z0-9._:-]{8,160}$/.test(operationReference)
      || !/^[A-Za-z0-9._:-]{2,120}$/.test(installationReference)
      || !/^[A-Za-z0-9._:-]{2,160}$/.test(actorReference)) {
      throw new BadRequestException({ code: 'FIRST_OWNER_BOOTSTRAP_INPUT_INVALID' });
    }
    this.assertEmailDeliveryConfigured();

    const scope = 'identity.first_owner.bootstrap';
    const requestHash = digest({ normalizedEmail, displayName, reason, installationReference });
    return this.prisma.$transaction(async (tx) => {
      await this.lockIdempotency(tx, scope, operationReference);
      const replay = await this.findIdempotency(tx, scope, operationReference, requestHash);
      if (replay) return this.readInvitation(tx, replay.response_reference);

      await tx.$queryRaw<Array<{ locked: number }>>`
        SELECT pg_advisory_xact_lock(hashtextextended('zirocraft:first-owner-bootstrap:v1', 0)) AS locked
      `;
      const previousBootstrap = await tx.$queryRaw<Array<{ id: string }>>`
        SELECT id FROM audit_events
        WHERE actor_type = 'BOOTSTRAP'
          AND action = 'IDENTITY_FIRST_OWNER_BOOTSTRAPPED'
        LIMIT 1
      `;
      if (previousBootstrap[0]) {
        throw new ConflictException({ code: 'FIRST_OWNER_ALREADY_BOOTSTRAPPED' });
      }

      const ownerRoles = await tx.$queryRaw<Array<{ id: string }>>`
        SELECT id FROM roles WHERE code = 'OWNER' AND is_system = true FOR UPDATE
      `;
      const ownerRole = ownerRoles[0];
      if (!ownerRole) throw new ConflictException({ code: 'OWNER_SYSTEM_ROLE_NOT_PROVISIONED' });

      const existingOwners = await tx.$queryRaw<Array<{ user_id: string }>>`
        SELECT ur.user_id
        FROM user_roles ur INNER JOIN roles r ON r.id = ur.role_id
        WHERE r.code = 'OWNER' AND r.is_system = true
        LIMIT 1
      `;
      if (existingOwners[0]) {
        throw new ConflictException({ code: 'FIRST_OWNER_ALREADY_ASSIGNED' });
      }

      const existingUsers = await tx.$queryRaw<Array<{ id: string }>>`
        SELECT id FROM users WHERE normalized_email = ${normalizedEmail} LIMIT 1
      `;
      if (existingUsers[0]) throw new ConflictException({ code: 'IDENTITY_EMAIL_ALREADY_REGISTERED' });

      const users = await tx.$queryRaw<IdentityUserRow[]>`
        INSERT INTO users (email, normalized_email, display_name, password_hash, status, created_at, updated_at)
        VALUES (${email}, ${normalizedEmail}, ${displayName}, '!', 'INVITED', NOW(), NOW())
        RETURNING id, email, normalized_email, display_name, status
      `;
      const user = users[0];
      if (!user) throw new ConflictException({ code: 'FIRST_OWNER_CREATE_FAILED' });

      await tx.$executeRaw`
        INSERT INTO user_roles (user_id, role_id, assigned_by_user_id, created_at)
        VALUES (${user.id}::uuid, ${ownerRole.id}::uuid, NULL, NOW())
      `;
      const invitation = await this.issueInvitation(tx, user, null);
      await this.audit.record(tx, {
        actorType: 'BOOTSTRAP',
        actorReference,
        action: 'IDENTITY_FIRST_OWNER_BOOTSTRAPPED',
        entityType: 'USER',
        entityId: user.id,
        outcome: 'SUCCESS',
        requestId: randomUUID(),
        reason,
        metadata: {
          roleCode: 'OWNER',
          invitationId: invitation.id,
          expiresAt: invitation.expiresAt.toISOString(),
          operationRef: operationReference,
          installationReference,
        },
      });
      await this.saveIdempotency(tx, scope, operationReference, requestHash, invitation.id);
      return {
        id: user.id,
        email: user.email,
        displayName: user.display_name,
        status: user.status,
        invitationExpiresAt: invitation.expiresAt,
      };
    });
  }

  async createInvitation(
    input: { email: string; displayName?: string; reason: string },
    key: string | undefined,
    actorId: string,
    context: AuditRequestContext,
  ) {
    const email = input.email.trim();
    const normalizedEmail = email.toLowerCase();
    const displayName = input.displayName?.trim() || email;
    const reason = input.reason.trim();
    this.assertEmailDeliveryConfigured();
    const idempotencyKey = this.requireIdempotencyKey(key);
    const scope = `identity.user.invite:${actorId}`;
    const requestHash = digest({ email: normalizedEmail, displayName, reason });

    return this.prisma.$transaction(async (tx) => {
      await this.lockIdempotency(tx, scope, idempotencyKey);
      const replay = await this.findIdempotency(tx, scope, idempotencyKey, requestHash);
      if (replay) return this.readInvitation(tx, replay.response_reference);

      const existing = await tx.$queryRaw<IdentityUserRow[]>`
        SELECT id, email, normalized_email, display_name, status
        FROM users WHERE normalized_email = ${normalizedEmail} FOR UPDATE
      `;
      if (existing[0]) {
        throw new ConflictException({ code: 'IDENTITY_EMAIL_ALREADY_REGISTERED' });
      }

      const users = await tx.$queryRaw<IdentityUserRow[]>`
        INSERT INTO users (email, normalized_email, display_name, password_hash, status, created_at, updated_at)
        VALUES (${email}, ${normalizedEmail}, ${displayName}, '!', 'INVITED', NOW(), NOW())
        ON CONFLICT (normalized_email) DO NOTHING
        RETURNING id, email, normalized_email, display_name, status
      `;
      const user = users[0];
      if (!user) throw new ConflictException({ code: 'IDENTITY_INVITATION_CREATE_FAILED' });

      const issued = await this.issueInvitation(tx, user, actorId);
      await this.audit.record(tx, {
        actorType: 'HUMAN',
        actorUserId: actorId,
        action: 'IDENTITY_INVITATION_CREATED',
        entityType: 'USER',
        entityId: user.id,
        outcome: 'SUCCESS',
        requestId: context.requestId,
        sourceIp: context.sourceIp,
        userAgent: context.userAgent,
        reason,
        metadata: { invitationId: issued.id, expiresAt: issued.expiresAt.toISOString() },
      });
      await this.saveIdempotency(tx, scope, idempotencyKey, requestHash, issued.id);
      return { id: user.id, email: user.email, displayName: user.display_name, status: user.status, invitationExpiresAt: issued.expiresAt };
    });
  }

  async resendInvitation(userId: string, reason: string, key: string | undefined, actorId: string, context: AuditRequestContext) {
    this.assertEmailDeliveryConfigured();
    const idempotencyKey = this.requireIdempotencyKey(key);
    const scope = `identity.user.invite.resend:${actorId}`;
    const requestHash = digest({ userId, reason: reason.trim() });
    return this.prisma.$transaction(async (tx) => {
      await this.lockIdempotency(tx, scope, idempotencyKey);
      const replay = await this.findIdempotency(tx, scope, idempotencyKey, requestHash);
      if (replay) return this.readInvitation(tx, replay.response_reference);
      const users = await tx.$queryRaw<IdentityUserRow[]>`
        SELECT id, email, normalized_email, display_name, status
        FROM users WHERE id = ${userId}::uuid FOR UPDATE
      `;
      const user = users[0];
      if (!user) throw new NotFoundException({ code: 'USER_NOT_FOUND' });
      if (user.status !== 'INVITED') throw new ConflictException({ code: 'USER_NOT_INVITABLE' });

      await tx.$executeRaw`
        UPDATE user_invitations SET revoked_at = NOW()
        WHERE user_id = ${userId}::uuid AND consumed_at IS NULL AND revoked_at IS NULL
      `;
      await this.cancelQueuedIdentityEmails(tx, userId, 'IDENTITY_INVITATION_EMAIL');
      const issued = await this.issueInvitation(tx, user, actorId);
      await this.audit.record(tx, {
        actorType: 'HUMAN', actorUserId: actorId,
        action: 'IDENTITY_INVITATION_RESENT', entityType: 'USER', entityId: user.id,
        outcome: 'SUCCESS', requestId: context.requestId, sourceIp: context.sourceIp,
        userAgent: context.userAgent, reason: reason.trim(),
        metadata: { invitationId: issued.id, expiresAt: issued.expiresAt.toISOString() },
      });
      await this.saveIdempotency(tx, scope, idempotencyKey, requestHash, issued.id);
      return { id: user.id, email: user.email, displayName: user.display_name, status: user.status, invitationExpiresAt: issued.expiresAt };
    });
  }

  async revokeInvitation(userId: string, reason: string, key: string | undefined, actorId: string, context: AuditRequestContext) {
    const idempotencyKey = this.requireIdempotencyKey(key);
    const scope = `identity.user.invite.revoke:${actorId}`;
    const requestHash = digest({ userId, reason: reason.trim() });
    return this.prisma.$transaction(async (tx) => {
      await this.lockIdempotency(tx, scope, idempotencyKey);
      const replay = await this.findIdempotency(tx, scope, idempotencyKey, requestHash);
      if (replay) return { id: replay.response_reference, revoked: true };
      const users = await tx.$queryRaw<IdentityUserRow[]>`
        SELECT id, email, normalized_email, display_name, status
        FROM users WHERE id = ${userId}::uuid FOR UPDATE
      `;
      const user = users[0];
      if (!user) throw new NotFoundException({ code: 'USER_NOT_FOUND' });
      if (user.status !== 'INVITED') throw new ConflictException({ code: 'USER_NOT_INVITABLE' });
      await tx.$executeRaw`
        UPDATE user_invitations SET revoked_at = NOW()
        WHERE user_id = ${userId}::uuid AND consumed_at IS NULL AND revoked_at IS NULL
      `;
      await this.cancelQueuedIdentityEmails(tx, userId, 'IDENTITY_INVITATION_EMAIL');
      await this.audit.record(tx, {
        actorType: 'HUMAN', actorUserId: actorId,
        action: 'IDENTITY_INVITATION_REVOKED', entityType: 'USER', entityId: user.id,
        outcome: 'SUCCESS', requestId: context.requestId, sourceIp: context.sourceIp,
        userAgent: context.userAgent, reason: reason.trim(),
      });
      await this.saveIdempotency(tx, scope, idempotencyKey, requestHash, user.id);
      return { id: user.id, revoked: true };
    });
  }

  async acceptInvitation(token: string, password: string, context: AuditRequestContext): Promise<{ accepted: true }> {
    passwordPolicy(password);
    const passwordHash = await this.passwordHasher.hash(password);
    const hash = tokenDigest(token);
    try {
      return await this.prisma.$transaction(async (tx) => {
      const references = await tx.$queryRaw<Array<{ user_id: string }>>`
        SELECT user_id FROM user_invitations WHERE token_hash = ${hash} LIMIT 1
      `;
      const userId = references[0]?.user_id;
      if (!userId) throw new UnauthorizedException({ code: 'INVITATION_INVALID_OR_EXPIRED' });
      const accounts = await tx.$queryRaw<Array<{ id: string; status: string }>>`
        SELECT id, status FROM users WHERE id = ${userId}::uuid FOR UPDATE
      `;
      if (!accounts[0] || accounts[0].status !== 'INVITED') {
        throw new UnauthorizedException({ code: 'INVITATION_INVALID_OR_EXPIRED' });
      }
      const tokens = await tx.$queryRaw<IdentityTokenRow[]>`
        SELECT i.id, i.user_id, i.email_normalized, i.expires_at, i.consumed_at, i.revoked_at,
          u.status, (u.email_verified_at IS NOT NULL) AS email_verified,
          (u.normalized_email = i.email_normalized) AS email_matches
        FROM user_invitations i INNER JOIN users u ON u.id = i.user_id
        WHERE i.token_hash = ${hash} AND i.user_id = ${userId}::uuid
        FOR UPDATE OF i
      `;
      const invitation = tokens[0];
      if (!invitation || invitation.status !== 'INVITED' || invitation.email_matches !== true ||
          invitation.consumed_at || invitation.revoked_at || invitation.expires_at <= new Date()) {
        throw new UnauthorizedException({ code: 'INVITATION_INVALID_OR_EXPIRED' });
      }
      const updatedUsers = await tx.$executeRaw`
        UPDATE users SET password_hash = ${passwordHash}, status = 'ACTIVE',
          email_verified_at = NOW(), updated_at = NOW()
        WHERE id = ${invitation.user_id}::uuid AND status = 'INVITED'
      `;
      if (updatedUsers !== 1) throw new ConflictException({ code: 'INVITATION_ACCEPTANCE_CONFLICT' });
      const consumedTokens = await tx.$executeRaw`
        UPDATE user_invitations SET consumed_at = NOW()
        WHERE id = ${invitation.id}::uuid AND consumed_at IS NULL AND revoked_at IS NULL
      `;
      if (consumedTokens !== 1) throw new ConflictException({ code: 'INVITATION_ACCEPTANCE_CONFLICT' });
      await this.audit.record(tx, {
        actorType: 'SYSTEM_WORKER', actorUserId: null, actorReference: 'identity.invitation-acceptance',
        action: 'IDENTITY_INVITATION_ACCEPTED', entityType: 'USER', entityId: invitation.user_id,
        outcome: 'SUCCESS', requestId: context.requestId, sourceIp: context.sourceIp, userAgent: context.userAgent,
        metadata: { invitationId: invitation.id },
      });
        return { accepted: true };
      });
    } catch (error) {
      if (error instanceof UnauthorizedException) {
        await this.audit.record(this.prisma, {
          actorType: 'SYSTEM_WORKER', actorUserId: null, actorReference: 'identity.invitation-acceptance',
          action: 'IDENTITY_INVITATION_ACCEPT_DENIED', entityType: 'AUTHENTICATION_ATTEMPT', entityId: randomUUID(),
          outcome: 'DENIED', requestId: context.requestId, sourceIp: context.sourceIp, userAgent: context.userAgent,
          reason: 'INVALID_OR_EXPIRED_INVITATION_TOKEN',
        });
      }
      throw error;
    }
  }

  async requestPasswordReset(emailInput: string, context: AuditRequestContext): Promise<{ accepted: true }> {
    const startedAt = performance.now();
    const normalizedEmail = emailInput.trim().toLowerCase();
    const scopeDigest = createHmac('sha256', this.rateLimitKey()).update(normalizedEmail).digest('hex');
    const candidateToken = randomBytes(32).toString('base64url');
    this.assertEmailDeliveryConfigured();
    const candidateHash = tokenDigest(candidateToken);
    const expiresAt = new Date(Date.now() + passwordResetTtlMinutes() * 60 * 1000);
    // Validate delivery encryption before account lookup so missing secrets cannot reveal account existence.
    sealIdentityDeliveryPayload({
      recipient: normalizedEmail,
      template: 'PASSWORD_RESET',
      token: candidateToken,
      expiresAt: expiresAt.toISOString(),
    });

    await this.prisma.$transaction(async (tx) => {
      const users = await tx.$queryRaw<IdentityUserRow[]>`
        SELECT id, email, normalized_email, display_name, status
        FROM users WHERE normalized_email = ${normalizedEmail}
          AND status = 'ACTIVE' AND email_verified_at IS NOT NULL
        FOR UPDATE
      `;
      const user = users[0];
      if (user) {
        await tx.$executeRaw`
          UPDATE password_reset_tokens SET revoked_at = NOW()
          WHERE user_id = ${user.id}::uuid AND consumed_at IS NULL AND revoked_at IS NULL
        `;
        await this.cancelQueuedIdentityEmails(tx, user.id, 'IDENTITY_PASSWORD_RESET_EMAIL');
        await tx.$executeRaw`
          INSERT INTO password_reset_tokens (user_id, email_normalized, token_hash, expires_at)
          VALUES (${user.id}::uuid, ${normalizedEmail}, ${candidateHash}, ${expiresAt})
        `;
        await this.enqueueIdentityEmail(tx, user.id, user.email, 'PASSWORD_RESET', candidateToken, expiresAt);
      }
      await this.audit.record(tx, {
        actorType: 'SYSTEM_WORKER', actorUserId: null, actorReference: 'identity.password-reset-request',
        action: 'PASSWORD_RESET_REQUESTED', entityType: 'AUTHENTICATION_ATTEMPT', entityId: randomUUID(),
        outcome: 'SUCCESS', requestId: context.requestId, sourceIp: context.sourceIp, userAgent: context.userAgent,
        metadata: { subjectScopeDigest: scopeDigest },
      });
    });
    const elapsed = performance.now() - startedAt;
    if (elapsed < 250) await new Promise((resolve) => setTimeout(resolve, 250 - elapsed));
    return { accepted: true };
  }

  async confirmPasswordReset(token: string, newPassword: string, context: AuditRequestContext): Promise<{ reset: true }> {
    passwordPolicy(newPassword);
    const passwordHash = await this.passwordHasher.hash(newPassword);
    const hash = tokenDigest(token);
    try {
      return await this.prisma.$transaction(async (tx) => {
      const references = await tx.$queryRaw<Array<{ user_id: string }>>`
        SELECT user_id FROM password_reset_tokens WHERE token_hash = ${hash} LIMIT 1
      `;
      const userId = references[0]?.user_id;
      if (!userId) throw new UnauthorizedException({ code: 'PASSWORD_RESET_INVALID_OR_EXPIRED' });
      const accounts = await tx.$queryRaw<Array<{ id: string; status: string; email_verified_at: Date | null }>>`
        SELECT id, status, email_verified_at FROM users WHERE id = ${userId}::uuid FOR UPDATE
      `;
      if (!accounts[0] || accounts[0].status !== 'ACTIVE' || !accounts[0].email_verified_at) {
        throw new UnauthorizedException({ code: 'PASSWORD_RESET_INVALID_OR_EXPIRED' });
      }
      const tokens = await tx.$queryRaw<IdentityTokenRow[]>`
        SELECT p.id, p.user_id, p.email_normalized, p.expires_at, p.consumed_at, p.revoked_at,
          u.status, (u.email_verified_at IS NOT NULL) AS email_verified,
          (u.normalized_email = p.email_normalized) AS email_matches
        FROM password_reset_tokens p INNER JOIN users u ON u.id = p.user_id
        WHERE p.token_hash = ${hash} AND p.user_id = ${userId}::uuid
        FOR UPDATE OF p
      `;
      const reset = tokens[0];
      if (!reset || reset.status !== 'ACTIVE' || reset.email_verified !== true ||
          reset.email_matches !== true || reset.consumed_at || reset.revoked_at || reset.expires_at <= new Date()) {
        throw new UnauthorizedException({ code: 'PASSWORD_RESET_INVALID_OR_EXPIRED' });
      }
      const updatedUsers = await tx.$executeRaw`
        UPDATE users SET password_hash = ${passwordHash}, updated_at = NOW()
        WHERE id = ${reset.user_id}::uuid AND status = 'ACTIVE' AND email_verified_at IS NOT NULL
      `;
      if (updatedUsers !== 1) throw new ConflictException({ code: 'PASSWORD_RESET_CONFLICT' });
      const consumedTokens = await tx.$executeRaw`
        UPDATE password_reset_tokens SET consumed_at = NOW()
        WHERE id = ${reset.id}::uuid AND consumed_at IS NULL AND revoked_at IS NULL
      `;
      if (consumedTokens !== 1) throw new ConflictException({ code: 'PASSWORD_RESET_CONFLICT' });
      await tx.$executeRaw`
        UPDATE password_reset_tokens SET revoked_at = NOW()
        WHERE user_id = ${reset.user_id}::uuid AND id <> ${reset.id}::uuid
          AND consumed_at IS NULL AND revoked_at IS NULL
      `;
      await tx.$executeRaw`
        UPDATE sessions SET revoked_at = NOW()
        WHERE user_id = ${reset.user_id}::uuid AND revoked_at IS NULL
      `;
      await this.audit.record(tx, {
        actorType: 'SYSTEM_WORKER', actorUserId: null, actorReference: 'identity.password-reset-confirmation',
        action: 'PASSWORD_RESET_COMPLETED', entityType: 'USER', entityId: reset.user_id,
        outcome: 'SUCCESS', requestId: context.requestId, sourceIp: context.sourceIp, userAgent: context.userAgent,
        metadata: { resetTokenId: reset.id, sessionsRevoked: true },
      });
      return { reset: true };
      });
    } catch (error) {
      if (error instanceof UnauthorizedException) {
        await this.audit.record(this.prisma, {
          actorType: 'SYSTEM_WORKER', actorUserId: null, actorReference: 'identity.password-reset-confirmation',
          action: 'PASSWORD_RESET_DENIED', entityType: 'AUTHENTICATION_ATTEMPT', entityId: randomUUID(),
          outcome: 'DENIED', requestId: context.requestId, sourceIp: context.sourceIp, userAgent: context.userAgent,
          reason: 'INVALID_OR_EXPIRED_RESET_TOKEN',
        });
      }
      throw error;
    }
  }

  private async cancelQueuedIdentityEmails(
    tx: IdentityTransaction,
    userId: string,
    eventType: 'IDENTITY_INVITATION_EMAIL' | 'IDENTITY_PASSWORD_RESET_EMAIL',
  ): Promise<void> {
    const rows = await tx.$queryRaw<Array<{ id: string }>>`
      UPDATE outbox_messages SET status = 'CANCELLED',
        lease_owner = NULL, lease_until = NULL
      WHERE aggregate_id = ${userId}::uuid AND event_type = ${eventType}
        AND status IN ('PENDING', 'RETRY_WAIT')
      RETURNING id
    `;
    for (const row of rows) {
      await tx.$executeRaw`
        UPDATE notification_deliveries SET status = 'CANCELLED', updated_at = NOW()
        WHERE outbox_message_id = ${row.id}::uuid AND status IN ('PENDING', 'RETRY_WAIT')
      `;
    }
  }

  private async issueInvitation(tx: IdentityTransaction, user: IdentityUserRow, actorId: string | null) {
    const token = randomBytes(32).toString('base64url');
    const expiresAt = new Date(Date.now() + invitationTtlHours() * 60 * 60 * 1000);
    const rows = await tx.$queryRaw<Array<{ id: string }>>`
      INSERT INTO user_invitations (user_id, email_normalized, token_hash, expires_at, created_by_user_id)
      VALUES (${user.id}::uuid, ${user.normalized_email}, ${tokenDigest(token)}, ${expiresAt}, ${actorId}::uuid)
      RETURNING id
    `;
    const invitationId = rows[0]?.id as string | undefined;
    if (!invitationId) throw new ConflictException({ code: 'INVITATION_CREATE_FAILED' });
    await this.enqueueIdentityEmail(tx, user.id, user.email, 'IDENTITY_INVITATION', token, expiresAt);
    return { id: invitationId, expiresAt };
  }

  private async enqueueIdentityEmail(tx: IdentityTransaction, userId: string, email: string, template: 'IDENTITY_INVITATION' | 'PASSWORD_RESET', token: string, expiresAt: Date) {
    const envelope = sealIdentityDeliveryPayload({ recipient: email, template, token, expiresAt: expiresAt.toISOString() });
    const outboxId = randomUUID();
    const eventType = template === 'IDENTITY_INVITATION' ? 'IDENTITY_INVITATION_EMAIL' : 'IDENTITY_PASSWORD_RESET_EMAIL';
    await tx.$executeRaw`
      INSERT INTO outbox_messages (
        id, deduplication_key, event_type, event_version, aggregate_type, aggregate_id,
        payload, status, available_at, created_at
      ) VALUES (
        ${outboxId}::uuid, ${`identity-delivery:${outboxId}`}, ${eventType}, 1, 'USER', ${userId}::uuid,
        ${JSON.stringify(envelope)}::jsonb, 'PENDING', NOW(), NOW()
      )
    `;
    await tx.$executeRaw`
      INSERT INTO notification_deliveries (
        outbox_message_id, recipient, recipient_normalized, channel, status, created_at, updated_at
      ) VALUES (
        ${outboxId}::uuid, ${email}, ${email.toLowerCase()}, 'EMAIL', 'PENDING', NOW(), NOW()
      )
    `;
  }

  private assertEmailDeliveryConfigured(): void {
    if (process.env.NODE_ENV !== 'production') return;
    const url = process.env.IDENTITY_EMAIL_DELIVERY_URL?.trim();
    const apiKey = process.env.IDENTITY_EMAIL_DELIVERY_API_KEY?.trim();
    if (!url || !apiKey) {
      throw new Error('Identity email delivery URL and API key must be configured in production');
    }
  }

  private requireIdempotencyKey(key: string | undefined): string {
    const value = key?.trim();
    if (!value || value.length > 200) throw new BadRequestException({ code: 'IDEMPOTENCY_KEY_REQUIRED' });
    return value;
  }
  private rateLimitKey(): Buffer {
    const encoded = process.env.RATE_LIMIT_HMAC_KEY;
    if (!encoded) throw new Error('RATE_LIMIT_HMAC_KEY must be configured');
    const key = Buffer.from(encoded, 'base64');
    if (key.length !== 32) throw new Error('RATE_LIMIT_HMAC_KEY must be a base64-encoded 32-byte key');
    return key;
  }
  private async lockIdempotency(tx: IdentityTransaction, scope: string, key: string): Promise<void> {
    await tx.$queryRaw<Array<{ locked: number }>>`
      WITH lock AS MATERIALIZED (
        SELECT pg_advisory_xact_lock(hashtextextended(${scope + ':' + key}, 0))
      )
      SELECT 1::int AS locked FROM lock
    `;
  }
  private async findIdempotency(tx: IdentityTransaction, scope: string, key: string, requestHash: string): Promise<IdempotencyRow | null> {
    const rows = await tx.$queryRaw<IdempotencyRow[]>`
      SELECT request_hash, response_reference FROM idempotency_records
      WHERE scope = ${scope} AND idempotency_key = ${key} AND (expires_at IS NULL OR expires_at > NOW())
      FOR UPDATE
    `;
    if (!rows[0]) return null;
    if (rows[0].request_hash !== requestHash) {
      throw new ConflictException({ code: 'IDEMPOTENCY_KEY_REUSED_WITH_DIFFERENT_REQUEST' });
    }
    return rows[0];
  }
  private async saveIdempotency(tx: IdentityTransaction, scope: string, key: string, requestHash: string, reference: string): Promise<void> {
    await tx.$executeRaw`
      INSERT INTO idempotency_records (scope, idempotency_key, request_hash, response_reference)
      VALUES (${scope}, ${key}, ${requestHash}, ${reference}::uuid)
    `;
  }

  private async readInvitation(tx: IdentityTransaction, invitationId: string) {
    const rows = await tx.$queryRaw<Array<IdentityUserRow & { expires_at: Date }>>`
      SELECT u.id, u.email, u.normalized_email, u.display_name, u.status, i.expires_at
      FROM user_invitations i INNER JOIN users u ON u.id = i.user_id
      WHERE i.id = ${invitationId}::uuid
    `;
    const invitation = rows[0];
    if (!invitation) throw new ConflictException({ code: 'IDEMPOTENCY_REFERENCE_MISSING' });
    return {
      id: invitation.id,
      email: invitation.email,
      displayName: invitation.display_name,
      status: invitation.status,
      invitationExpiresAt: invitation.expires_at,
    };
  }

}
