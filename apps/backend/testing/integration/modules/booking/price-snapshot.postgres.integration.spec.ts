import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { PrismaService } from '@zirocraft/database';
import { BookingPriceCalculator } from '../../../../src/modules/booking/price-calculator.js';
import { BookingPriceSnapshotService } from '../../../../src/modules/booking/price-snapshot.service.js';

const enabled = Boolean(process.env.DATABASE_URL);
const productId = randomUUID();
const departureId = randomUUID();
const bookingId = randomUUID();
const packageId = randomUUID();
const meetingPointId = randomUUID();
const addOnId = randomUUID();
const participantIds = [randomUUID(), randomUUID()];

describe.skipIf(!enabled)('BookingPriceSnapshotService PostgreSQL integration', () => {
  const db = enabled ? new PrismaService() : (undefined as unknown as PrismaService);
  const service = new BookingPriceSnapshotService();

  beforeAll(async () => {
    await db.$connect();
    await db.$transaction(async (tx) => {
      await tx.$executeRawUnsafe("SET LOCAL session_replication_role = 'replica'");
      await tx.$executeRawUnsafe(
        'INSERT INTO travel_products (id, slug, participation_type, status) VALUES ($1::uuid, $2, $3, $4)',
        productId,
        'price-snapshot-' + productId,
        'OPEN_TRIP',
        'DRAFT',
      );
      await tx.$executeRawUnsafe(
        'INSERT INTO departures (id, departure_reference, travel_product_id, price_package_id, starts_at, ends_at, booking_opens_at, booking_closes_at, status, capacity_unit, capacity_total, capacity_allocated) ' +
          "VALUES ($1::uuid, $2, $3::uuid, NULL, clock_timestamp() + INTERVAL '2 days', clock_timestamp() + INTERVAL '3 days', clock_timestamp() - INTERVAL '1 day', clock_timestamp() + INTERVAL '1 day', 'PUBLISHED', 'PARTICIPANT', 10, 0)",
        departureId,
        'SNAP-' + productId.slice(0, 20),
        productId,
      );
      await tx.$executeRawUnsafe(
        'INSERT INTO bookings (id, booking_reference, booker_id, travel_product_id, departure_id, price_package_id, meeting_point_id, status, participation_type_snapshot, participant_count, currency, grand_total) ' +
          "VALUES ($1::uuid, $2, $3::uuid, $4::uuid, $5::uuid, $6::uuid, $7::uuid, 'PENDING_PAYMENT', 'OPEN_TRIP', 2, 'IDR', 280000)",
        bookingId,
        'BKG-SNAP-' + productId.slice(0, 12),
        randomUUID(),
        productId,
        departureId,
        packageId,
        meetingPointId,
      );
      await tx.$executeRawUnsafe(
        'INSERT INTO booking_participants (id, participant_reference, booking_id, full_name, status, intake_schema_version) VALUES ' +
          "($1::uuid, $2, $3::uuid, 'Peserta Satu', 'ACTIVE', 0), " +
          "($4::uuid, $5, $3::uuid, 'Peserta Dua', 'ACTIVE', 0)",
        participantIds[0],
        'P-' + participantIds[0]!.slice(0, 12),
        bookingId,
        participantIds[1],
        'P-' + participantIds[1]!.slice(0, 12),
      );
      await tx.$executeRawUnsafe(
        "INSERT INTO add_ons (id, code, name, pricing_unit, base_amount, currency, is_active) VALUES ($1::uuid, $2, $3, $4, 50000, 'IDR', TRUE)",
        addOnId,
        'ADDON-' + productId.slice(0, 12),
        'Dokumentasi',
        'PER_BOOKING',
      );
    });
  });

  afterAll(async () => {
    await db.$transaction(async (tx) => {
      await tx.$executeRawUnsafe("SET LOCAL session_replication_role = 'replica'");
      await tx.$executeRawUnsafe(
        'DELETE FROM booking_price_snapshot_lines WHERE booking_id = $1::uuid',
        bookingId,
      );
      await tx.$executeRawUnsafe(
        'DELETE FROM booking_add_ons WHERE booking_id = $1::uuid',
        bookingId,
      );
      await tx.$executeRawUnsafe(
        'DELETE FROM booking_price_snapshots WHERE booking_id = $1::uuid',
        bookingId,
      );
      await tx.$executeRawUnsafe(
        'DELETE FROM booking_participants WHERE booking_id = $1::uuid',
        bookingId,
      );
      await tx.$executeRawUnsafe('DELETE FROM bookings WHERE id = $1::uuid', bookingId);
      await tx.$executeRawUnsafe('DELETE FROM departures WHERE id = $1::uuid', departureId);
      await tx.$executeRawUnsafe('DELETE FROM add_ons WHERE id = $1::uuid', addOnId);
      await tx.$executeRawUnsafe('DELETE FROM travel_products WHERE id = $1::uuid', productId);
    });
    await db.$disconnect();
  });

  it('persists the price header, participant-scoped lines and only selected AddOns', async () => {
    const calculation = new BookingPriceCalculator().calculate({
      participants: participantIds.map((id) => ({ id })),
      packageTier: {
        id: packageId,
        name: 'Paket A',
        unitAmount: '100000.00',
        currency: 'IDR',
      },
      meetingPoint: {
        id: meetingPointId,
        name: 'Meeting Point',
        feePerParticipant: '15000.00',
        currency: 'IDR',
      },
      addOns: [
        {
          addOnId,
          productAddOnId: randomUUID(),
          name: 'Dokumentasi',
          pricingUnit: 'PER_BOOKING',
          quantity: 1,
          unitAmount: '50000.00',
          currency: 'IDR',
          minQuantity: 0,
          maxQuantity: 1,
        },
      ],
    });

    const result = await db.$transaction((tx) => service.create(tx, bookingId, calculation));
    expect(result).toEqual({ priceSnapshotId: expect.any(String), lineCount: 5, addOnCount: 1 });

    const headers = await db.$queryRawUnsafe<
      Array<{ currency: string; grand_total: string; snapshot_data: { schemaVersion: number } }>
    >(
      'SELECT currency, grand_total::text AS grand_total, snapshot_data FROM booking_price_snapshots WHERE id = $1::uuid',
      result.priceSnapshotId,
    );
    const lines = await db.$queryRawUnsafe<
      Array<{ allocation_scope: string; participant_id: string | null }>
    >(
      'SELECT allocation_scope, participant_id::text AS participant_id FROM booking_price_snapshot_lines WHERE price_snapshot_id = $1::uuid',
      result.priceSnapshotId,
    );
    const addOns = await db.$queryRawUnsafe<Array<{ quantity: number; line_total: string }>>(
      'SELECT quantity, line_total::text AS line_total FROM booking_add_ons WHERE booking_id = $1::uuid',
      bookingId,
    );

    expect(headers[0]).toMatchObject({
      currency: 'IDR',
      grand_total: '280000.00',
      snapshot_data: { schemaVersion: 1 },
    });
    expect(lines).toHaveLength(5);
    expect(lines.filter((line) => line.allocation_scope === 'PARTICIPANT')).toHaveLength(4);
    expect(
      lines.filter(
        (line) => line.allocation_scope === 'BOOKING_SHARED' && line.participant_id === null,
      ),
    ).toHaveLength(1);
    expect(addOns).toEqual([{ quantity: 1, line_total: '50000.00' }]);
  });
});
