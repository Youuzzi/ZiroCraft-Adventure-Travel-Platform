import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { PrismaService } from '@zirocraft/database';
import { DeparturePublicService } from '../../../../src/modules/scheduling/departure-public.service.js';

const enabled = Boolean(process.env.DATABASE_URL);
const productId = randomUUID();
const revisionId = randomUUID();
const packageId = randomUUID();
const tierId = randomUUID();
const meetingPointId = randomUUID();
const itineraryId = randomUUID();
const departureId = randomUUID();
const mappingId = randomUUID();
const legacyGroupDepartureId = randomUUID();
const legacyGroupMappingId = randomUUID();
const slug = 'public-departure-' + productId;
const reference = 'PUB-' + productId.replaceAll('-', '').slice(0, 20);
const snapshot = {
  schemaVersion: 1,
  templateVersion: 1,
  content: { title: 'Public Departure Integration', description: 'Published snapshot fixture.' },
  destinations: [],
  experienceCategories: [],
  packages: [
    {
      id: packageId,
      code: 'A',
      name: 'Paket Publik A',
      currency: 'IDR',
      tiers: [{ id: tierId, minParticipants: 1, maxParticipants: 10, unitAmount: '100000.00' }],
      meetingPoints: [
        {
          id: meetingPointId,
          code: 'MP-PUBLIC',
          name: 'Meeting Point Publik',
          address: 'Bekasi',
          additionalFeePerParticipant: '0.00',
          currency: 'IDR',
        },
      ],
      itineraries: [
        { id: itineraryId, title: 'Itinerary Publik', summary: null, durationDays: 1, days: [] },
      ],
    },
  ],
};

describe.skipIf(!enabled)('DeparturePublicService PostgreSQL integration', () => {
  const db = enabled ? new PrismaService() : (undefined as unknown as PrismaService);
  let service: DeparturePublicService;

  beforeAll(async () => {
    await db.$connect();
    service = new DeparturePublicService(db);
    await db.$transaction(async (tx) => {
      // Build a coherent published fixture while bypassing unrelated source lifecycle
      // triggers. The public read query itself runs with normal constraints/triggers.
      await tx.$executeRawUnsafe("SET LOCAL session_replication_role = 'replica'");
      await tx.$executeRaw`
        INSERT INTO travel_products (id, slug, participation_type, status)
        VALUES (${productId}::uuid, ${slug}, 'OPEN_TRIP', 'DRAFT')
      `;
      await tx.$executeRaw`
        INSERT INTO travel_product_revisions (
          id, travel_product_id, revision_number, content_snapshot, publication_state, published_at
        ) VALUES (
          ${revisionId}::uuid, ${productId}::uuid, 1, ${JSON.stringify(snapshot)}::jsonb, 'PUBLISHED', clock_timestamp()
        )
      `;
      await tx.$executeRaw`
        UPDATE travel_products SET published_revision_id = ${revisionId}::uuid, status = 'PUBLISHED'
        WHERE id = ${productId}::uuid
      `;
      await tx.$executeRaw`
        INSERT INTO price_packages (
          id, travel_product_id, code, name, pricing_mode, pricing_unit,
          min_participants, max_participants, base_amount, currency,
          is_public, is_active, valid_from
        ) VALUES (
          ${packageId}::uuid, ${productId}::uuid, 'A', 'Paket Publik A',
          'TIERED', 'PER_PARTICIPANT', 1, 10, 100000, 'IDR',
          TRUE, TRUE, clock_timestamp() - INTERVAL '1 day'
        )
      `;
      await tx.$executeRaw`
        INSERT INTO price_package_tiers (
          id, price_package_id, min_participants, max_participants, base_amount, currency
        ) VALUES (${tierId}::uuid, ${packageId}::uuid, 1, 10, 100000, 'IDR')
      `;
      await tx.$executeRaw`
        INSERT INTO meeting_points (id, code, name, address, is_active)
        VALUES (${meetingPointId}::uuid, 'MP-PUBLIC', 'Meeting Point Publik', 'Bekasi', TRUE)
      `;
      await tx.$executeRaw`
        INSERT INTO package_meeting_point_prices (price_package_id, meeting_point_id, amount, currency)
        VALUES (${packageId}::uuid, ${meetingPointId}::uuid, 0, 'IDR')
      `;
      await tx.$executeRaw`
        INSERT INTO itinerary_variants (
          id, travel_product_id, price_package_id, title, duration_days, is_active
        ) VALUES (${itineraryId}::uuid, ${productId}::uuid, ${packageId}::uuid, 'Itinerary Publik', 1, TRUE)
      `;
      await tx.$executeRaw`
        INSERT INTO departures (
          id, departure_reference, travel_product_id, price_package_id, starts_at, ends_at,
          booking_opens_at, booking_closes_at, status, capacity_unit, capacity_total, capacity_allocated
        ) VALUES (
          ${departureId}::uuid, ${reference}, ${productId}::uuid, NULL,
          clock_timestamp() + INTERVAL '10 days', clock_timestamp() + INTERVAL '11 days',
          clock_timestamp() - INTERVAL '1 day', clock_timestamp() + INTERVAL '1 day',
          'PUBLISHED', 'PARTICIPANT', 10, 2
        ), (
          ${legacyGroupDepartureId}::uuid, ${'LEG-GRP-' + productId.replaceAll('-', '').slice(0, 12)}, ${productId}::uuid, NULL,
          clock_timestamp() + INTERVAL '10 days', clock_timestamp() + INTERVAL '11 days',
          clock_timestamp() - INTERVAL '1 day', clock_timestamp() + INTERVAL '1 day',
          'PUBLISHED', 'GROUP', 10, 0
        )
      `;
      await tx.$executeRaw`
        INSERT INTO departure_meeting_points (
          id, departure_id, meeting_point_id, travel_product_id, price_package_id,
          itinerary_variant_id, price_adjustment, currency
        ) VALUES (
          ${mappingId}::uuid, ${departureId}::uuid, ${meetingPointId}::uuid,
          ${productId}::uuid, ${packageId}::uuid, ${itineraryId}::uuid, 0, 'IDR'
        ), (
          ${legacyGroupMappingId}::uuid, ${legacyGroupDepartureId}::uuid, ${meetingPointId}::uuid,
          ${productId}::uuid, ${packageId}::uuid, ${itineraryId}::uuid, 0, 'IDR'
        )
      `;
    });
  });

  afterAll(async () => {
    await db.$transaction(async (tx) => {
      await tx.$executeRawUnsafe("SET LOCAL session_replication_role = 'replica'");
      await tx.$executeRaw`DELETE FROM departure_meeting_points WHERE id = ANY(ARRAY[${mappingId}::uuid, ${legacyGroupMappingId}::uuid])`;
      await tx.$executeRaw`DELETE FROM departures WHERE id = ANY(ARRAY[${departureId}::uuid, ${legacyGroupDepartureId}::uuid])`;
      await tx.$executeRaw`DELETE FROM itinerary_variants WHERE id = ${itineraryId}::uuid`;
      await tx.$executeRaw`DELETE FROM package_meeting_point_prices WHERE price_package_id = ${packageId}::uuid`;
      await tx.$executeRaw`DELETE FROM price_package_tiers WHERE id = ${tierId}::uuid`;
      await tx.$executeRaw`
        UPDATE travel_products SET published_revision_id = NULL, status = 'DRAFT' WHERE id = ${productId}::uuid
      `;
      await tx.$executeRaw`DELETE FROM travel_product_revisions WHERE id = ${revisionId}::uuid`;
      await tx.$executeRaw`DELETE FROM price_packages WHERE id = ${packageId}::uuid`;
      await tx.$executeRaw`DELETE FROM meeting_points WHERE id = ${meetingPointId}::uuid`;
      await tx.$executeRaw`DELETE FROM travel_products WHERE id = ${productId}::uuid`;
    });
    await db.$disconnect();
  });

  it('returns a bookable published Departure with only snapshot-backed package options', async () => {
    const result = await service.get(departureId);
    expect(result.data.departureId).toBe(departureId);
    expect(result.data.productTitle).toBe('Public Departure Integration');
    expect(result.data.capacityAvailable).toBe(8);
    expect(result.data.packages).toEqual([
      {
        pricePackageId: packageId,
        code: 'A',
        name: 'Paket Publik A',
        currency: 'IDR',
        meetingPoints: [
          {
            meetingPointId,
            code: 'MP-PUBLIC',
            name: 'Meeting Point Publik',
            address: 'Bekasi',
            itineraryVariantId: itineraryId,
          },
        ],
      },
    ]);
    expect(JSON.stringify(result)).not.toContain('capacity_allocations');
    expect(JSON.stringify(result)).not.toContain('identity_reference_ciphertext');
    expect(JSON.stringify(result)).not.toContain('participant_id');
  });

  it('does not expose legacy GROUP Departure to public listing, detail, or participant-count checks', async () => {
    await expect(service.get(legacyGroupDepartureId)).rejects.toMatchObject({
      response: { code: 'DEPARTURE_NOT_FOUND' },
    });
    await expect(
      service.hasEligibleParticipantCount(legacyGroupDepartureId, [packageId], 2),
    ).resolves.toBe(false);
    const listed = await service.list({ travelProductId: productId });
    expect(listed.data.map((item) => item.departureId)).toContain(departureId);
    expect(listed.data.map((item) => item.departureId)).not.toContain(legacyGroupDepartureId);
  });

  it('applies product/package/date filters to public list', async () => {
    const result = await service.list({
      travelProductId: productId,
      packageId,
      from: new Date(Date.now() + 9 * 24 * 60 * 60 * 1000).toISOString(),
      to: new Date(Date.now() + 15 * 24 * 60 * 60 * 1000).toISOString(),
    });
    expect(result.data.map((row) => row.departureId)).toContain(departureId);
  });

  it('does not expose a mapping without an active itinerary variant', async () => {
    await db.$executeRaw`
      UPDATE departure_meeting_points SET itinerary_variant_id = NULL
      WHERE id = ${mappingId}::uuid
    `;
    await expect(service.get(departureId)).rejects.toMatchObject({
      response: { code: 'DEPARTURE_NOT_FOUND' },
    });
    await db.$executeRaw`
      UPDATE departure_meeting_points SET itinerary_variant_id = ${itineraryId}::uuid
      WHERE id = ${mappingId}::uuid
    `;
  });
});
