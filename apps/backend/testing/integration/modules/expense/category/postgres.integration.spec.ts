import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { randomUUID } from 'node:crypto';
import { PrismaService } from '@zirocraft/database';
import { ExpenseCategoryService } from '../../../../../src/modules/expense/category/expense-category.service.js';

const enabled = Boolean(process.env.DATABASE_URL);

describe.skipIf(!enabled)('ExpenseCategoryService PostgreSQL integration', () => {
  const prisma = enabled ? new PrismaService() : (undefined as unknown as PrismaService);
  const audit = { record: vi.fn(async () => undefined) };
  const service = enabled
    ? new ExpenseCategoryService(prisma, audit as never)
    : (undefined as unknown as ExpenseCategoryService);
  const actorId = '22222222-2222-4222-8222-222222222222';
  const context = {
    requestId: '55555555-5555-4555-8555-555555555555',
    sourceIp: '127.0.0.1',
    userAgent: 'postgres-integration',
  };

  beforeAll(async () => {
    await prisma.$connect();
  });
  afterAll(async () => {
    await prisma.$disconnect();
  });

  it('creates, replays, updates, deactivates, and lists a category against PostgreSQL', async () => {
    const code = `CI_${randomUUID().replaceAll('-', '').slice(0, 24).toUpperCase()}`;
    const created = await service.create(
      { code, name: 'Integration category' },
      `create-${code}`,
      actorId,
      context,
    );
    const replay = await service.create(
      { code, name: 'Integration category' },
      `create-${code}`,
      actorId,
      context,
    );
    expect(replay).toEqual(created);

    const changed = await service.update(
      created.id,
      {
        name: 'Integration category updated',
        isActive: false,
        expectedUpdatedAt: created.updatedAt,
      },
      `update-${code}`,
      actorId,
      context,
    );
    expect(changed).toMatchObject({
      id: created.id,
      code,
      name: 'Integration category updated',
      isActive: false,
    });
    expect(await service.list()).toEqual(
      expect.arrayContaining([expect.objectContaining({ id: created.id, isActive: false })]),
    );
    expect(audit.record).toHaveBeenCalledTimes(2);
  });
});
