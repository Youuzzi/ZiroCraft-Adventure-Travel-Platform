/** Convert the exclusive H-2 00:00 WIB cutoff into the last payable instant for human display. */
export function paymentDeadlineDisplayInstant(value: string | null): Date | null {
  if (!value) return null;
  const timestamp = Date.parse(value);
  if (!Number.isFinite(timestamp)) return null;
  return new Date(timestamp - 1);
}
