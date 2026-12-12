import { BadRequestException, ConflictException, NotFoundException } from '@nestjs/common';
import { describe, expect, it, vi } from 'vitest';
import type { PrismaService } from '@zirocraft/database';
import { ExpenseVoidService } from './expense-void.service.js';

const expenseId = '11111111-1111-4111-8111-111111111111';
const actorId = '22222222-2222-4222-8222-222222222222';
const reason = 'Duplicate expense entry recorded in error';
const recorded = {
  id: expenseId, status: 'RECORDED', amount: '125000.00', currency: 'IDR',
  occurred_at: new Date('2026-12-12T10:00:00Z'), void_reason: null,
  voided_at: null, voided_by_user_id: null, void_provenance_status: 'NOT_VOIDED',
};
const voided = {
  ...recorded, status: 'VOIDED', void_reason: reason,
  voided_at: new Date('2026-12-12T11:00:00Z'), voided_by_user_id: actorId,
  void_provenance_status: 'COMPLETE',
};

function setup(handler: (sql: string) => unknown[]) {
  const query = vi.fn(async (sql: string) => handler(sql));
  const execute = vi.fn(async () => 1);
  const tx = { $queryRawUnsafe: query, $executeRawUnsafe: execute };
  const prisma = { $transaction: vi.fn(async (fn: (client: typeof tx) => unknown) => fn(tx)) } as unknown as PrismaService;
  return { service: new ExpenseVoidService(prisma), prisma, query, execute };
}

describe('ExpenseVoidService', () => {
  it('atomically transitions a RECORDED Expense and returns the persisted VOIDED row', async () => {
    const { service, query, execute } = setup(sql => {
      if (sql.includes('FROM idempotency_records')) return [];
      if (sql.includes('INSERT INTO idempotency_records')) return [{ id: 'idempotency-id' }];
      if (sql.includes('FOR UPDATE')) return [recorded];
      if (sql.includes('FROM expenses')) return [voided];
      throw new Error(`Unexpected SQL: ${sql}`);
    });
    await expect(service.voidExpense(expenseId, reason, 'void-key', actorId)).resolves.toEqual(voided);
    expect(execute).toHaveBeenCalledOnce();
    expect(query).toHaveBeenCalled();
  });

  it('replays the original result without a second mutation', async () => {
    const { service, execute } = setup(sql => {
      if (sql.includes('FROM idempotency_records')) return [{
        id: 'idempotency-id',
        request_hash: 'unused',
        response_reference: expenseId,
      }];
      if (sql.includes('FROM expenses')) return [voided];
      throw new Error(`Unexpected SQL: ${sql}`);
    });
    // The request hash is deterministic; obtain it from the same canonical payload.
    const { createHash } = await import('node:crypto');
    const requestHash = createHash('sha256').update(JSON.stringify({ expenseId, reason })).digest('hex');
    const replay = setup(sql => {
      if (sql.includes('FROM idempotency_records')) return [{
        id: 'idempotency-id', request_hash: requestHash, response_reference: expenseId,
      }];
      if (sql.includes('FROM expenses')) return [voided];
      throw new Error(`Unexpected SQL: ${sql}`);
    });
    await expect(replay.service.voidExpense(expenseId, reason, 'void-key', actorId)).resolves.toEqual(voided);
    expect(replay.execute).not.toHaveBeenCalled();
    expect(service).toBeDefined();
    expect(execute).not.toHaveBeenCalled();
  });

  it('rejects reuse of an idempotency key for a different payload', async () => {
    const { service } = setup(sql => sql.includes('FROM idempotency_records')
      ? [{ id: 'idempotency-id', request_hash: 'different', response_reference: expenseId }]
      : []);
    await expect(service.voidExpense(expenseId, reason, 'void-key', actorId))
      .rejects.toBeInstanceOf(ConflictException);
  });

  it('rejects a missing expense and a non-RECORDED expense', async () => {
    const missing = setup(sql => {
      if (sql.includes('FROM idempotency_records')) return [];
      if (sql.includes('INSERT INTO idempotency_records')) return [{ id: 'idempotency-id' }];
      if (sql.includes('FOR UPDATE')) return [];
      throw new Error(`Unexpected SQL: ${sql}`);
    });
    await expect(missing.service.voidExpense(expenseId, reason, 'missing-key', actorId))
      .rejects.toBeInstanceOf(NotFoundException);

    const alreadyVoided = setup(sql => {
      if (sql.includes('FROM idempotency_records')) return [];
      if (sql.includes('INSERT INTO idempotency_records')) return [{ id: 'idempotency-id' }];
      if (sql.includes('FOR UPDATE')) return [voided];
      throw new Error(`Unexpected SQL: ${sql}`);
    });
    await expect(alreadyVoided.service.voidExpense(expenseId, reason, 'already-key', actorId))
      .rejects.toBeInstanceOf(ConflictException);
  });

  it('rejects an invalid reason or missing idempotency key before opening a transaction', async () => {
    const { service, prisma } = setup(() => []);
    await expect(service.voidExpense(expenseId, 'bad', 'key', actorId)).rejects.toBeInstanceOf(BadRequestException);
    await expect(service.voidExpense(expenseId, reason, undefined, actorId)).rejects.toBeInstanceOf(BadRequestException);
    expect(prisma.$transaction).not.toHaveBeenCalled();
  });
});
