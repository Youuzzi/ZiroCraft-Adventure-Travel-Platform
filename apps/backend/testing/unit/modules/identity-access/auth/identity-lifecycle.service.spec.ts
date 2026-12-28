import { createHash } from 'node:crypto';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ConflictException } from '@nestjs/common';
import {
  IdentityLifecycleService,
  isAdminDelegatablePermissionCode,
} from '../../../../../src/modules/identity-access/auth/identity-lifecycle.service.js';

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
      'system.backup.restore',
      'finance.future.superpower',
      'Bad Code',
    ]) {
      expect(isAdminDelegatablePermissionCode(code)).toBe(false);
    }
  });
});
