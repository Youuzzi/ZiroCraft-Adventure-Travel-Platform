import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { PrismaService } from '@zirocraft/database';
import { PublicAccessGrantService } from '../../../../src/modules/public-access/grant.service.js';
import { BookingReadService } from '../../../../src/modules/booking/admin-read.service.js';
import { BookingPublicReadService } from '../../../../src/modules/booking/public-read.service.js';

const enabled = Boolean(process.env.DATABASE_URL);
const productId = randomUUID();
const departureId = randomUUID();
const bookerId = randomUUID();
const bookingId = randomUUID();
const bookingReference = 'DETAIL-' + bookingId.slice(0, 8).toUpperCase();
const obligationId = randomUUID();
const priceSnapshotId = randomUUID();
const refundSnapshotId = randomUUID();
const publicAccess = new PublicAccessGrantService();
const previousAccessKey = process.env.PUBLIC_ACCESS_TOKEN_HMAC_KEY;
let publicAccessToken = '';

describe.skipIf(!enabled)('Booking admin detail PostgreSQL integration', () => {
  const db = enabled ? new PrismaService() : (undefined as unknown as PrismaService);
  const service = new BookingReadService(db, { decrypt: () => 'should-not-be-called' } as never);
  const publicService = new BookingPublicReadService(db, publicAccess);

  beforeAll(async () => {
    process.env.PUBLIC_ACCESS_TOKEN_HMAC_KEY = Buffer.alloc(32, 17).toString('base64');
    await db.$connect();
    await db.$transaction(async (tx) => {
      await tx.$executeRawUnsafe("SET LOCAL session_replication_role = 'replica'");
      await tx.$executeRawUnsafe(
        'INSERT INTO travel_products (id, slug, participation_type, status) VALUES ($1::uuid, $2, $3, $4)',
        productId,
        'booking-detail-' + productId,
        'OPEN_TRIP',
        'DRAFT',
      );
      await tx.$executeRawUnsafe(
        'INSERT INTO departures (id, departure_reference, travel_product_id, price_package_id, starts_at, ends_at, booking_opens_at, booking_closes_at, status, capacity_unit, capacity_total, capacity_allocated) ' +
          "VALUES ($1::uuid, $2, $3::uuid, NULL, NOW() + INTERVAL '10 days', NOW() + INTERVAL '11 days', NOW() - INTERVAL '1 day', NOW() + INTERVAL '1 day', 'PUBLISHED', 'PARTICIPANT', 10, 0)",
        departureId,
        'DEP-' + departureId.slice(0, 8),
        productId,
      );
      await tx.$executeRawUnsafe(
        'INSERT INTO bookers (id, full_name) VALUES ($1::uuid, $2)',
        bookerId,
        'Detail Integration Booker',
      );
      await tx.$executeRawUnsafe(
        'INSERT INTO bookings (id, booking_reference, booker_id, travel_product_id, departure_id, price_package_id, meeting_point_id, status, participation_type_snapshot, participant_count, currency, grand_total, confirmed_at) ' +
          "VALUES ($1::uuid, $2, $3::uuid, $4::uuid, $5::uuid, $6::uuid, $7::uuid, 'CONFIRMED', 'OPEN_TRIP', 2, 'IDR', 2000000, NOW())",
        bookingId,
        bookingReference,
        bookerId,
        productId,
        departureId,
        randomUUID(),
        randomUUID(),
      );
      await tx.$executeRawUnsafe(
        'INSERT INTO booking_price_snapshots (id, booking_id, currency, subtotal, discount_total, fee_total, tax_total, grand_total, snapshot_data) ' +
          "VALUES ($1::uuid, $2::uuid, 'IDR', 2000000, 0, 0, 0, 2000000, $3::jsonb)",
        priceSnapshotId,
        bookingId,
        JSON.stringify({
          schemaVersion: 1,
          sourceSnapshot: {
            travelProduct: { content: { title: 'Detail Trip Snapshot' } },
            meetingPoint: { name: 'Snapshot Basecamp' },
          },
        }),
      );
      await tx.$executeRawUnsafe(
        'INSERT INTO booking_price_snapshot_lines (price_snapshot_id, booking_id, line_type, description, quantity, unit_amount, line_total) ' +
          "VALUES ($1::uuid, $2::uuid, 'PACKAGE', 'Paket dua peserta', 2, 1000000, 2000000)",
        priceSnapshotId,
        bookingId,
      );
      await tx.$executeRawUnsafe(
        'INSERT INTO booking_refund_policy_snapshots (id, booking_id, policy_code_snapshot, policy_version_snapshot, rules_snapshot, captured_at) ' +
          'VALUES ($1::uuid, $2::uuid, \'NUN_STANDARD\', 1, \'{"timezone":"Asia/Jakarta"}\'::jsonb, NOW())',
        refundSnapshotId,
        bookingId,
      );
      await tx.$executeRawUnsafe(
        'INSERT INTO payment_obligations (id, booking_id, obligation_code, currency, amount_due, payment_plan, status) ' +
          "VALUES ($1::uuid, $2::uuid, $3, 'IDR', 2000000, 'FULL', 'PAID')",
        obligationId,
        bookingId,
        'DETAIL-' + obligationId.slice(0, 8),
      );
      await tx.$executeRawUnsafe(
        'INSERT INTO payment_transactions (transaction_reference, payment_obligation_id, booking_id, payment_stage, amount, currency, received_at) ' +
          "VALUES ($1, $2::uuid, $3::uuid, 'FULL', 2000000, 'IDR', NOW())",
        'TX-' + obligationId.slice(0, 8),
        obligationId,
        bookingId,
      );
      const grant = await publicAccess.issueBookingGrant(
        tx,
        bookingId,
        new Date(Date.now() + 11 * 86_400_000),
        null,
      );
      publicAccessToken = grant.token;
    });
  });

  afterAll(async () => {
    await db.$transaction(async (tx) => {
      await tx.$executeRawUnsafe("SET LOCAL session_replication_role = 'replica'");
      await tx.$executeRawUnsafe(
        'DELETE FROM public_booking_access_grants WHERE booking_id = $1::uuid',
        bookingId,
      );
      await tx.$executeRawUnsafe(
        'DELETE FROM payment_transactions WHERE payment_obligation_id = $1::uuid',
        obligationId,
      );
      await tx.$executeRawUnsafe(
        'DELETE FROM payment_obligations WHERE id = $1::uuid',
        obligationId,
      );
      await tx.$executeRawUnsafe(
        'DELETE FROM booking_price_snapshot_lines WHERE price_snapshot_id = $1::uuid',
        priceSnapshotId,
      );
      await tx.$executeRawUnsafe(
        'DELETE FROM booking_refund_policy_snapshots WHERE id = $1::uuid',
        refundSnapshotId,
      );
      await tx.$executeRawUnsafe(
        'DELETE FROM booking_price_snapshots WHERE id = $1::uuid',
        priceSnapshotId,
      );
      await tx.$executeRawUnsafe('DELETE FROM bookings WHERE id = $1::uuid', bookingId);
      await tx.$executeRawUnsafe('DELETE FROM bookers WHERE id = $1::uuid', bookerId);
      await tx.$executeRawUnsafe('DELETE FROM departures WHERE id = $1::uuid', departureId);
      await tx.$executeRawUnsafe('DELETE FROM travel_products WHERE id = $1::uuid', productId);
    });
    await db.$disconnect();
    if (previousAccessKey === undefined) delete process.env.PUBLIC_ACCESS_TOKEN_HMAC_KEY;
    else process.env.PUBLIC_ACCESS_TOKEN_HMAC_KEY = previousAccessKey;
  });

  it('reads recorded price/refund snapshots and payment aggregate without revealing Booker PII', async () => {
    const result = await service.detail(bookingId);

    expect(result.data).toMatchObject({
      bookingReference,
      trip: { title: 'Detail Trip Snapshot' },
      priceSnapshot: {
        grandTotal: '2000000.00',
        source: { meetingPoint: { name: 'Snapshot Basecamp' } },
        lines: [{ description: 'Paket dua peserta', lineTotal: '2000000.00' }],
      },
      refundPolicySnapshot: { code: 'NUN_STANDARD', rules: { timezone: 'Asia/Jakarta' } },
      payment: { plan: 'FULL', paidAmount: '2000000.00', remainingAmount: '0.00' },
    });
    expect(JSON.stringify(result)).not.toContain('Detail Integration Booker');
  });

  it('authorizes the public summary through the booking grant and returns safe snapshot/payment data', async () => {
    const result = await publicService.summary(bookingReference, publicAccessToken);

    expect(result.data).toMatchObject({
      bookingReference,
      trip: { title: 'Detail Trip Snapshot' },
      snapshot: { meetingPoint: { name: 'Snapshot Basecamp' } },
      payment: { plan: 'FULL', status: 'PAID', paidAmount: '2000000.00' },
    });
    expect(JSON.stringify(result)).not.toContain('Detail Integration Booker');
  });
});
