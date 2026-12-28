import { createHash } from 'node:crypto';
import { ConflictException } from '@nestjs/common';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { PrismaService } from '@zirocraft/database';
import type { AuditService } from '../../../../../src/modules/identity-access/audit/audit.service.js';
import { CrewProfilesService } from '../../../../../src/modules/operations/crew-profiles/crew-profiles.service.js';

const profileId = '22222222-2222-4222-8222-222222222222';
const actorId = '33333333-3333-4333-8333-333333333333';
const ctx = { requestId: '55555555-5555-4555-8555-555555555555' };

function setup(handler: (sql: string) => unknown[]) {
  const query = vi.fn(async (sql: string) => handler(sql));
  const execute = vi.fn(async () => 1);
  const tx = { $queryRawUnsafe: query, $executeRawUnsafe: execute };
  const prisma = {
    $transaction: vi.fn(async (fn: (client: typeof tx) => unknown) => fn(tx)),
    $queryRawUnsafe: query,
  } as unknown as PrismaService;
  const audit = { record: vi.fn(async () => undefined) } as unknown as AuditService;
  return { service: new CrewProfilesService(prisma, audit), prisma, audit, query, execute };
}

describe('CrewProfilesService', () => {
  beforeEach(() => vi.clearAllMocks());

  it('blocks deactivation while the CrewProfile is present on a Departure roster', async () => {
    const { service, execute, audit } = setup((sql) => {
      if (sql.includes('INSERT INTO idempotency_records')) return [{ id: 'idem' }];
      if (sql.includes('FROM crew_profiles')) {
        return [
          { id: profileId, full_name: 'Crew', public_bio: null, status: 'ACTIVE', version: 1 },
        ];
      }
      if (sql.includes('FROM departure_crew_roster_entries')) return [{ count: 1n }];
      throw new Error(`Unexpected SQL: ${sql}`);
    });

    await expect(
      service.deactivate(profileId, 'No longer available', 'deactivate-key', actorId, ctx),
    ).rejects.toBeInstanceOf(ConflictException);

    expect(execute).not.toHaveBeenCalled();
    expect(audit.record).not.toHaveBeenCalled();
  });

  it('deactivates under the profile lock and audits the reason atomically when no roster row exists', async () => {
    const { service, execute, audit } = setup((sql) => {
      if (sql.includes('INSERT INTO idempotency_records')) return [{ id: 'idem' }];
      if (sql.includes('FROM crew_profiles')) {
        return [
          { id: profileId, full_name: 'Crew', public_bio: null, status: 'ACTIVE', version: 3 },
        ];
      }
      if (sql.includes('FROM departure_crew_roster_entries')) return [{ count: 0n }];
      throw new Error(`Unexpected SQL: ${sql}`);
    });

    await expect(
      service.deactivate(profileId, 'No longer available', 'deactivate-key', actorId, ctx),
    ).resolves.toEqual({ id: profileId, status: 'INACTIVE' });

    expect(execute).toHaveBeenCalledOnce();
    expect(audit.record).toHaveBeenCalledWith(
      expect.anything(),
      expect.objectContaining({
        action: 'CREW_PROFILE_DEACTIVATED',
        reason: 'No longer available',
        metadata: expect.objectContaining({ status: 'INACTIVE', version: 4 }),
      }),
    );
  });

  it('rejects stale CrewProfile updates before writing', async () => {
    const { service, execute, audit } = setup((sql) => {
      if (sql.includes('INSERT INTO idempotency_records')) return [{ id: 'idem' }];
      if (sql.includes('FROM crew_profiles')) {
        return [
          {
            id: profileId,
            full_name: 'Crew',
            public_bio: null,
            phone_private: 'private',
            status: 'ACTIVE',
            version: 2,
          },
        ];
      }
      throw new Error(`Unexpected SQL: ${sql}`);
    });

    await expect(
      service.update(
        profileId,
        { fullName: 'New Name', expectedVersion: 1 },
        'update-key',
        actorId,
        ctx,
      ),
    ).rejects.toBeInstanceOf(ConflictException);

    expect(execute).not.toHaveBeenCalled();
    expect(audit.record).not.toHaveBeenCalled();
  });

  it('creates an ACTIVE CrewProfile and audits the write in the same transaction', async () => {
    const { service, execute, audit } = setup((sql) => {
      if (sql.includes('INSERT INTO idempotency_records')) return [{ id: 'idem' }];
      throw new Error(`Unexpected SQL: ${sql}`);
    });
    const result = await service.create(
      { fullName: '  Crew Member  ', publicBio: '  Public bio  ', phonePrivate: '+628123456789' },
      'create-key',
      actorId,
      ctx,
    );
    expect(result.id).toMatch(/^[0-9a-f-]{36}$/i);
    expect(execute).toHaveBeenCalledOnce();
    expect(audit.record).toHaveBeenCalledWith(
      expect.anything(),
      expect.objectContaining({
        action: 'CREW_PROFILE_CREATED',
        entityId: result.id,
        metadata: { status: 'ACTIVE', version: 1 },
      }),
    );
  });

  it('replays an exact CrewProfile create without a second insert or audit', async () => {
    const requestHash = createHash('sha256')
      .update(JSON.stringify({ fullName: 'Crew Member', publicBio: null, phonePrivate: null }))
      .digest('hex');
    const { service, execute, audit } = setup((sql) => {
      if (sql.includes('INSERT INTO idempotency_records')) return [];
      if (sql.includes('FROM idempotency_records')) {
        return [{ request_hash: requestHash, response_reference: profileId }];
      }
      throw new Error(`Unexpected SQL: ${sql}`);
    });
    await expect(
      service.create({ fullName: 'Crew Member' }, 'same-key', actorId, ctx),
    ).resolves.toEqual({ id: profileId });
    expect(execute).not.toHaveBeenCalled();
    expect(audit.record).not.toHaveBeenCalled();
  });

  it('updates a CrewProfile once and increments its optimistic version', async () => {
    const { service, execute, audit } = setup((sql) => {
      if (sql.includes('INSERT INTO idempotency_records')) return [{ id: 'idem' }];
      if (sql.includes('FROM crew_profiles')) {
        return [
          {
            id: profileId,
            full_name: 'Crew',
            public_bio: null,
            phone_private: null,
            status: 'ACTIVE',
            version: 2,
          },
        ];
      }
      throw new Error(`Unexpected SQL: ${sql}`);
    });
    await expect(
      service.update(
        profileId,
        { fullName: 'Updated Crew', expectedVersion: 2 },
        'update-success-key',
        actorId,
        ctx,
      ),
    ).resolves.toEqual({ id: profileId, version: 3 });
    expect(execute).toHaveBeenCalledOnce();
    expect(audit.record).toHaveBeenCalledWith(
      expect.anything(),
      expect.objectContaining({
        action: 'CREW_PROFILE_UPDATED',
        entityId: profileId,
        metadata: { version: 3 },
      }),
    );
  });

  it('rejects a CrewProfile idempotency key reused with another payload', async () => {
    const { service, execute, audit } = setup((sql) => {
      if (sql.includes('INSERT INTO idempotency_records')) return [];
      if (sql.includes('FROM idempotency_records')) {
        return [{ request_hash: 'different-hash', response_reference: profileId }];
      }
      throw new Error(`Unexpected SQL: ${sql}`);
    });
    await expect(
      service.create({ fullName: 'Another Crew' }, 'same-key', actorId, ctx),
    ).rejects.toBeInstanceOf(ConflictException);
    expect(execute).not.toHaveBeenCalled();
    expect(audit.record).not.toHaveBeenCalled();
  });
});
