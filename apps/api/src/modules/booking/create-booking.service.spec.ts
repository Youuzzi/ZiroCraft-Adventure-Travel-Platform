import { describe, expect, it } from 'vitest';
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
