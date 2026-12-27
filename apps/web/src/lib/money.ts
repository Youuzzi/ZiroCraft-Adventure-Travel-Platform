/**
 * Format a whole-Rupiah amount without converting through Number (which can
 * lose integer precision). Decimal database strings are accepted only when
 * their fractional part is all zero; non-zero fractions are never rounded.
 */
export function formatIdr(value: string | number): string | null {
  const raw = typeof value === 'number'
    ? (Number.isSafeInteger(value) ? String(value) : '')
    : value.trim();
  const match = /^(-?)(0|[1-9][0-9]*)(?:\.0+)?$/.exec(raw);
  if (!match) return null;
  const amount = BigInt(`${match[1]}${match[2]}`);
  return `Rp ${amount.toLocaleString('id-ID')}`;
}
