export function isAtLeast17(dateOfBirth: string, now = new Date()): boolean {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dateOfBirth);
  if (!match) return false;

  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const birthDate = new Date(Date.UTC(year, month - 1, day));

  if (
    birthDate.getUTCFullYear() !== year ||
    birthDate.getUTCMonth() !== month - 1 ||
    birthDate.getUTCDate() !== day
  ) return false;

  const cutoff = Date.UTC(now.getUTCFullYear() - 17, now.getUTCMonth(), now.getUTCDate());
  return birthDate.getTime() <= cutoff;
}
