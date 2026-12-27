import { afterEach, describe, expect, it, vi } from 'vitest';
import { CreateBookingService } from './create-booking.service.js';

const service = Object.create(CreateBookingService.prototype) as CreateBookingService;
const assertParticipantEligibility = Reflect.get(service, 'assertParticipantEligibility') as (
  body: { participants: Array<{ dateOfBirth: string }> }, now: Date,
) => void;
function thrownBy(run: () => void): unknown {
  try { run(); } catch (error) { return error; }
  return undefined;
}

const lockDeparture = Reflect.get(service, 'lockDeparture') as (
  tx: { $queryRawUnsafe: (sql: string, ...args: unknown[]) => Promise<unknown[]> }, id: string,
) => Promise<unknown>;

afterEach(() => vi.useRealTimers());

describe('CreateBookingService Jakarta/database time boundaries', () => {
  it('uses the Jakarta calendar birthday for the minimum age of 17', () => {
    const participant = { participants: [{ dateOfBirth: '2009-12-25' }] };
    expect(thrownBy(() => assertParticipantEligibility(participant, new Date('2026-12-24T16:59:59.999Z'))))
      .toMatchObject({ response: { code: 'PARTICIPANT_MINIMUM_AGE_NOT_MET' } });
    expect(() => assertParticipantEligibility(participant, new Date('2026-12-24T17:00:00.000Z')))
      .not.toThrow();
    expect(() => assertParticipantEligibility(participant, new Date('2026-12-24T17:00:00.000Z')))
      .not.toThrow();
  });

  it('uses PostgreSQL time, not a skewed application clock, for Departure eligibility', async () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2027-01-07T17:00:00.000Z'));
    const serverNow = new Date('2027-01-06T17:00:00.000Z');
    const query = vi.fn().mockResolvedValue([{
      id: '11111111-1111-4111-8111-111111111111',
      travel_product_id: '22222222-2222-4222-8222-222222222222',
      participation_type: 'OPEN_TRIP', departure_status: 'PUBLISHED', product_status: 'PUBLISHED',
      availability_status: 'ON', capacity_unit: 'PARTICIPANT',
      starts_at: new Date('2027-01-10T03:00:00.000Z'), ends_at: new Date('2027-01-10T10:00:00.000Z'),
      booking_opens_at: new Date('2026-12-01T00:00:00.000Z'),
      booking_closes_at: new Date('2027-01-09T16:59:59.000Z'),
      capacity_total: 10, capacity_allocated: 0, content_snapshot: {}, server_now: serverNow,
    }]);
    await expect(lockDeparture.call(service, { $queryRawUnsafe: query }, '11111111-1111-4111-8111-111111111111'))
      .resolves.toMatchObject({ server_now: serverNow });
    expect(query.mock.calls[0]?.[0]).toContain('clock_timestamp() AS server_now');
  });

  it('fails closed when PostgreSQL time is unavailable', async () => {
    const query = vi.fn().mockResolvedValue([{
      id: '11111111-1111-4111-8111-111111111111',
      travel_product_id: '22222222-2222-4222-8222-222222222222',
      participation_type: 'OPEN_TRIP', departure_status: 'PUBLISHED', product_status: 'PUBLISHED',
      availability_status: 'ON', capacity_unit: 'PARTICIPANT',
      starts_at: new Date('2027-01-10T03:00:00.000Z'), ends_at: new Date('2027-01-10T10:00:00.000Z'),
      booking_opens_at: new Date('2026-12-01T00:00:00.000Z'),
      booking_closes_at: new Date('2027-01-09T16:59:59.000Z'),
      capacity_total: 10, capacity_allocated: 0, content_snapshot: {}, server_now: null,
    }]);
    await expect(lockDeparture.call(service, { $queryRawUnsafe: query }, '11111111-1111-4111-8111-111111111111'))
      .rejects.toMatchObject({ response: { code: 'BOOKING_DATABASE_TIME_UNAVAILABLE' } });
  });
});
