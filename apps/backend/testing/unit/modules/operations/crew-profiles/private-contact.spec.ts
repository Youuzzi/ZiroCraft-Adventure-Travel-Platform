import { BadRequestException, NotFoundException } from '@nestjs/common';
import { describe, expect, it, vi } from 'vitest';
import type { PrismaService } from '@zirocraft/database';
import type { AuditService } from '../../../../../src/modules/identity-access/audit/audit.service.js';
import { CrewProfilesService } from '../../../../../src/modules/operations/crew-profiles/crew-profiles.service.js';

const profileId = '22222222-2222-4222-8222-222222222222';
const departureId = '11111111-1111-4111-8111-111111111111';
const actorId = '33333333-3333-4333-8333-333333333333';
const context = { requestId: '55555555-5555-4555-8555-555555555555' };

function setup(rows: Array<{ phone_private: string | null }>) {
  const query = vi.fn(async () => rows);
  const tx = { $queryRawUnsafe: query, $executeRaw: vi.fn(async () => 1) };
  const prisma = {
    $transaction: vi.fn(async (fn: (client: typeof tx) => unknown) => fn(tx)),
  } as unknown as PrismaService;
  const audit = { record: vi.fn(async () => undefined) } as unknown as AuditService;
  return { service: new CrewProfilesService(prisma, audit), audit, query };
}

describe('CrewProfilesService private contact', () => {
  it('returns private phone only through an active roster link and writes a reasoned audit event', async () => {
    const { service, audit } = setup([{ phone_private: '+628123456789' }]);
    await expect(
      service.readPrivateContact(
        profileId,
        departureId,
        'Operational coordination',
        actorId,
        context,
      ),
    ).resolves.toEqual({ phonePrivate: '+628123456789' });
    expect(audit.record).toHaveBeenCalledWith(
      expect.anything(),
      expect.objectContaining({
        action: 'CREW_PRIVATE_CONTACT_READ',
        entityType: 'CREW_PROFILE',
        entityId: profileId,
        actorType: 'HUMAN',
        actorUserId: actorId,
        reason: 'Operational coordination',
        metadata: { departureId },
      }),
    );
  });

  it('does not disclose a contact when no active roster link exists', async () => {
    const { service, audit } = setup([]);
    await expect(
      service.readPrivateContact(
        profileId,
        departureId,
        'Operational coordination',
        actorId,
        context,
      ),
    ).rejects.toBeInstanceOf(NotFoundException);
    expect(audit.record).not.toHaveBeenCalled();
  });

  it('requires a meaningful access reason', async () => {
    const { service, audit } = setup([{ phone_private: '+628123456789' }]);
    await expect(
      service.readPrivateContact(profileId, departureId, '   ', actorId, context),
    ).rejects.toBeInstanceOf(BadRequestException);
    expect(audit.record).not.toHaveBeenCalled();
  });
});
