import { Test } from '@nestjs/testing';
import type { INestApplication } from '@nestjs/common';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { PrismaService } from '@zirocraft/database';
import { DeparturePublicController } from '../../../../src/modules/scheduling/departure-public.controller.js';
import { DeparturePublicService } from '../../../../src/modules/scheduling/departure-public.service.js';

describe('Public Departure HTTP routes', () => {
  let app: INestApplication;
  let baseUrl: string;
  const prisma = { $queryRawUnsafe: vi.fn() };

  beforeEach(async () => {
    vi.resetAllMocks();
    prisma.$queryRawUnsafe.mockResolvedValue([]);
    const moduleRef = await Test.createTestingModule({
      controllers: [DeparturePublicController],
      providers: [DeparturePublicService, { provide: PrismaService, useValue: prisma }],
    }).compile();
    app = moduleRef.createNestApplication();
    await app.listen(0, '127.0.0.1');
    const address = app.getHttpServer().address() as { port: number };
    baseUrl = `http://127.0.0.1:${address.port}`;
  });

  afterEach(async () => {
    await app.close();
  });

  it('serves public availability without a session and disables shared caching', async () => {
    const response = await fetch(`${baseUrl}/public/departures`);
    expect(response.status).toBe(200);
    expect(response.headers.get('cache-control')).toBe('no-store');
    expect(await response.json()).toEqual({ data: [] });
    expect(prisma.$queryRawUnsafe).toHaveBeenCalledOnce();
  });

  it('passes supported filters through the public HTTP contract', async () => {
    const productId = '11111111-1111-4111-8111-111111111111';
    const packageId = '22222222-2222-4222-8222-222222222222';
    const response = await fetch(
      `${baseUrl}/public/departures?travelProductId=${productId}&packageId=${packageId}&from=2027-01-01T00%3A00%3A00.000Z&to=2027-02-01T00%3A00%3A00.000Z`,
    );
    expect(response.status).toBe(200);
    expect(response.headers.get('cache-control')).toBe('no-store');
    expect(prisma.$queryRawUnsafe).toHaveBeenCalledOnce();
    expect(prisma.$queryRawUnsafe.mock.calls[0]?.slice(1)).toEqual([
      null,
      productId,
      packageId,
      new Date('2027-01-01T00:00:00.000Z'),
      new Date('2027-02-01T00:00:00.000Z'),
    ]);
  });

  it('rejects malformed filters at the HTTP boundary without querying PostgreSQL', async () => {
    const response = await fetch(`${baseUrl}/public/departures?travelProductId=invalid`);
    expect(response.status).toBe(400);
    expect(prisma.$queryRawUnsafe).not.toHaveBeenCalled();
  });

  it('does not reveal a Departure that is not currently bookable', async () => {
    const id = '33333333-3333-4333-8333-333333333333';
    const response = await fetch(`${baseUrl}/public/departures/${id}`);
    expect(response.status).toBe(404);
    expect(response.headers.get('cache-control')).toBe('no-store');
    expect(await response.json()).toEqual({ code: 'DEPARTURE_NOT_FOUND' });
  });
});
