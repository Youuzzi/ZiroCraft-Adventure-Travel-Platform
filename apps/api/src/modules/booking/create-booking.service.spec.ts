import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { PublicAccessGrantService } from '../public-access/public-access-grant.service.js';
import { CreateBookingService } from './create-booking.service.js';

describe('CreateBookingService destination address policy', () => {
  const service = Object.create(CreateBookingService.prototype) as CreateBookingService;
  const registeredAddressRequired = Reflect.get(service, 'registeredAddressRequired') as (snapshot: Record<string, unknown>) => boolean;

  it('requires an address when any published destination requires SIMAKSI address', () => {
    expect(registeredAddressRequired({
      destinations: [
        { id: 'destination-a', registeredAddressPolicy: 'NOT_REQUIRED' },
        { id: 'destination-b', registeredAddressPolicy: 'REQUIRED' },
      ],
    })).toBe(true);
  });

  it('does not require an address when all published destinations explicitly do not require it', () => {
    expect(registeredAddressRequired({
      destinations: [
        { id: 'destination-a', registeredAddressPolicy: 'NOT_REQUIRED' },
        { id: 'destination-b', registeredAddressPolicy: 'NOT_REQUIRED' },
      ],
    })).toBe(false);
  });

  it('allows products without destination relations', () => {
    expect(registeredAddressRequired({ destinations: [] })).toBe(false);
  });

  it('fails closed when a destination policy is missing or unverified', () => {
    expect(() => registeredAddressRequired({
      destinations: [{ id: 'destination-a', registeredAddressPolicy: 'UNVERIFIED' }],
    })).toThrowError();
    expect(() => registeredAddressRequired({
      destinations: [{ id: 'destination-a' }],
    })).toThrowError();
    expect(() => registeredAddressRequired({})).toThrowError();
  });
});

describe('Booking public access grant compatibility', () => {
  const bookingService = Object.create(CreateBookingService.prototype) as CreateBookingService;
  const accessService = Object.create(PublicAccessGrantService.prototype) as PublicAccessGrantService;

  beforeEach(() => {
    process.env.PUBLIC_ACCESS_TOKEN_HMAC_KEY = 'booking-access-test-key-at-least-32-bytes';
  });

  afterEach(() => {
    delete process.env.PUBLIC_ACCESS_TOKEN_HMAC_KEY;
  });

  it('uses the same HMAC digest for booking creation and subsequent public access validation', () => {
    const createHash = Reflect.get(bookingService, 'hashAccessToken') as (token: string) => string;
    const digest = Reflect.get(accessService, 'digest') as (token: string, scope: string) => string;
    expect(createHash.call(bookingService, 'booking-access-token')).toBe(
      digest.call(accessService, 'booking-access-token', 'booking'),
    );
  });
});
