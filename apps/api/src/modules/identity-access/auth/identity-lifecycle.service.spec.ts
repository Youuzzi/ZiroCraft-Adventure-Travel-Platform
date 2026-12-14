import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ConflictException } from '@nestjs/common';
import { IdentityLifecycleService } from './identity-lifecycle.service.js';

describe('IdentityLifecycleService first Owner bootstrap', () => {
  const tx = { $queryRaw: vi.fn(), $executeRaw: vi.fn() };
  const prisma = { $transaction: vi.fn() };
  const audit = { record: vi.fn() };
  let service: IdentityLifecycleService;

  beforeEach(() => {
    vi.resetAllMocks();
    prisma.$transaction.mockImplementation(async (callback: (client: typeof tx) => Promise<unknown>) => callback(tx));
    tx.$executeRaw.mockResolvedValue(1);
    audit.record.mockResolvedValue(undefined);
    service = new IdentityLifecycleService(prisma as never, audit as never, {} as never);
    vi.stubEnv('NODE_ENV', 'test');
    vi.stubEnv('IDENTITY_DELIVERY_ENCRYPTION_KEY_V1', Buffer.alloc(32, 7).toString('base64'));
    vi.stubEnv('IDENTITY_DELIVERY_ACTIVE_KEY_VERSION', 'v1');
  });

  afterEach(() => vi.unstubAllEnvs());

  it('creates exactly one invited Owner, fixed role grant, invitation and BOOTSTRAP audit atomically', async () => {
    tx.$queryRaw
      .mockResolvedValueOnce([{ locked: 1 }])
      .mockResolvedValueOnce([])
      .mockResolvedValueOnce([{ id: 'owner-role-id' }])
      .mockResolvedValueOnce([])
      .mockResolvedValueOnce([])
      .mockResolvedValueOnce([{
        id: 'owner-user-id',
        email: 'owner@example.test',
        normalized_email: 'owner@example.test',
        display_name: 'NUN Owner',
        status: 'INVITED',
      }])
      .mockResolvedValueOnce([{ id: 'invitation-id' }]);

    const result = await service.bootstrapFirstOwner({
      email: 'owner@example.test',
      displayName: 'NUN Owner',
      reason: 'Bootstrap pemilik instalasi NUN ADVENTURE.',
    });

    expect(result).toMatchObject({ id: 'owner-user-id', status: 'INVITED' });
    expect(prisma.$transaction).toHaveBeenCalledOnce();
    expect(tx.$executeRaw).toHaveBeenCalledTimes(3);
    expect(audit.record).toHaveBeenCalledWith(tx, expect.objectContaining({
      actorType: 'BOOTSTRAP',
      actorReference: 'identity.first-owner-bootstrap',
      action: 'IDENTITY_FIRST_OWNER_BOOTSTRAPPED',
      entityType: 'USER',
      entityId: 'owner-user-id',
      outcome: 'SUCCESS',
    }));
  });

  it('refuses a second bootstrap after the immutable bootstrap audit marker exists', async () => {
    tx.$queryRaw
      .mockResolvedValueOnce([{ locked: 1 }])
      .mockResolvedValueOnce([{ id: 'previous-bootstrap-event' }]);

    await expect(service.bootstrapFirstOwner({
      email: 'another@example.test',
      displayName: 'Another Owner',
      reason: 'Percobaan bootstrap kedua.',
    })).rejects.toBeInstanceOf(ConflictException);
    expect(tx.$executeRaw).not.toHaveBeenCalled();
    expect(audit.record).not.toHaveBeenCalled();
  });

  it('refuses to bootstrap when an Owner role assignment already exists', async () => {
    tx.$queryRaw
      .mockResolvedValueOnce([{ locked: 1 }])
      .mockResolvedValueOnce([])
      .mockResolvedValueOnce([{ id: 'owner-role-id' }])
      .mockResolvedValueOnce([{ user_id: 'existing-owner-id' }]);

    await expect(service.bootstrapFirstOwner({
      email: 'another@example.test',
      displayName: 'Another Owner',
      reason: 'Owner sudah tersedia.',
    })).rejects.toBeInstanceOf(ConflictException);
    expect(tx.$executeRaw).not.toHaveBeenCalled();
    expect(audit.record).not.toHaveBeenCalled();
  });
});
