import { describe, expect, it } from 'vitest';
import {
  classifyRescheduleRequestWindow,
  isRescheduleTargetAtOrWithinH3,
} from './booking-reschedule.policy.js';

describe('Booking reschedule cutoff policy', () => {
  const departureStartsAt = new Date('2027-01-20T08:00:00.000Z');

  it('accepts a WhatsApp request received exactly at H-7 as NORMAL', () => {
    const receivedAt = new Date(departureStartsAt.getTime() - 7 * 86_400_000);
    expect(classifyRescheduleRequestWindow(receivedAt, departureStartsAt)).toBe('NORMAL');
  });

  it('classifies a WhatsApp request received after H-7 as ADMIN_EXCEPTION', () => {
    const receivedAt = new Date(departureStartsAt.getTime() - 7 * 86_400_000 + 1);
    expect(classifyRescheduleRequestWindow(receivedAt, departureStartsAt)).toBe('ADMIN_EXCEPTION');
  });

  it('requires full settlement at exactly H-3 or closer to target Departure', () => {
    const now = new Date('2027-01-10T08:00:00.000Z');
    expect(isRescheduleTargetAtOrWithinH3(new Date(now.getTime() + 3 * 86_400_000), now)).toBe(true);
    expect(isRescheduleTargetAtOrWithinH3(new Date(now.getTime() + 3 * 86_400_000 - 1), now)).toBe(true);
    expect(isRescheduleTargetAtOrWithinH3(new Date(now.getTime() + 3 * 86_400_000 + 1), now)).toBe(false);
  });

  it('does not require full settlement when target Departure is farther than H-3', () => {
    const now = new Date('2027-01-10T08:00:00.000Z');
    expect(isRescheduleTargetAtOrWithinH3(new Date(now.getTime() + 4 * 86_400_000), now)).toBe(false);
  });
});
