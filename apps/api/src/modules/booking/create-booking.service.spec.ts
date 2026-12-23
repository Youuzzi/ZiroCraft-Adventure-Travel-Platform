import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { PublicAccessGrantService } from '../public-access/public-access-grant.service.js';
import { CreateBookingService } from './create-booking.service.js';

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
