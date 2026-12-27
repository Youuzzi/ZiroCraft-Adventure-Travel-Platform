import { describe, expect, it } from 'vitest';
import { classifyRescheduleRequestWindow, isRescheduleTargetAtOrWithinH3 } from './booking-reschedule.policy.js';

describe('Booking reschedule Jakarta calendar policy', () => {
  const departureStartsAt = new Date('2027-01-20T08:00:00.000Z'); // 15:00 WIB
  const requestAtJakartaDay = (daysBefore: number, hour = 12) => new Date(Date.UTC(2027, 0, 20 - daysBefore, hour - 7, 0));

  it.each([14, 10, 7])('classifies H-%i as NORMAL', daysBefore => {
    expect(classifyRescheduleRequestWindow(requestAtJakartaDay(daysBefore), departureStartsAt)).toBe('NORMAL');
  });
  it.each([6, 3, 0])('classifies H-%i as ADMIN_EXCEPTION', daysBefore => {
    expect(classifyRescheduleRequestWindow(requestAtJakartaDay(daysBefore, daysBefore === 0 ? 8 : 12), departureStartsAt)).toBe('ADMIN_EXCEPTION');
  });
  it.each([15, -1])('rejects H-%i as outside the allowed request window', daysBefore => {
    expect(classifyRescheduleRequestWindow(requestAtJakartaDay(daysBefore), departureStartsAt)).toBe('REJECTED');
  });
  it('uses Jakarta calendar boundaries across midnight', () => {
    const source = new Date('2027-01-20T00:30:00.000Z'); // 07:30 WIB
    expect(classifyRescheduleRequestWindow(new Date('2027-01-13T16:59:00.000Z'), source)).toBe('NORMAL'); // H-7 23:59
    expect(classifyRescheduleRequestWindow(new Date('2027-01-13T17:01:00.000Z'), source)).toBe('ADMIN_EXCEPTION'); // H-6 00:01
  });
  it('requires settlement when target is H-3 or closer by Jakarta calendar date', () => {
    const now = new Date('2027-01-10T16:30:00.000Z'); // Jan 10, 23:30 WIB
    expect(isRescheduleTargetAtOrWithinH3(new Date('2027-01-13T15:30:00.000Z'), now)).toBe(true); // Jan 13, 22:30 WIB
    expect(isRescheduleTargetAtOrWithinH3(new Date('2027-01-13T17:00:00.000Z'), now)).toBe(false); // Jan 14, 00:00 WIB (H-4)
  });
  it('does not require settlement when target is more than H-3 by Jakarta calendar date', () => {
    expect(isRescheduleTargetAtOrWithinH3(new Date('2027-01-14T17:00:00.000Z'), new Date('2027-01-10T16:30:00.000Z'))).toBe(false);
  });
});
