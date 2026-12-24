const DAY_MS = 86_400_000;

export type RescheduleRequestWindow = 'NORMAL' | 'ADMIN_EXCEPTION';

export function classifyRescheduleRequestWindow(
  requestReceivedAt: Date,
  sourceDepartureStartsAt: Date,
): RescheduleRequestWindow {
  return requestReceivedAt.getTime() <= sourceDepartureStartsAt.getTime() - 7 * DAY_MS
    ? 'NORMAL'
    : 'ADMIN_EXCEPTION';
}

export function isRescheduleTargetAtOrWithinH3(
  targetDepartureStartsAt: Date,
  now: Date,
): boolean {
  return targetDepartureStartsAt.getTime() - now.getTime() <= 3 * DAY_MS;
}
