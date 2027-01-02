import {
  BadRequestException,
  NotFoundException,
  UnprocessableEntityException,
} from '@nestjs/common';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { DepartureManagementService } from '../../../../src/modules/scheduling/departure-management.service.js';

describe('DepartureManagementService', () => {
  const prisma = { $queryRawUnsafe: vi.fn(), $transaction: vi.fn() };
  const audit = { record: vi.fn() };
  let service: DepartureManagementService;
  beforeEach(() => {
    vi.resetAllMocks();
    prisma.$queryRawUnsafe.mockResolvedValue([]);
    service = new DepartureManagementService(prisma as never, audit as never);
  });

  it('updates a draft Departure atomically with optimistic concurrency, audit and idempotency snapshot', async () => {
    const id = '11111111-1111-4111-8111-111111111111';
    const actor = '22222222-2222-4222-8222-222222222222';
    const currentUpdatedAt = new Date('2026-12-22T00:00:00.000Z');
    const updatedAt = new Date('2026-12-22T00:01:00.000Z');
    const current = {
      id,
      travelProductId: '33333333-3333-4333-8333-333333333333',
      pricePackageId: null,
      productSlug: 'trip-a',
      productTitle: 'Trip A',
      packageName: null,
      startsAt: new Date('2027-01-10T00:00:00.000Z'),
      endsAt: new Date('2027-01-11T00:00:00.000Z'),
      bookingOpensAt: new Date('2026-12-22T00:00:00.000Z'),
      bookingClosesAt: new Date('2027-01-09T00:00:00.000Z'),
      status: 'DRAFT',
      capacityUnit: 'PARTICIPANT',
      capacityTotal: 12,
      capacityAllocated: 0,
      updatedAt: currentUpdatedAt,
    };
    const tx = {
      $queryRawUnsafe: vi
        .fn()
        .mockResolvedValueOnce([{ acquired: 1 }])
        .mockResolvedValueOnce([{ id: 'idem-1' }])
        .mockResolvedValueOnce([current])
        .mockResolvedValueOnce([{ activeAllocationCount: 0, allocatedUnits: 0 }])
        .mockResolvedValueOnce([
          {
            id,
            departureReference: 'DEP-001',
            travelProductId: current.travelProductId,
            pricePackageId: null,
            startsAt: current.startsAt,
            endsAt: current.endsAt,
            bookingOpensAt: current.bookingOpensAt,
            bookingClosesAt: current.bookingClosesAt,
            status: 'DRAFT',
            capacityUnit: 'PARTICIPANT',
            capacityTotal: 15,
            capacityAllocated: 0,
            updatedAt,
          },
        ]),
      $executeRawUnsafe: vi.fn().mockResolvedValue(1),
    };
    prisma.$transaction.mockImplementation(async (work: (value: typeof tx) => unknown) => work(tx));
    await expect(
      service.update(
        id,
        {
          expectedUpdatedAt: currentUpdatedAt.toISOString(),
          capacityTotal: 15,
        },
        'departure-update-1',
        actor,
        { requestId: 'request-update-1' },
      ),
    ).resolves.toMatchObject({
      data: { id, capacityTotal: 15, capacityAvailable: 15, status: 'DRAFT' },
    });
    expect(audit.record).toHaveBeenCalledWith(
      tx,
      expect.objectContaining({
        action: 'SCHEDULING_DEPARTURE_UPDATED',
        entityType: 'DEPARTURE',
      }),
    );
    expect(tx.$executeRawUnsafe).toHaveBeenCalledOnce();
  });

  it('rejects capacity reduction below active allocation without updating or auditing', async () => {
    const id = '11111111-1111-4111-8111-111111111111';
    const tx = {
      $queryRawUnsafe: vi
        .fn()
        .mockResolvedValueOnce([{ acquired: 1 }])
        .mockResolvedValueOnce([{ id: 'idem-1' }])
        .mockResolvedValueOnce([
          {
            id,
            travelProductId: '33333333-3333-4333-8333-333333333333',
            pricePackageId: null,
            productSlug: 'trip-a',
            productTitle: 'Trip A',
            packageName: null,
            startsAt: new Date('2027-01-10T00:00:00.000Z'),
            endsAt: new Date('2027-01-11T00:00:00.000Z'),
            bookingOpensAt: new Date('2026-12-22T00:00:00.000Z'),
            bookingClosesAt: new Date('2027-01-09T00:00:00.000Z'),
            status: 'PUBLISHED',
            capacityUnit: 'PARTICIPANT',
            capacityTotal: 12,
            capacityAllocated: 5,
            updatedAt: new Date('2026-12-22T00:00:00.000Z'),
          },
        ])
        .mockResolvedValueOnce([{ activeAllocationCount: 2, allocatedUnits: 5 }]),
      $executeRawUnsafe: vi.fn(),
    };
    prisma.$transaction.mockImplementation(async (work: (value: typeof tx) => unknown) => work(tx));
    await expect(
      service.update(
        id,
        {
          expectedUpdatedAt: '2026-12-22T00:00:00.000Z',
          capacityTotal: 4,
        },
        'departure-update-2',
        '22222222-2222-4222-8222-222222222222',
        {
          requestId: 'request-update-2',
        },
      ),
    ).rejects.toMatchObject({ response: { code: 'CAPACITY_REDUCTION_BELOW_ALLOCATION' } });
    expect(tx.$queryRawUnsafe).toHaveBeenCalledTimes(4);
    expect(audit.record).not.toHaveBeenCalled();
    expect(tx.$executeRawUnsafe).not.toHaveBeenCalled();
  });

  it('returns safe Departure detail with MeetingPoint mappings and aggregate capacity only', async () => {
    const id = '11111111-1111-4111-8111-111111111111';
    const detail = {
      id,
      departureReference: 'DEP-001',
      travelProductId: '22222222-2222-4222-8222-222222222222',
      productSlug: 'trip-a',
      productTitle: 'Trip A',
      pricePackageId: null,
      packageName: null,
      startsAt: new Date('2027-01-10T00:00:00.000Z'),
      endsAt: new Date('2027-01-11T00:00:00.000Z'),
      bookingOpensAt: new Date('2026-12-22T00:00:00.000Z'),
      bookingClosesAt: new Date('2027-01-09T00:00:00.000Z'),
      status: 'DRAFT',
      capacityUnit: 'PARTICIPANT',
      capacityTotal: 12,
      capacityAllocated: 4,
      capacityAvailable: 8,
      updatedAt: new Date('2026-12-22T00:00:00.000Z'),
      meetingPoints: [
        {
          meetingPointId: '33333333-3333-4333-8333-333333333333',
          code: 'MP-A',
          name: 'Meeting Point A',
          address: null,
          pricePackageId: '44444444-4444-4444-8444-444444444444',
          itineraryVariantId: null,
        },
      ],
      capacitySummary: { activeAllocationCount: 2, allocatedUnits: 4 },
    };
    prisma.$queryRawUnsafe.mockResolvedValueOnce([detail]);
    await expect(service.get(id)).resolves.toEqual({ data: detail });
    const query = String(prisma.$queryRawUnsafe.mock.calls[0]?.[0]);
    expect(query).toContain('capacity_allocations');
    expect(query).toContain('departure_meeting_points');
    expect(query).not.toContain('booking_participants');
    expect(query).not.toContain('identity_reference_ciphertext');
  });

  it('rejects invalid Departure IDs and returns not found for unknown IDs', async () => {
    await expect(service.get('not-a-uuid')).rejects.toBeInstanceOf(BadRequestException);
    await expect(service.get('11111111-1111-4111-8111-111111111111')).rejects.toBeInstanceOf(
      NotFoundException,
    );
    expect(prisma.$queryRawUnsafe).toHaveBeenCalledOnce();
  });

  it('returns departure schedule and derived available capacity from the query projection', async () => {
    const row = {
      id: 'departure-1',
      departureReference: 'DEP-001',
      productSlug: 'trip-a',
      capacityTotal: 12,
      capacityAllocated: 4,
      capacityAvailable: 8,
    };
    prisma.$queryRawUnsafe.mockResolvedValueOnce([row]);
    await expect(service.list({ status: 'OPEN' })).resolves.toEqual({ data: [row] });
    expect(prisma.$queryRawUnsafe).toHaveBeenCalledOnce();
    expect(prisma.$queryRawUnsafe.mock.calls[0]?.[0]).toContain(
      'capacity_total - departure.capacity_allocated',
    );
  });

  it('rejects invalid product/package identifiers and reversed date ranges before querying', async () => {
    await expect(service.list({ product: 'not-a-uuid' })).rejects.toBeInstanceOf(
      BadRequestException,
    );
    await expect(service.list({ pricePackage: 'not-a-uuid' })).rejects.toBeInstanceOf(
      BadRequestException,
    );
    await expect(service.list({ from: '2026-12-22', to: '2026-12-20' })).rejects.toBeInstanceOf(
      BadRequestException,
    );
    expect(prisma.$queryRawUnsafe).not.toHaveBeenCalled();
  });

  it('creates a draft Departure with matching product capacity semantics and an atomic audit/idempotency snapshot', async () => {
    const productId = '11111111-1111-4111-8111-111111111111';
    const packageId = '22222222-2222-4222-8222-222222222222';
    const actorId = '33333333-3333-4333-8333-333333333333';
    const tx = {
      $queryRawUnsafe: vi
        .fn()
        .mockResolvedValueOnce([{ acquired: 1 }])
        .mockResolvedValueOnce([{ id: 'idem-1' }])
        .mockResolvedValueOnce([
          {
            id: productId,
            participationType: 'OPEN_TRIP',
            slug: 'trip-a',
            productTitle: 'Trip A',
          },
        ])
        .mockResolvedValueOnce([{ id: packageId, name: 'Paket A' }])
        .mockResolvedValueOnce([
          {
            id: '44444444-4444-4444-8444-444444444444',
            departureReference: 'DEP-ABC',
            travelProductId: productId,
            pricePackageId: packageId,
            startsAt: new Date('2027-01-10T00:00:00.000Z'),
            endsAt: new Date('2027-01-11T00:00:00.000Z'),
            bookingOpensAt: new Date('2026-12-22T00:00:00.000Z'),
            bookingClosesAt: new Date('2027-01-09T00:00:00.000Z'),
            status: 'DRAFT',
            capacityUnit: 'PARTICIPANT',
            capacityTotal: 12,
            capacityAllocated: 0,
            updatedAt: new Date('2026-12-22T00:00:00.000Z'),
          },
        ]),
      $executeRawUnsafe: vi.fn().mockResolvedValue(1),
    };
    prisma.$transaction.mockImplementation(async (work: (value: typeof tx) => unknown) => work(tx));
    await expect(
      service.create(
        {
          travelProductId: productId,
          pricePackageId: packageId,
          startsAt: '2027-01-10T00:00:00.000Z',
          endsAt: '2027-01-11T00:00:00.000Z',
          bookingOpensAt: '2026-12-22T00:00:00.000Z',
          bookingClosesAt: '2027-01-09T00:00:00.000Z',
          capacityUnit: 'PARTICIPANT',
          capacityTotal: 12,
        },
        'departure-create-1',
        actorId,
        {
          requestId: 'request-1',
          sourceIp: '127.0.0.1',
          userAgent: 'test',
        },
      ),
    ).resolves.toMatchObject({
      data: {
        travelProductId: productId,
        pricePackageId: packageId,
        status: 'DRAFT',
        capacityUnit: 'PARTICIPANT',
        capacityTotal: 12,
        capacityAvailable: 12,
        productTitle: 'Trip A',
      },
    });
    expect(audit.record).toHaveBeenCalledWith(
      tx,
      expect.objectContaining({
        action: 'SCHEDULING_DEPARTURE_CREATED',
        entityType: 'DEPARTURE',
      }),
    );
    expect(tx.$executeRawUnsafe).toHaveBeenCalledOnce();
  });

  it('rejects a PRIVATE_TRIP Departure with GROUP capacity because V1 counts every participant', async () => {
    const tx = {
      $queryRawUnsafe: vi
        .fn()
        .mockResolvedValueOnce([{ acquired: 1 }])
        .mockResolvedValueOnce([{ id: 'idem-1' }])
        .mockResolvedValueOnce([
          {
            id: '11111111-1111-4111-8111-111111111111',
            participationType: 'OPEN_TRIP',
            slug: 'trip-a',
            productTitle: 'Trip A',
          },
        ]),
      $executeRawUnsafe: vi.fn(),
    };
    prisma.$transaction.mockImplementation(async (work: (value: typeof tx) => unknown) => work(tx));
    await expect(
      service.create(
        {
          travelProductId: '11111111-1111-4111-8111-111111111111',
          startsAt: '2027-01-10T00:00:00.000Z',
          endsAt: '2027-01-11T00:00:00.000Z',
          bookingOpensAt: '2026-12-22T00:00:00.000Z',
          bookingClosesAt: '2027-01-09T00:00:00.000Z',
          capacityUnit: 'GROUP',
          capacityTotal: 12,
        },
        'departure-create-2',
        '33333333-3333-4333-8333-333333333333',
        {
          requestId: 'request-2',
        },
      ),
    ).rejects.toBeInstanceOf(UnprocessableEntityException);
    expect(prisma.$transaction).toHaveBeenCalledOnce();
    expect(tx.$queryRawUnsafe).toHaveBeenCalledTimes(3);
    expect(tx.$executeRawUnsafe).not.toHaveBeenCalled();
  });

  it('rejects a package that does not belong to the selected TravelProduct', async () => {
    const tx = {
      $queryRawUnsafe: vi
        .fn()
        .mockResolvedValueOnce([{ acquired: 1 }])
        .mockResolvedValueOnce([{ id: 'idem-1' }])
        .mockResolvedValueOnce([
          {
            id: '11111111-1111-4111-8111-111111111111',
            participationType: 'OPEN_TRIP',
            slug: 'trip-a',
            productTitle: 'Trip A',
          },
        ])
        .mockResolvedValueOnce([]),
      $executeRawUnsafe: vi.fn(),
    };
    prisma.$transaction.mockImplementation(async (work: (value: typeof tx) => unknown) => work(tx));
    await expect(
      service.create(
        {
          travelProductId: '11111111-1111-4111-8111-111111111111',
          pricePackageId: '22222222-2222-4222-8222-222222222222',
          startsAt: '2027-01-10T00:00:00.000Z',
          endsAt: '2027-01-11T00:00:00.000Z',
          bookingOpensAt: '2026-12-22T00:00:00.000Z',
          bookingClosesAt: '2027-01-09T00:00:00.000Z',
          capacityUnit: 'PARTICIPANT',
          capacityTotal: 12,
        },
        'departure-create-3',
        '33333333-3333-4333-8333-333333333333',
        {
          requestId: 'request-3',
        },
      ),
    ).rejects.toBeInstanceOf(NotFoundException);
  });

  it('replaces package-specific MeetingPoint mappings and derives currency from Pricing', async () => {
    const departureId = '11111111-1111-4111-8111-111111111111';
    const productId = '22222222-2222-4222-8222-222222222222';
    const packageId = '33333333-3333-4333-8333-333333333333';
    const meetingPointId = '44444444-4444-4444-8444-444444444444';
    const variantId = '55555555-5555-4555-8555-555555555555';
    const tx = {
      $queryRawUnsafe: vi
        .fn()
        .mockResolvedValueOnce([{ acquired: 1 }])
        .mockResolvedValueOnce([{ id: 'idem-1' }])
        .mockResolvedValueOnce([
          {
            id: departureId,
            travelProductId: productId,
            pricePackageId: null,
            status: 'DRAFT',
            updatedAt: new Date('2026-12-22T00:00:00.000Z'),
          },
        ])
        .mockResolvedValueOnce([{ id: productId, status: 'PUBLISHED' }])
        .mockResolvedValueOnce([
          { id: variantId, travelProductId: productId, pricePackageId: packageId, isActive: true },
        ])
        .mockResolvedValueOnce([
          {
            packageId,
            packageName: 'Paket A',
            currency: 'IDR',
            meetingPointId,
            code: 'MP-A',
            name: 'Meeting Point A',
            address: 'Bekasi',
          },
        ])
        .mockResolvedValueOnce([{ updatedAt: new Date('2026-12-22T00:01:00.000Z') }]),
      $executeRawUnsafe: vi.fn().mockResolvedValue(1),
    };
    prisma.$transaction.mockImplementation(async (work: (value: typeof tx) => unknown) => work(tx));
    await expect(
      service.replaceMeetingPoints(
        departureId,
        {
          expectedUpdatedAt: '2026-12-22T00:00:00.000Z',
          items: [{ pricePackageId: packageId, meetingPointId, itineraryVariantId: variantId }],
        },
        'departure-mapping-1',
        '66666666-6666-4666-8666-666666666666',
        { requestId: 'request-mapping-1' },
      ),
    ).resolves.toMatchObject({
      data: {
        departureId,
        items: [
          {
            pricePackageId: packageId,
            packageName: 'Paket A',
            meetingPointId,
            code: 'MP-A',
            itineraryVariantId: variantId,
          },
        ],
      },
    });
    expect(tx.$executeRawUnsafe).toHaveBeenCalledTimes(3);
    expect(tx.$executeRawUnsafe.mock.calls[1]?.[7]).toBe('IDR');
    expect(String(tx.$executeRawUnsafe.mock.calls[1]?.[0])).toContain('price_adjustment, currency');
    expect(audit.record).toHaveBeenCalledWith(
      tx,
      expect.objectContaining({
        action: 'SCHEDULING_DEPARTURE_MEETING_POINTS_REPLACED',
        entityType: 'DEPARTURE',
      }),
    );
  });

  it('rejects duplicate package/MeetingPoint tuples before opening a transaction', async () => {
    await expect(
      service.replaceMeetingPoints(
        '11111111-1111-4111-8111-111111111111',
        {
          expectedUpdatedAt: '2026-12-22T00:00:00.000Z',
          items: [
            {
              pricePackageId: '22222222-2222-4222-8222-222222222222',
              meetingPointId: '33333333-3333-4333-8333-333333333333',
            },
            {
              pricePackageId: '22222222-2222-4222-8222-222222222222',
              meetingPointId: '33333333-3333-4333-8333-333333333333',
            },
          ],
        },
        'duplicate-mapping',
        '44444444-4444-4444-8444-444444444444',
        { requestId: 'request-duplicate' },
      ),
    ).rejects.toMatchObject({ response: { code: 'DEPARTURE_MEETING_POINT_DUPLICATE' } });
    expect(prisma.$transaction).not.toHaveBeenCalled();
  });
});
