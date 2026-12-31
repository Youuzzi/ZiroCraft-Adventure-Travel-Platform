import { BadRequestException } from '@nestjs/common';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ExpenseService } from '../../../../src/modules/expense/expense.service.js';

describe('ExpenseService', () => {
  const prisma = { $queryRawUnsafe: vi.fn() };
  let service: ExpenseService;
  beforeEach(() => {
    vi.resetAllMocks();
    prisma.$queryRawUnsafe.mockResolvedValue([]);
    service = new ExpenseService(prisma as never, { record: vi.fn() } as never);
  });

  it('returns expense metadata with bounded pagination and category joins', async () => {
    const row = { id: 'expense-1', amount: '125000.00', currency: 'IDR', status: 'RECORDED' };
    prisma.$queryRawUnsafe.mockResolvedValueOnce([row]);
    await expect(service.list({ limit: '20', offset: '10' })).resolves.toMatchObject({
      data: [row],
      meta: { limit: 20, offset: 10 },
    });
    expect(prisma.$queryRawUnsafe).toHaveBeenCalledOnce();
    expect(prisma.$queryRawUnsafe.mock.calls[0]?.[0]).toContain('expense_categories');
  });

  it('rejects invalid category, status, date range, and pagination before querying', async () => {
    await expect(service.list({ categoryId: 'invalid' })).rejects.toBeInstanceOf(
      BadRequestException,
    );
    await expect(service.list({ status: 'PENDING' })).rejects.toBeInstanceOf(BadRequestException);
    await expect(service.list({ from: '2026-12-22', to: '2026-12-20' })).rejects.toBeInstanceOf(
      BadRequestException,
    );
    await expect(service.list({ limit: '101' })).rejects.toBeInstanceOf(BadRequestException);
    expect(prisma.$queryRawUnsafe).not.toHaveBeenCalled();
  });
});
