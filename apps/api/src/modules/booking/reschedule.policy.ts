import { jakartaCalendarDaysBeforeDeparture } from './payment-deadline.js';

export type RescheduleRequestWindow = 'NORMAL' | 'ADMIN_EXCEPTION' | 'REJECTED';

/** Reschedule cutoffs use Jakarta calendar dates, not elapsed 24-hour periods. */
export function classifyRescheduleRequestWindow(requestReceivedAt: Date, sourceDepartureStartsAt: Date): RescheduleRequestWindow {
  const daysBeforeDeparture = jakartaCalendarDaysBeforeDeparture(requestReceivedAt, sourceDepartureStartsAt);
  if (daysBeforeDeparture >= 7 && daysBeforeDeparture <= 14) return 'NORMAL';
  if (daysBeforeDeparture >= 0 && daysBeforeDeparture <= 6) return 'ADMIN_EXCEPTION';
  return 'REJECTED';
}

/** H-3 or closer is evaluated by Jakarta calendar date, matching payment deadlines. */
export function isRescheduleTargetAtOrWithinH3(targetDepartureStartsAt: Date, now: Date): boolean {
  const daysBeforeDeparture = jakartaCalendarDaysBeforeDeparture(now, targetDepartureStartsAt);
  return daysBeforeDeparture >= 0 && daysBeforeDeparture <= 3;
}
