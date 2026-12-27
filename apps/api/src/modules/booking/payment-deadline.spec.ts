import { describe, expect, it } from 'vitest';
import { h3PaymentDeadlineJakarta, isPaymentReceivedBeforeJakartaDeadline, jakartaCalendarDaysBeforeDeparture } from './payment-deadline.js';

describe('Jakarta payment deadline', () => {
  const departure = new Date('2027-01-10T03:00:00.000Z'); // 10 Jan 2027, 10:00 WIB

  it('uses Jakarta calendar dates for the H-7/H-3 booking windows', () => {
    expect(jakartaCalendarDaysBeforeDeparture(new Date('2027-01-03T16:59:59.999Z'), departure)).toBe(7);
    expect(jakartaCalendarDaysBeforeDeparture(new Date('2027-01-06T17:00:00.000Z'), departure)).toBe(3);
    expect(jakartaCalendarDaysBeforeDeparture(new Date('2027-01-08T00:00:00.000Z'), departure)).toBe(2);
  });

  it('keeps the H-3 calendar day payable and closes at H-2 00:00 WIB', () => {
    expect(h3PaymentDeadlineJakarta(departure).toISOString()).toBe('2027-01-07T17:00:00.000Z');
  });

  it('treats the exact H-2 00:00 WIB instant as late, not payable', () => {
    const deadline = h3PaymentDeadlineJakarta(departure);
    expect(isPaymentReceivedBeforeJakartaDeadline(new Date(deadline.getTime() - 1), deadline)).toBe(true);
    expect(isPaymentReceivedBeforeJakartaDeadline(deadline, deadline)).toBe(false);
    expect(isPaymentReceivedBeforeJakartaDeadline(new Date(deadline.getTime() + 1), deadline)).toBe(false);
  });
});
