import { describe, expect, it } from 'vitest';
import { CreateBookingService } from './create-booking.service.js';

describe('CreateBookingService participant address requirement', () => {
  const service = Object.create(CreateBookingService.prototype) as CreateBookingService;
  const registeredAddressRequired = Reflect.get(service, 'registeredAddressRequired') as (snapshot: Record<string, unknown>) => boolean;

  it('uses the published Trip requirement when enabled', () => {
    expect(registeredAddressRequired({ participantRequirements: { registeredAddressRequired: true } })).toBe(true);
  });

  it('allows an optional address when the published Trip requirement is disabled', () => {
    expect(registeredAddressRequired({ participantRequirements: { registeredAddressRequired: false } })).toBe(false);
  });

  it('defaults older published snapshots without the setting to optional', () => {
    expect(registeredAddressRequired({ destinations: [{ id: 'legacy-destination' }] })).toBe(false);
  });

  it('rejects malformed requirement data instead of trusting a client flag', () => {
    expect(() => registeredAddressRequired({ participantRequirements: { registeredAddressRequired: 'true' } })).toThrowError();
  });
});
