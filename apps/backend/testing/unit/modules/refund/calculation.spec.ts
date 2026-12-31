import { describe, expect, it } from 'vitest';
import {
  calculateDaysBeforeDeparture,
  calculateEligibleRefundAmount,
  moneyToMinorUnits,
  minorUnitsToMoney,
  selectRefundPolicyRule,
} from '../../../../src/modules/refund/calculation.js';

describe('refund policy calendar-day evaluation', () => {
  it('uses Asia/Jakarta calendar dates rather than elapsed 24-hour periods', () => {
    expect(
      calculateDaysBeforeDeparture(
        new Date('2027-01-01T00:30:00.000Z'),
        new Date('2026-12-31T16:59:00.000Z'),
      ),
    ).toBe(1);
  });

  it('returns H-0 when both instants fall on the same Jakarta calendar date', () => {
    expect(
      calculateDaysBeforeDeparture(
        new Date('2027-01-01T15:59:00.000Z'),
        new Date('2026-12-31T17:01:00.000Z'),
      ),
    ).toBe(0);
  });

  it('rejects cancellation effective dates after the Departure date', () => {
    expect(() =>
      calculateDaysBeforeDeparture(
        new Date('2027-01-01T00:00:00.000Z'),
        new Date('2027-01-01T00:01:00.000Z'),
      ),
    ).toThrow('REFUND_CANCELLATION_AFTER_DEPARTURE');
  });

  it('rejects invalid timestamps and invalid timezone identifiers', () => {
    expect(() => calculateDaysBeforeDeparture(new Date('invalid'), new Date())).toThrow(
      'REFUND_TIMESTAMP_INVALID',
    );
    expect(() => calculateDaysBeforeDeparture(new Date(), new Date(), 'Not/A_Timezone')).toThrow(
      'REFUND_POLICY_TIMEZONE_INVALID',
    );
  });
});

describe('refund policy amount calculation', () => {
  it('rounds refund results to whole Rupiah using half-up rounding', () => {
    expect(calculateEligibleRefundAmount('100', '50')).toBe('50');
    expect(calculateEligibleRefundAmount('1', '50')).toBe('1');
    expect(calculateEligibleRefundAmount('2', '50')).toBe('1');
    expect(calculateEligibleRefundAmount('3', '50')).toBe('2');
    expect(calculateEligibleRefundAmount('100', '0')).toBe('0');
    expect(calculateEligibleRefundAmount('100', '100')).toBe('100');
  });

  it('supports four-decimal policy percentages without floating-point arithmetic', () => {
    expect(calculateEligibleRefundAmount('100', '12.3456')).toBe('12');
  });

  it('rejects invalid money and percentage precision/ranges', () => {
    expect(() => moneyToMinorUnits('1.01')).toThrow('REFUND_MONEY_INVALID');
    expect(() => moneyToMinorUnits('1000000000000')).toThrow('REFUND_MONEY_INVALID');
    expect(() => calculateEligibleRefundAmount('10.00', '100.0001')).toThrow(
      'REFUND_PERCENTAGE_INVALID',
    );
    expect(() => calculateEligibleRefundAmount('10.00', '-1')).toThrow('REFUND_PERCENTAGE_INVALID');
    expect(minorUnitsToMoney(123400n)).toBe('1234');
  });
});

describe('refund policy rule selection', () => {
  const rules = [
    { minDaysBeforeDeparture: 14, maxDaysBeforeDeparture: null, refundPercentage: '100.0000' },
    { minDaysBeforeDeparture: 7, maxDaysBeforeDeparture: 13, refundPercentage: '50.0000' },
    { minDaysBeforeDeparture: 0, maxDaysBeforeDeparture: 6, refundPercentage: '0.0000' },
  ] as const;

  it.each([
    { days: 14, percentage: '100.0000' },
    { days: 13, percentage: '50.0000' },
    { days: 7, percentage: '50.0000' },
    { days: 6, percentage: '0.0000' },
    { days: 0, percentage: '0.0000' },
  ])('selects exactly one matching rule at H-$days', ({ days, percentage }) => {
    expect(selectRefundPolicyRule(days, rules).refundPercentage).toBe(percentage);
  });

  it('fails closed when no rule or overlapping rules match', () => {
    expect(() => selectRefundPolicyRule(20, rules.slice(1))).toThrow(
      'REFUND_POLICY_RULE_MATCH_NOT_UNIQUE',
    );
    expect(() =>
      selectRefundPolicyRule(10, [
        { minDaysBeforeDeparture: 7, maxDaysBeforeDeparture: 13, refundPercentage: '50' },
        { minDaysBeforeDeparture: 10, maxDaysBeforeDeparture: null, refundPercentage: '75' },
      ]),
    ).toThrow('REFUND_POLICY_RULE_MATCH_NOT_UNIQUE');
  });
});
