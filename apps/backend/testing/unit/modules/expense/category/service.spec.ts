import { BadRequestException, ConflictException, NotFoundException } from '@nestjs/common';
import { createHash } from 'node:crypto';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ExpenseCategoryService } from '../../../../../src/modules/expense/category/expense-category.service.js';

const categoryId = '11111111-1111-4111-8111-111111111111';
const actorId = '22222222-2222-4222-8222-222222222222';
const expectedUpdatedAt = '2026-12-26T10:00:00.123456Z';
const context = {
  requestId: '55555555-5555-4555-8555-555555555555',
  sourceIp: '127.0.0.1',
  userAgent: 'vitest',
};
const category = {
  id: categoryId,
  code: 'TRANSPORT',
  name: 'Transport',
  isActive: true,
  createdAt: '2026-12-26T09:00:00.000000Z',
  updatedAt: expectedUpdatedAt,
};
const updated = {
  ...category,
  name: 'Transport dan logistik',
  isActive: false,
  updatedAt: '2026-12-26T11:00:00.000001Z',
};

function setup(handler: (sql: string) => unknown[]) {
  const query = vi.fn(async (sql: string) => handler(sql));
  const execute = vi.fn(async () => 1);
  const tx = { $queryRawUnsafe: query, $executeRawUnsafe: execute };
  const prisma = {
    $queryRawUnsafe: query,
    $transaction: vi.fn(async (fn: (client: typeof tx) => unknown) => fn(tx)),
  };
  const audit = { record: vi.fn(async () => undefined) };
  return {
    service: new ExpenseCategoryService(prisma as never, audit as never),
    prisma,
    query,
    execute,
    audit,
  };
}

describe('ExpenseCategoryService', () => {
  beforeEach(() => vi.resetAllMocks());

  it('normalizes code and name, creates a category, audits it, and stores an immutable replay snapshot', async () => {
    const { service, query, execute, audit } = setup((sql) => {
      if (sql.includes('FROM idempotency_records')) return [];
      if (sql.includes('INSERT INTO idempotency_records')) return [{ id: 'idem-1' }];
      if (sql.includes('set_config')) return [];
      if (sql.includes('INSERT INTO expense_categories')) return [category];
      return [];
    });
    await expect(
      service.create({ code: ' transport ', name: ' Transport ' }, 'create-key', actorId, context),
    ).resolves.toEqual(category);
    expect(
      query.mock.calls.some((call) => String(call[0]).includes('INSERT INTO expense_categories')),
    ).toBe(true);
    expect(execute).toHaveBeenCalledWith(
      expect.stringContaining('response_snapshot'),
      'finance.expense_category.create:' + actorId,
      'create-key',
      JSON.stringify(category),
    );
    expect(audit.record).toHaveBeenCalledWith(
      expect.anything(),
      expect.objectContaining({
        action: 'FINANCE_EXPENSE_CATEGORY_CREATED',
        afterData: { code: 'TRANSPORT', name: 'Transport', isActive: true },
      }),
    );
  });

  it('replays the original response snapshot and rejects a key reused with another payload', async () => {
    const requestHash = createHash('sha256')
      .update(JSON.stringify({ code: 'TRANSPORT', name: 'Transport' }))
      .digest('hex');
    const { service, execute } = setup((sql) =>
      sql.includes('FROM idempotency_records')
        ? [
            {
              request_hash: requestHash,
              response_reference: categoryId,
              response_snapshot: category,
            },
          ]
        : [],
    );
    await expect(
      service.create({ code: 'transport', name: 'Transport' }, 'create-key', actorId, context),
    ).resolves.toEqual(category);
    expect(execute).not.toHaveBeenCalled();

    const conflict = setup((sql) =>
      sql.includes('FROM idempotency_records')
        ? [
            {
              request_hash: 'different',
              response_reference: categoryId,
              response_snapshot: category,
            },
          ]
        : [],
    );
    await expect(
      conflict.service.create(
        { code: 'transport', name: 'Transport' },
        'create-key',
        actorId,
        context,
      ),
    ).rejects.toBeInstanceOf(ConflictException);
  });

  it('rejects duplicate category codes and malformed fields', async () => {
    const duplicate = setup((sql) => {
      if (sql.includes('FROM idempotency_records')) return [];
      if (sql.includes('INSERT INTO idempotency_records')) return [{ id: 'idem-1' }];
      if (sql.includes('INSERT INTO expense_categories')) return [];
      return [];
    });
    await expect(
      duplicate.service.create({ code: 'transport', name: 'Transport' }, 'key', actorId, context),
    ).rejects.toBeInstanceOf(ConflictException);
    const invalid = setup(() => []);
    await expect(
      invalid.service.create({ code: 'bad code', name: 'x' }, 'key', actorId, context),
    ).rejects.toBeInstanceOf(BadRequestException);
    await expect(
      invalid.service.create({ code: 'transport', name: 'x' }, 'key', actorId, context),
    ).rejects.toBeInstanceOf(BadRequestException);
    expect(invalid.prisma.$transaction).not.toHaveBeenCalled();
  });

  it('updates with optimistic concurrency, immutable code, audit, and replay protection', async () => {
    const { service, query, audit } = setup((sql) => {
      if (sql.includes('FROM idempotency_records')) return [];
      if (sql.includes('INSERT INTO idempotency_records')) return [{ id: 'idem-2' }];
      if (sql.includes('FROM expense_categories') && sql.includes('FOR UPDATE')) return [category];
      if (sql.includes('SELECT updated_at =')) return [{ matches: true }];
      if (sql.includes('UPDATE expense_categories')) return [updated];
      if (sql.includes('set_config')) return [];
      return [];
    });
    await expect(
      service.update(
        categoryId,
        { name: 'Transport dan logistik', isActive: false, expectedUpdatedAt },
        'update-key',
        actorId,
        context,
      ),
    ).resolves.toEqual(updated);
    expect(
      query.mock.calls.some((call) => String(call[0]).includes('UPDATE expense_categories')),
    ).toBe(true);
    expect(audit.record).toHaveBeenCalledWith(
      expect.anything(),
      expect.objectContaining({ action: 'FINANCE_EXPENSE_CATEGORY_UPDATED' }),
    );
  });

  it('rejects stale versions, missing categories, and missing idempotency keys', async () => {
    const stale = setup((sql) => {
      if (sql.includes('FROM idempotency_records')) return [];
      if (sql.includes('INSERT INTO idempotency_records')) return [{ id: 'idem-1' }];
      if (sql.includes('FROM expense_categories') && sql.includes('FOR UPDATE')) return [category];
      if (sql.includes('SELECT updated_at =')) return [{ matches: false }];
      return [];
    });
    await expect(
      stale.service.update(
        categoryId,
        { name: 'Changed', isActive: true, expectedUpdatedAt },
        'key',
        actorId,
        context,
      ),
    ).rejects.toBeInstanceOf(ConflictException);

    const missing = setup((sql) => {
      if (sql.includes('FROM idempotency_records')) return [];
      if (sql.includes('INSERT INTO idempotency_records')) return [{ id: 'idem-1' }];
      if (sql.includes('FROM expense_categories') && sql.includes('FOR UPDATE')) return [];
      return [];
    });
    await expect(
      missing.service.update(
        categoryId,
        { name: 'Changed', isActive: true, expectedUpdatedAt },
        'key',
        actorId,
        context,
      ),
    ).rejects.toBeInstanceOf(NotFoundException);
    await expect(
      stale.service.update(
        categoryId,
        { name: 'Changed', isActive: true, expectedUpdatedAt },
        undefined,
        actorId,
        context,
      ),
    ).rejects.toBeInstanceOf(BadRequestException);
  });
});
