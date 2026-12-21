import { BadRequestException } from '@nestjs/common';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ExpenseCreateService } from './expense-create.service.js';

describe('ExpenseCreateService', () => {
  const prisma = { $transaction: vi.fn() };
  const audit = { record: vi.fn() };
  let service: ExpenseCreateService;
  const body = {
    expenseCategoryId: '6f2d8c1e-4b37-4c1e-9c2d-8d6a0e9f1234',
    amount: '125000.50',
    currency: 'IDR',
    occurredAt: '2026-12-21T10:00:00.000Z',
    description: 'Transport operasional departure',
  };
  const context = { requestId: 'request-1', sourceIp: '127.0.0.1', userAgent: 'test' };

  beforeEach(() => {
    vi.resetAllMocks();
    service = new ExpenseCreateService(prisma as never, audit as never);
  });

  it('rejects zero, negative, and malformed amounts before opening a transaction', async () => {
    await expect(service.create({ ...body, amount: '0' }, 'key-1', 'user-1', context))
      .rejects.toBeInstanceOf(BadRequestException);
    await expect(service.create({ ...body, amount: '-10' }, 'key-2', 'user-1', context))
      .rejects.toBeInstanceOf(BadRequestException);
    await expect(service.create({ ...body, amount: '1.234' }, 'key-3', 'user-1', context))
      .rejects.toBeInstanceOf(BadRequestException);
    expect(prisma.$transaction).not.toHaveBeenCalled();
  });

  it('requires an idempotency key and rejects a supplied description that is too short', async () => {
    await expect(service.create(body, undefined, 'user-1', context))
      .rejects.toMatchObject({ response: { code: 'IDEMPOTENCY_KEY_REQUIRED' } });
    await expect(service.create({ ...body, description: 'ab' }, 'key-1', 'user-1', context))
      .rejects.toBeInstanceOf(BadRequestException);
    expect(prisma.$transaction).not.toHaveBeenCalled();
  });

  it('allows description to be omitted', async () => {
    prisma.$transaction.mockResolvedValueOnce('created');
    const bodyWithoutDescription = {
      expenseCategoryId: body.expenseCategoryId,
      amount: body.amount,
      currency: body.currency,
      occurredAt: body.occurredAt,
    };
    await expect(service.create(bodyWithoutDescription, 'key-optional', 'user-1', context))
      .resolves.toBe('created');
    expect(prisma.$transaction).toHaveBeenCalledOnce();
  });
});
