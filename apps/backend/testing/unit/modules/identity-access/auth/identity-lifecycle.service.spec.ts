import { createHash } from 'node:crypto';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ConflictException } from '@nestjs/common';
import { ForbiddenException, UnauthorizedException } from '@nestjs/common';
import { AuditService } from '../../../../../src/modules/identity-access/audit/audit.service.js';
import {
  IdentityLifecycleService,
  isAdminDelegatablePermissionCode,
} from '../../../../../src/modules/identity-access/auth/identity-lifecycle.service.js';
import type { AuthenticatedUser } from '../../../../../src/modules/identity-access/auth/types.js';
import { PasswordHasher } from '../../../../../src/modules/identity-access/security/password-hasher.js';

describe('IdentityLifecycleService first Owner bootstrap', () => {
  const tx = { $queryRaw: vi.fn(), $executeRaw: vi.fn() };
  const prisma = { $transaction: vi.fn() };
  const audit = { record: vi.fn() };
  let service: IdentityLifecycleService;

  const input = {
    email: 'owner@example.test',
    displayName: 'NUN Owner',
    reason: 'Bootstrap pemilik instalasi NUN ADVENTURE.',
    operationReference: 'nun-owner-bootstrap-2026-01',
    installationReference: 'nun-adventure-prod',
    actorReference: 'zirocraft-deployment-2026-12',
  };

  beforeEach(() => {
    vi.resetAllMocks();
    prisma.$transaction.mockImplementation(
      async (callback: (client: typeof tx) => Promise<unknown>) => callback(tx),
    );
    tx.$executeRaw.mockResolvedValue(1);
    audit.record.mockResolvedValue(undefined);
    service = new IdentityLifecycleService(prisma as never, audit as never, {} as never);
    vi.stubEnv('NODE_ENV', 'test');
    vi.stubEnv('IDENTITY_DELIVERY_ENCRYPTION_KEY_V1', Buffer.alloc(32, 7).toString('base64'));
    vi.stubEnv('IDENTITY_DELIVERY_ACTIVE_KEY_VERSION', 'v1');
  });

  afterEach(() => vi.unstubAllEnvs());

  it('creates one invited Owner, fixed role grant, invitation and BOOTSTRAP audit atomically', async () => {
    tx.$queryRaw
      .mockResolvedValueOnce([{ locked: 1 }])
      .mockResolvedValueOnce([])
      .mockResolvedValueOnce([{ locked: 1 }])
      .mockResolvedValueOnce([])
      .mockResolvedValueOnce([{ id: 'owner-role-id' }])
      .mockResolvedValueOnce([])
      .mockResolvedValueOnce([])
      .mockResolvedValueOnce([
        {
          id: 'owner-user-id',
          email: input.email,
          normalized_email: input.email,
          display_name: input.displayName,
          status: 'INVITED',
        },
      ])
      .mockResolvedValueOnce([{ id: 'invitation-id' }]);

    const result = await service.bootstrapFirstOwner(input);

    expect(result).toMatchObject({ id: 'owner-user-id', status: 'INVITED' });
    expect(prisma.$transaction).toHaveBeenCalledOnce();
    expect(tx.$executeRaw).toHaveBeenCalledTimes(4);
    expect(audit.record).toHaveBeenCalledWith(
      tx,
      expect.objectContaining({
        actorType: 'BOOTSTRAP',
        actorReference: input.actorReference,
        action: 'IDENTITY_FIRST_OWNER_BOOTSTRAPPED',
        entityType: 'USER',
        entityId: 'owner-user-id',
        outcome: 'SUCCESS',
      }),
    );
  });

  it('replays the same operation reference and payload without creating another Owner', async () => {
    const requestHash = createHash('sha256')
      .update(
        JSON.stringify({
          normalizedEmail: input.email,
          displayName: input.displayName,
          reason: input.reason,
          installationReference: input.installationReference,
        }),
      )
      .digest('hex');
    tx.$queryRaw
      .mockResolvedValueOnce([{ locked: 1 }])
      .mockResolvedValueOnce([{ request_hash: requestHash, response_reference: 'invitation-id' }])
      .mockResolvedValueOnce([
        {
          id: 'owner-user-id',
          email: input.email,
          normalized_email: input.email,
          display_name: input.displayName,
          status: 'INVITED',
          expires_at: new Date('2026-12-17T00:00:00.000Z'),
        },
      ]);

    const result = await service.bootstrapFirstOwner(input);

    expect(result).toMatchObject({ id: 'owner-user-id', status: 'INVITED' });
    expect(tx.$executeRaw).not.toHaveBeenCalled();
    expect(audit.record).not.toHaveBeenCalled();
  });

  it('refuses a different operation after an Owner bootstrap has completed', async () => {
    tx.$queryRaw
      .mockResolvedValueOnce([{ locked: 1 }])
      .mockResolvedValueOnce([])
      .mockResolvedValueOnce([{ locked: 1 }])
      .mockResolvedValueOnce([{ id: 'previous-bootstrap-event' }]);

    await expect(
      service.bootstrapFirstOwner({
        ...input,
        operationReference: 'nun-owner-bootstrap-2026-02',
      }),
    ).rejects.toBeInstanceOf(ConflictException);
    expect(tx.$executeRaw).not.toHaveBeenCalled();
    expect(audit.record).not.toHaveBeenCalled();
  });

  it('refuses to bootstrap when an Owner role assignment already exists', async () => {
    tx.$queryRaw
      .mockResolvedValueOnce([{ locked: 1 }])
      .mockResolvedValueOnce([])
      .mockResolvedValueOnce([{ locked: 1 }])
      .mockResolvedValueOnce([])
      .mockResolvedValueOnce([{ id: 'owner-role-id' }])
      .mockResolvedValueOnce([{ user_id: 'existing-owner-id' }]);

    await expect(service.bootstrapFirstOwner(input)).rejects.toBeInstanceOf(ConflictException);
    expect(tx.$executeRaw).not.toHaveBeenCalled();
    expect(audit.record).not.toHaveBeenCalled();
  });
});

describe('IdentityLifecycleService.changePassword', () => {
  const transaction = { $queryRaw: vi.fn(), $executeRaw: vi.fn() };
  const prisma = {
    $transaction: vi.fn(async (callback: (tx: typeof transaction) => unknown) =>
      callback(transaction),
    ),
  };
  const hasher = { verify: vi.fn(), hash: vi.fn() };
  const user: AuthenticatedUser = {
    sessionId: 'session-id',
    userId: 'b4c31151-31ac-4d74-aea8-22e254d2d0fa',
    email: 'staff@example.test',
    displayName: 'Staff',
    permissions: [],
    isOwner: false,
    mfaEnabled: false,
  };
  const context = {
    requestId: 'password-change-request',
    sourceIp: '127.0.0.1',
    userAgent: 'identity-lifecycle-unit-test',
  };
  const originalRateLimitKey = process.env.RATE_LIMIT_HMAC_KEY;
  let service: IdentityLifecycleService;

  beforeEach(() => {
    transaction.$queryRaw.mockReset();
    transaction.$executeRaw.mockReset();
    hasher.verify.mockReset();
    hasher.hash.mockReset();
    process.env.RATE_LIMIT_HMAC_KEY = Buffer.alloc(32, 17).toString('base64');
    service = new IdentityLifecycleService(
      prisma as never,
      new AuditService(),
      hasher as unknown as PasswordHasher,
    );
  });

  afterEach(() => {
    if (originalRateLimitKey === undefined) delete process.env.RATE_LIMIT_HMAC_KEY;
    else process.env.RATE_LIMIT_HMAC_KEY = originalRateLimitKey;
  });

  it('changes the password, revokes sessions, stores an idempotency record, and audits without password data', async () => {
    transaction.$queryRaw
      .mockResolvedValueOnce([])
      .mockResolvedValueOnce([])
      .mockResolvedValueOnce([
        { id: user.userId, password_hash: 'existing-hash', status: 'ACTIVE', mfa_enabled: false },
      ]);
    transaction.$executeRaw.mockResolvedValue(1);
    hasher.verify.mockResolvedValue(true);
    hasher.hash.mockResolvedValue('replacement-hash');

    await expect(
      service.changePassword(user, 'old-password', 'replacement-password', 'change-key', context),
    ).resolves.toEqual({ changed: true });

    expect(hasher.verify).toHaveBeenCalledWith('old-password', 'existing-hash');
    expect(hasher.hash).toHaveBeenCalledWith('replacement-password');
    expect(transaction.$executeRaw).toHaveBeenCalledTimes(5);
    const auditCall = transaction.$executeRaw.mock.calls.find((call) =>
      call.includes('PASSWORD_CHANGED'),
    );
    expect(auditCall).toBeDefined();
    expect(JSON.stringify(auditCall)).not.toContain('old-password');
    expect(JSON.stringify(auditCall)).not.toContain('replacement-password');
  });

  it('rejects an incorrect current password without updating sessions or credentials', async () => {
    transaction.$queryRaw
      .mockResolvedValueOnce([])
      .mockResolvedValueOnce([])
      .mockResolvedValueOnce([
        { id: user.userId, password_hash: 'existing-hash', status: 'ACTIVE', mfa_enabled: false },
      ]);
    hasher.verify.mockResolvedValue(false);

    await expect(
      service.changePassword(user, 'wrong-password', 'replacement-password', 'wrong-key', context),
    ).rejects.toBeInstanceOf(UnauthorizedException);
    expect(transaction.$executeRaw).not.toHaveBeenCalled();
    expect(hasher.hash).not.toHaveBeenCalled();
  });

  it('requires recent TOTP step-up when MFA is active', async () => {
    transaction.$queryRaw
      .mockResolvedValueOnce([])
      .mockResolvedValueOnce([])
      .mockResolvedValueOnce([
        { id: user.userId, password_hash: 'existing-hash', status: 'ACTIVE', mfa_enabled: true },
      ]);

    await expect(
      service.changePassword(
        {
          ...user,
          mfaEnabled: true,
          mfaMethod: 'TOTP',
          mfaVerifiedAt: new Date(Date.now() - 301_000).toISOString(),
        },
        'old-password',
        'replacement-password',
        'mfa-key',
        context,
      ),
    ).rejects.toBeInstanceOf(ForbiddenException);
    expect(transaction.$executeRaw).not.toHaveBeenCalled();
    expect(hasher.verify).not.toHaveBeenCalled();
  });

  it('rejects an idempotency key reused for a different secret request fingerprint', async () => {
    transaction.$queryRaw
      .mockResolvedValueOnce([])
      .mockResolvedValueOnce([
        { request_hash: 'another-request', response_reference: user.userId },
      ]);

    await expect(
      service.changePassword(user, 'old-password', 'replacement-password', 'reused-key', context),
    ).rejects.toMatchObject({
      response: { code: 'IDEMPOTENCY_KEY_REUSED_WITH_DIFFERENT_REQUEST' },
    });
    expect(transaction.$executeRaw).not.toHaveBeenCalled();
  });
});

describe('Admin permission delegation policy', () => {
  it('allows operational permissions and the approved Finance read/export surface', () => {
    for (const code of [
      'booking.read',
      'departure.manage',
      'finance.read',
      'finance.report.read',
      'finance.report.export',
      'finance.report.download',
    ]) {
      expect(isAdminDelegatablePermissionCode(code)).toBe(true);
    }
    expect(isAdminDelegatablePermissionCode('identity.user.manage')).toBe(true);
    expect(isAdminDelegatablePermissionCode('identity.session.revoke')).toBe(true);
  });

  it('denies Finance workspace write and source-record permissions', () => {
    for (const code of [
      'finance.expense.read',
      'finance.expense.create',
      'finance.expense.void',
      'finance.expense.category.manage',
      'finance.adjustment.create',
      'finance.reconciliation.create',
      'finance.reconciliation.reverse',
      'finance.report.export.delete',
    ]) {
      expect(isAdminDelegatablePermissionCode(code)).toBe(false);
    }
  });

  it('denies the Owner-only WhatsApp integration permission', () => {
    expect(isAdminDelegatablePermissionCode('notification.integration.manage')).toBe(false);
  });

  it('denies identity, backup, malformed, and unknown Finance permissions', () => {
    for (const code of [
      'identity.permission.manage',
      'identity.user.invite',
      'identity.role.manage',
      'system.backup.restore',
      'finance.future.superpower',
      'Bad Code',
    ]) {
      expect(isAdminDelegatablePermissionCode(code)).toBe(false);
    }
  });
});
