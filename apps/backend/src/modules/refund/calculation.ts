const DAY_MS = 86_400_000;
const MAX_MINOR_UNITS = 99_999_999_999_999n;
const PERCENTAGE_DENOMINATOR = 1_000_000n;

export type RefundPolicyRuleInput = {
  minDaysBeforeDeparture: number;
  maxDaysBeforeDeparture: number | null;
  refundPercentage: string;
};

function calendarDayInZone(instant: Date, timeZone: string): number {
  if (!Number.isFinite(instant.getTime())) throw new Error('REFUND_TIMESTAMP_INVALID');
  let parts: Intl.DateTimeFormatPart[];
  try {
    parts = new Intl.DateTimeFormat('en-US', {
      timeZone,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).formatToParts(instant);
  } catch {
    throw new Error('REFUND_POLICY_TIMEZONE_INVALID');
  }
  const values = new Map(parts.map((part) => [part.type, part.value]));
  const year = Number(values.get('year'));
  const month = Number(values.get('month'));
  const day = Number(values.get('day'));
  if (!Number.isInteger(year) || !Number.isInteger(month) || !Number.isInteger(day)) {
    throw new Error('REFUND_CALENDAR_DATE_INVALID');
  }
  return Math.floor(Date.UTC(year, month - 1, day) / DAY_MS);
}

/** Difference between local calendar dates, not elapsed 24-hour periods. */
export function calculateDaysBeforeDeparture(
  departureAt: Date,
  cancellationEffectiveAt: Date,
  policyTimeZone = 'Asia/Jakarta',
): number {
  if (
    !Number.isFinite(departureAt.getTime()) ||
    !Number.isFinite(cancellationEffectiveAt.getTime())
  ) {
    throw new Error('REFUND_TIMESTAMP_INVALID');
  }
  if (cancellationEffectiveAt.getTime() > departureAt.getTime()) {
    throw new Error('REFUND_CANCELLATION_AFTER_DEPARTURE');
  }
  const days =
    calendarDayInZone(departureAt, policyTimeZone) -
    calendarDayInZone(cancellationEffectiveAt, policyTimeZone);
  if (days < 0) throw new Error('REFUND_CANCELLATION_AFTER_DEPARTURE');
  return days;
}

export function moneyToMinorUnits(value: string): bigint {
  const match = /^(0|[1-9][0-9]{0,11})(?:\.00)?$/.exec(value);
  if (!match) throw new Error('REFUND_MONEY_INVALID');
  const amount = BigInt(match[1]!) * 100n;
  if (amount > MAX_MINOR_UNITS) throw new Error('REFUND_MONEY_INVALID');
  return amount;
}

export function minorUnitsToMoney(value: bigint): string {
  if (value < 0n || value > MAX_MINOR_UNITS) throw new Error('REFUND_MONEY_INVALID');
  if (value % 100n !== 0n) throw new Error('REFUND_MONEY_INVALID');
  return (value / 100n).toString();
}

function percentageToBasisPoints(value: string): bigint {
  const match = /^(0|[1-9][0-9]{0,2})(?:\.([0-9]{1,4}))?$/.exec(value);
  if (!match) throw new Error('REFUND_PERCENTAGE_INVALID');
  const whole = BigInt(match[1]!);
  const fraction = BigInt((match[2] ?? '').padEnd(4, '0'));
  const basisPoints = whole * 10_000n + fraction;
  if (basisPoints > 1_000_000n) throw new Error('REFUND_PERCENTAGE_INVALID');
  return basisPoints;
}

/** Rounds positive IDR amounts to whole Rupiah using half-up (0.5 rounds upward). */
export function calculateEligibleRefundAmount(
  paidShareAmount: string,
  refundPercentage: string,
): string {
  const paidMinor = moneyToMinorUnits(paidShareAmount);
  const percentageBasisPoints = percentageToBasisPoints(refundPercentage);
  const paidRupiah = paidMinor / 100n;
  const numerator = paidRupiah * percentageBasisPoints;
  const roundedRupiah = (numerator + PERCENTAGE_DENOMINATOR / 2n) / PERCENTAGE_DENOMINATOR;
  return minorUnitsToMoney(roundedRupiah * 100n);
}

export function selectRefundPolicyRule(
  daysBeforeDeparture: number,
  rules: readonly RefundPolicyRuleInput[],
): RefundPolicyRuleInput {
  if (!Number.isInteger(daysBeforeDeparture) || daysBeforeDeparture < 0 || rules.length === 0) {
    throw new Error('REFUND_POLICY_RULES_INVALID');
  }
  const matches = rules.filter(
    (rule) =>
      Number.isInteger(rule.minDaysBeforeDeparture) &&
      rule.minDaysBeforeDeparture >= 0 &&
      (rule.maxDaysBeforeDeparture === null ||
        (Number.isInteger(rule.maxDaysBeforeDeparture) &&
          rule.maxDaysBeforeDeparture >= rule.minDaysBeforeDeparture)) &&
      daysBeforeDeparture >= rule.minDaysBeforeDeparture &&
      (rule.maxDaysBeforeDeparture === null || daysBeforeDeparture <= rule.maxDaysBeforeDeparture),
  );
  if (matches.length !== 1) throw new Error('REFUND_POLICY_RULE_MATCH_NOT_UNIQUE');
  percentageToBasisPoints(matches[0]!.refundPercentage);
  return matches[0]!;
}
