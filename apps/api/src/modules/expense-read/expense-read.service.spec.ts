import { BadRequestException } from '@nestjs/common';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ExpenseReadService } from './expense-read.service.js';

describe('ExpenseReadService', () => {
  const prisma = { $queryRawUnsafe: vi.fn() };
  let service: ExpenseReadService;
  beforeEach(() => {
    vi.resetAllMocks();
    prisma.$queryRawUnsafe.mockResolvedValue([]);
    service = new ExpenseReadService(prisma as never);
  });

  it('returns only active expense categories in stable order', async () => {
    const rows = [{ id: 'category-1', name: 'Transport' }];
    prisma.$queryRawUnsafe.mockResolvedValueOnce(rows);
    await expect(service.listActiveCategories()).resolves.toEqual({ data: rows });
    expect(prisma.$queryRawUnsafe.mock.calls[0]?.[0]).toContain('is_active = true');
    expect(prisma.$queryRawUnsafe.mock.calls[0]?.[0]).toContain('ORDER BY name ASC');
  });

  it('returns expense metadata with bounded pagination and category joins', async () => {
    const row = { id: 'expense-1', amount: '125000.00', currency: 'IDR', status: 'RECORDED' };
    prisma.$queryRawUnsafe.mockResolvedValueOnce([row]);
    await expect(service.list({ limit: '20', offset: '10' })).resolves.toMatchObject({
      data: [row], meta: { limit: 20, offset: 10 },
    });
    expect(prisma.$queryRawUnsafe).toHaveBeenCalledOnce();
    expect(prisma.$queryRawUnsafe.mock.calls[0]?.[0]).toContain('expense_categories');
  });

  it('rejects invalid category, status, date range, and pagination before querying', async () => {
    await expect(service.list({ categoryId: 'invalid' })).rejects.toBeInstanceOf(BadRequestException);
    await expect(service.list({ status: 'PENDING' })).rejects.toBeInstanceOf(BadRequestException);
    await expect(service.list({ from: '2026-12-22', to: '2026-12-20' })).rejects.toBeInstanceOf(BadRequestException);
    await expect(service.list({ limit: '101' })).rejects.toBeInstanceOf(BadRequestException);
    expect(prisma.$queryRawUnsafe).not.toHaveBeenCalled();
  });
});
