import { BadRequestException, NotFoundException } from '@nestjs/common';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { DeparturePublicService } from '../../../../src/modules/scheduling/departure-public.service.js';

describe('DeparturePublicService', () => {
  const prisma = { $queryRawUnsafe: vi.fn() };
  let service: DeparturePublicService;

  beforeEach(() => {
    vi.resetAllMocks();
    prisma.$queryRawUnsafe.mockResolvedValue([]);
    service = new DeparturePublicService(prisma as never);
  });

  it('lists only live-bookable Departure options pinned to the published product snapshot', async () => {
    const row = {
      departureId: '11111111-1111-4111-8111-111111111111',
      capacityAvailable: 4,
      packages: [{ pricePackageId: '22222222-2222-4222-8222-222222222222', meetingPoints: [] }],
    };
    prisma.$queryRawUnsafe.mockResolvedValueOnce([row]);
    await expect(service.list({})).resolves.toEqual({ data: [row] });
    const query = String(prisma.$queryRawUnsafe.mock.calls[0]?.[0]);
    expect(query).toContain("revision.publication_state = 'PUBLISHED'");
    expect(query).toContain("revision.content_snapshot->'packages'");
    expect(query).toContain("published_package.value->'meetingPoints'");
    expect(query).toContain("published_package.value->'itineraries'");
    expect(query).toContain('departure.booking_opens_at <= statement_timestamp()');
    expect(query).toContain('departure.booking_closes_at > statement_timestamp()');
    expect(query).toContain('departure.capacity_total > departure.capacity_allocated');
    expect(query).toContain("departure.capacity_unit = 'PARTICIPANT'");
    expect(query).toContain("departure.status = 'PUBLISHED'");
    expect(query).not.toContain('booking_participants');
    expect(query).not.toContain('identity_reference_ciphertext');
    expect(query).not.toContain('capacity_allocations');
  });

  it('checks participant count against a tier in the published snapshot and current price rows', async () => {
    const departureId = '11111111-1111-4111-8111-111111111111';
    const packageId = '22222222-2222-4222-8222-222222222222';
    prisma.$queryRawUnsafe.mockResolvedValueOnce([{ eligible: true }]);

    await expect(service.hasEligibleParticipantCount(departureId, [packageId], 3)).resolves.toBe(
      true,
    );

    const [sql, actualDepartureId, packageIds, participantCount] =
      prisma.$queryRawUnsafe.mock.calls[0]!;
    expect(String(sql)).toContain('price_package_tiers');
    expect(String(sql)).toContain("published_tier.value->>'minParticipants'");
    expect(String(sql)).toContain("published_tier.value->>'unitAmount'");
    expect(String(sql)).toContain("published_package.value->>'currency'");
    expect(String(sql)).toContain('capacity_total > departure.capacity_allocated');
    expect(String(sql)).toContain("departure.capacity_unit = 'PARTICIPANT'");
    expect(String(sql)).toContain("product.availability_status = 'ON'");
    expect([actualDepartureId, packageIds, participantCount]).toEqual([
      departureId,
      [packageId],
      3,
    ]);
  });

  it('rejects invalid participant-tier inputs before querying', async () => {
    await expect(
      service.hasEligibleParticipantCount('invalid', ['22222222-2222-4222-8222-222222222222'], 2),
    ).rejects.toBeInstanceOf(BadRequestException);
    await expect(
      service.hasEligibleParticipantCount('11111111-1111-4111-8111-111111111111', [], 2),
    ).rejects.toBeInstanceOf(BadRequestException);
    await expect(
      service.hasEligibleParticipantCount(
        '11111111-1111-4111-8111-111111111111',
        ['22222222-2222-4222-8222-222222222222'],
        0,
      ),
    ).rejects.toBeInstanceOf(BadRequestException);
    expect(prisma.$queryRawUnsafe).not.toHaveBeenCalled();
  });

  it('rejects invalid filters before querying', async () => {
    await expect(service.list({ travelProductId: 'not-a-uuid' })).rejects.toBeInstanceOf(
      BadRequestException,
    );
    await expect(service.list({ packageId: 'not-a-uuid' })).rejects.toBeInstanceOf(
      BadRequestException,
    );
    await expect(service.list({ from: 'not-a-date' })).rejects.toBeInstanceOf(BadRequestException);
    await expect(service.list({ from: '2027-02-01', to: '2027-01-01' })).rejects.toBeInstanceOf(
      BadRequestException,
    );
    expect(prisma.$queryRawUnsafe).not.toHaveBeenCalled();
  });

  it('returns not found for a Departure that is not currently bookable', async () => {
    await expect(service.get('11111111-1111-4111-8111-111111111111')).rejects.toBeInstanceOf(
      NotFoundException,
    );
    await expect(service.get('invalid')).rejects.toBeInstanceOf(BadRequestException);
  });
});
