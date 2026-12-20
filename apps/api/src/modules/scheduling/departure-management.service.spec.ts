import { BadRequestException } from '@nestjs/common';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { DepartureManagementService } from './departure-management.service.js';

describe('DepartureManagementService', () => {
  const prisma = { $queryRawUnsafe: vi.fn() };
  let service: DepartureManagementService;
  beforeEach(() => {
    vi.resetAllMocks();
    prisma.$queryRawUnsafe.mockResolvedValue([]);
    service = new DepartureManagementService(prisma as never);
  });

  it('returns departure schedule and derived available capacity from the query projection', async () => {
    const row = { id: 'departure-1', departureReference: 'DEP-001', productSlug: 'trip-a',
      capacityTotal: 12, capacityAllocated: 4, capacityAvailable: 8 };
    prisma.$queryRawUnsafe.mockResolvedValueOnce([row]);
    await expect(service.list({ status: 'OPEN' })).resolves.toEqual({ data: [row] });
    expect(prisma.$queryRawUnsafe).toHaveBeenCalledOnce();
    expect(prisma.$queryRawUnsafe.mock.calls[0]?.[0]).toContain('capacity_total - departure.capacity_allocated');
  });

  it('rejects invalid product/package identifiers and reversed date ranges before querying', async () => {
    await expect(service.list({ product: 'not-a-uuid' })).rejects.toBeInstanceOf(BadRequestException);
    await expect(service.list({ pricePackage: 'not-a-uuid' })).rejects.toBeInstanceOf(BadRequestException);
    await expect(service.list({ from: '2026-12-22', to: '2026-12-20' })).rejects.toBeInstanceOf(BadRequestException);
    expect(prisma.$queryRawUnsafe).not.toHaveBeenCalled();
  });
});
