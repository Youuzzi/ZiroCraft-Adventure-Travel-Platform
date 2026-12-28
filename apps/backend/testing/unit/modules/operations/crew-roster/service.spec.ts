import { createHash } from 'node:crypto';
import { ConflictException, NotFoundException, UnprocessableEntityException } from '@nestjs/common';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { PrismaService } from '@zirocraft/database';
import type { AuditService } from '../../../../../src/modules/identity-access/audit/audit.service.js';
import { CrewRosterService } from '../../../../../src/modules/operations/crew-roster/crew-roster.service.js';

const departureId = '11111111-1111-4111-8111-111111111111';
const crewProfileId = '22222222-2222-4222-8222-222222222222';
const actorUserId = '33333333-3333-4333-8333-333333333333';
const entryId = '44444444-4444-4444-8444-444444444444';
const requestContext = { requestId: '55555555-5555-4555-8555-555555555555' };

type QueryHandler = (sql: string, values: unknown[]) => unknown[];

function makeService(handler: QueryHandler) {
  const queryRaw = vi.fn(async (strings: TemplateStringsArray, ...values: unknown[]) =>
    handler(strings.join(' '), values),
  );
  const executeRaw = vi.fn(async () => 1);
  const tx = { $queryRaw: queryRaw, $executeRaw: executeRaw };
  const prisma = {
    $queryRaw: queryRaw,
    $transaction: vi.fn(async (callback: (client: typeof tx) => unknown) => callback(tx)),
  } as unknown as PrismaService;
  const audit = { record: vi.fn(async () => undefined) } as unknown as AuditService;
  const service = new CrewRosterService(prisma, audit);
  return { service, prisma, audit, tx, queryRaw, executeRaw };
}

describe('CrewRosterService', () => {
  beforeEach(() => vi.clearAllMocks());

  it('creates a roster row with server actor, active-profile lock, and audit in one transaction', async () => {
    const { service, prisma, audit, executeRaw } = makeService((sql) => {
      if (sql.includes('INSERT INTO idempotency_records')) return [{ id: 'idempotency-record' }];
      if (sql.includes('FROM departures')) return [{ id: departureId }];
      if (sql.includes('FROM crew_profiles')) {
        return [{ id: crewProfileId, full_name: 'Crew Member', status: 'ACTIVE' }];
      }
      if (sql.includes('FROM departure_crew_roster_entries')) return [];
      throw new Error(`Unexpected SQL: ${sql}`);
    });

    const result = await service.create(
      departureId,
      { crewProfileId, roleLabel: '  Guide  ', notes: 'Meet at basecamp' },
      'create-roster-key',
      actorUserId,
      requestContext,
    );

    expect(result.id).toMatch(/^[0-9a-f-]{36}$/i);
    expect(prisma.$transaction).toHaveBeenCalledOnce();
    expect(executeRaw).toHaveBeenCalledOnce();
    expect(audit.record).toHaveBeenCalledOnce();
    expect(audit.record).toHaveBeenCalledWith(
      expect.anything(),
      expect.objectContaining({
        actorType: 'HUMAN',
        actorUserId,
        action: 'OPERATIONS_CREW_ROSTER_CREATED',
        entityId: result.id,
        outcome: 'SUCCESS',
      }),
    );
  });

  it('replays the first result for the same idempotency key and canonical payload', async () => {
    const hash = createHash('sha256')
      .update(JSON.stringify({ crewProfileId, roleLabel: 'Guide', notes: null }) ?? 'null')
      .digest('hex');
    const { service, queryRaw, audit } = makeService((sql) => {
      if (sql.includes('INSERT INTO idempotency_records')) return [];
      if (sql.includes('FROM idempotency_records')) {
        return [{ request_hash: hash, response_reference: entryId }];
      }
      throw new Error(`Unexpected SQL during replay: ${sql}`);
    });

    await expect(
      service.create(
        departureId,
        { crewProfileId, roleLabel: 'Guide' },
        'same-key',
        actorUserId,
        requestContext,
      ),
    ).resolves.toEqual({ id: entryId });

    expect(queryRaw).toHaveBeenCalledTimes(2);
    expect(audit.record).not.toHaveBeenCalled();
  });

  it('rejects an idempotency key reused with a different request payload', async () => {
    const { service } = makeService((sql) => {
      if (sql.includes('INSERT INTO idempotency_records')) return [];
      if (sql.includes('FROM idempotency_records')) {
        return [{ request_hash: 'different-hash', response_reference: entryId }];
      }
      throw new Error(`Unexpected SQL during idempotency conflict: ${sql}`);
    });

    await expect(
      service.create(
        departureId,
        { crewProfileId, roleLabel: 'Guide' },
        'same-key',
        actorUserId,
        requestContext,
      ),
    ).rejects.toBeInstanceOf(ConflictException);
  });

  it('rejects an inactive CrewProfile before writing a roster row', async () => {
    const { service, executeRaw, audit } = makeService((sql) => {
      if (sql.includes('INSERT INTO idempotency_records')) return [{ id: 'idempotency-record' }];
      if (sql.includes('FROM departures')) return [{ id: departureId }];
      if (sql.includes('FROM crew_profiles')) {
        return [{ id: crewProfileId, full_name: 'Crew Member', status: 'INACTIVE' }];
      }
      throw new Error(`Unexpected SQL: ${sql}`);
    });

    await expect(
      service.create(
        departureId,
        { crewProfileId, roleLabel: 'Guide' },
        'inactive-key',
        actorUserId,
        requestContext,
      ),
    ).rejects.toBeInstanceOf(UnprocessableEntityException);
    expect(executeRaw).not.toHaveBeenCalled();
    expect(audit.record).not.toHaveBeenCalled();
  });

  it('uses expectedVersion to reject stale updates before mutating or auditing', async () => {
    let entryReads = 0;
    const { service, executeRaw, audit } = makeService((sql) => {
      if (sql.includes('INSERT INTO idempotency_records')) return [{ id: 'idempotency-record' }];
      if (sql.includes('FROM departures')) return [{ id: departureId }];
      if (sql.includes('FROM departure_crew_roster_entries')) {
        entryReads += 1;
        return [
          {
            id: entryId,
            departure_id: departureId,
            crew_profile_id: crewProfileId,
            role_label: 'Guide',
            notes: null,
            version: entryReads === 1 ? 1 : 2,
          },
        ];
      }
      if (sql.includes('FROM crew_profiles')) {
        return [{ id: crewProfileId, full_name: 'Crew Member', status: 'ACTIVE' }];
      }
      throw new Error(`Unexpected SQL: ${sql}`);
    });

    await expect(
      service.update(
        departureId,
        entryId,
        { roleLabel: 'Lead Guide', expectedVersion: 1 },
        'stale-update-key',
        actorUserId,
        requestContext,
      ),
    ).rejects.toBeInstanceOf(ConflictException);

    expect(executeRaw).not.toHaveBeenCalled();
    expect(audit.record).not.toHaveBeenCalled();
  });

  it('updates a roster entry with expectedVersion and an atomic audit event', async () => {
    const entry = {
      id: entryId,
      departure_id: departureId,
      crew_profile_id: crewProfileId,
      role_label: 'Guide',
      notes: null,
      version: 1,
    };
    const { service, executeRaw, audit } = makeService((sql) => {
      if (sql.includes('INSERT INTO idempotency_records')) return [{ id: 'idempotency-record' }];
      if (sql.includes('FROM departures')) return [{ id: departureId }];
      if (sql.includes('FROM crew_profiles'))
        return [{ id: crewProfileId, full_name: 'Crew Member', status: 'ACTIVE' }];
      if (sql.includes('FROM departure_crew_roster_entries') && sql.includes('id <>')) return [];
      if (sql.includes('FROM departure_crew_roster_entries')) return [entry];
      throw new Error(`Unexpected SQL: ${sql}`);
    });
    await expect(
      service.update(
        departureId,
        entryId,
        { roleLabel: 'Lead Guide', expectedVersion: 1 },
        'update-roster-key',
        actorUserId,
        requestContext,
      ),
    ).resolves.toEqual({ id: entryId });
    expect(executeRaw).toHaveBeenCalledOnce();
    expect(audit.record).toHaveBeenCalledWith(
      expect.anything(),
      expect.objectContaining({
        action: 'OPERATIONS_CREW_ROSTER_UPDATED',
        entityId: entryId,
        metadata: expect.objectContaining({ departureId, version: 2 }),
      }),
    );
  });

  it('removes a roster entry and writes an administrative audit event', async () => {
    const entry = {
      id: entryId,
      departure_id: departureId,
      crew_profile_id: crewProfileId,
      role_label: 'Guide',
      notes: null,
      version: 1,
    };
    const { service, executeRaw, audit } = makeService((sql) => {
      if (sql.includes('INSERT INTO idempotency_records')) return [{ id: 'idempotency-record' }];
      if (sql.includes('FROM departures')) return [{ id: departureId }];
      if (sql.includes('FROM crew_profiles'))
        return [{ id: crewProfileId, full_name: 'Crew Member', status: 'ACTIVE' }];
      if (sql.includes('FROM departure_crew_roster_entries')) return [entry];
      throw new Error(`Unexpected SQL: ${sql}`);
    });
    await expect(
      service.remove(departureId, entryId, 'delete-roster-key', actorUserId, requestContext),
    ).resolves.toEqual({ id: entryId, deleted: true });
    expect(executeRaw).toHaveBeenCalledOnce();
    expect(audit.record).toHaveBeenCalledWith(
      expect.anything(),
      expect.objectContaining({
        action: 'OPERATIONS_CREW_ROSTER_DELETED',
        entityId: entryId,
        metadata: { departureId },
      }),
    );
  });

  it('replays an exact roster delete without repeating the delete or audit', async () => {
    const hash = createHash('sha256')
      .update(JSON.stringify({ departureId, entryId, operation: 'DELETE' }))
      .digest('hex');
    const { service, queryRaw, executeRaw, audit } = makeService((sql) => {
      if (sql.includes('INSERT INTO idempotency_records')) return [];
      if (sql.includes('FROM idempotency_records')) {
        return [{ request_hash: hash, response_reference: entryId }];
      }
      throw new Error(`Unexpected SQL during delete replay: ${sql}`);
    });
    await expect(
      service.remove(departureId, entryId, 'same-delete-key', actorUserId, requestContext),
    ).resolves.toEqual({ id: entryId, deleted: true });
    expect(queryRaw).toHaveBeenCalledTimes(2);
    expect(executeRaw).not.toHaveBeenCalled();
    expect(audit.record).not.toHaveBeenCalled();
  });

  it('binds roster update and delete to the exact requested Departure', async () => {
    const otherDepartureId = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
    const update = makeService((sql) => {
      if (sql.includes('INSERT INTO idempotency_records')) return [{ id: 'idempotency-record' }];
      if (sql.includes('FROM departures')) return [{ id: otherDepartureId }];
      if (sql.includes('FROM departure_crew_roster_entries')) return [];
      throw new Error(`Unexpected SQL: ${sql}`);
    });
    await expect(
      update.service.update(
        otherDepartureId,
        entryId,
        { roleLabel: 'Guide', expectedVersion: 1 },
        'cross-departure-update',
        actorUserId,
        requestContext,
      ),
    ).rejects.toBeInstanceOf(NotFoundException);
    expect(update.executeRaw).not.toHaveBeenCalled();
    expect(update.audit.record).not.toHaveBeenCalled();

    const remove = makeService((sql) => {
      if (sql.includes('INSERT INTO idempotency_records')) return [{ id: 'idempotency-record' }];
      if (sql.includes('FROM departures')) return [{ id: otherDepartureId }];
      if (sql.includes('FROM departure_crew_roster_entries')) return [];
      throw new Error(`Unexpected SQL: ${sql}`);
    });
    await expect(
      remove.service.remove(
        otherDepartureId,
        entryId,
        'cross-departure-delete',
        actorUserId,
        requestContext,
      ),
    ).rejects.toBeInstanceOf(NotFoundException);
    expect(remove.executeRaw).not.toHaveBeenCalled();
    expect(remove.audit.record).not.toHaveBeenCalled();
  });

  it('does not return roster rows for an unknown Departure', async () => {
    const { service, queryRaw } = makeService((sql) => {
      if (sql.includes('FROM departures')) return [];
      throw new Error(`Unexpected SQL: ${sql}`);
    });
    await expect(service.list(departureId)).rejects.toBeInstanceOf(NotFoundException);
    expect(queryRaw).toHaveBeenCalledOnce();
  });
});
