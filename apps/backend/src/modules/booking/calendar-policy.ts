const JAKARTA_OFFSET_MS = 7 * 60 * 60 * 1000;
const DAY_MS = 86_400_000;

export function jakartaCalendarDaysBeforeDeparture(now: Date, departureStartsAt: Date): number {
  const localNow = new Date(now.getTime() + JAKARTA_OFFSET_MS);
  const localDeparture = new Date(departureStartsAt.getTime() + JAKARTA_OFFSET_MS);
  const nowDay = Date.UTC(localNow.getUTCFullYear(), localNow.getUTCMonth(), localNow.getUTCDate());
  const departureDay = Date.UTC(
    localDeparture.getUTCFullYear(),
    localDeparture.getUTCMonth(),
    localDeparture.getUTCDate(),
  );
  return Math.floor((departureDay - nowDay) / DAY_MS);
}

/**
 * H-3 remains payable through 23:59:59.999 Asia/Jakarta.
 * The durable due instant is therefore H-2 00:00 Asia/Jakarta.
 */
export function h3PaymentDeadlineJakarta(departureStartsAt: Date): Date {
  const localDeparture = new Date(departureStartsAt.getTime() + JAKARTA_OFFSET_MS);
  return new Date(
    Date.UTC(
      localDeparture.getUTCFullYear(),
      localDeparture.getUTCMonth(),
      localDeparture.getUTCDate() - 2,
      -7,
    ),
  );
}

/** A balance is timely only when Midtrans confirms receipt strictly before H-2 00:00 WIB. */
export function isPaymentReceivedBeforeJakartaDeadline(receivedAt: Date, deadline: Date): boolean {
  return (
    Number.isFinite(receivedAt.getTime()) &&
    Number.isFinite(deadline.getTime()) &&
    receivedAt.getTime() < deadline.getTime()
  );
}

export type RescheduleRequestWindow = 'NORMAL' | 'ADMIN_EXCEPTION' | 'REJECTED';

/** Reschedule cutoffs use Jakarta calendar dates, not elapsed 24-hour periods. */
export function classifyRescheduleRequestWindow(
  requestReceivedAt: Date,
  sourceDepartureStartsAt: Date,
): RescheduleRequestWindow {
  const daysBeforeDeparture = jakartaCalendarDaysBeforeDeparture(
    requestReceivedAt,
    sourceDepartureStartsAt,
  );
  if (daysBeforeDeparture >= 7 && daysBeforeDeparture <= 14) return 'NORMAL';
  if (daysBeforeDeparture >= 0 && daysBeforeDeparture <= 6) return 'ADMIN_EXCEPTION';
  return 'REJECTED';
}

/** H-3 or closer is evaluated by Jakarta calendar date, matching payment deadlines. */
export function isRescheduleTargetAtOrWithinH3(targetDepartureStartsAt: Date, now: Date): boolean {
  const daysBeforeDeparture = jakartaCalendarDaysBeforeDeparture(now, targetDepartureStartsAt);
  return daysBeforeDeparture >= 0 && daysBeforeDeparture <= 3;
}
