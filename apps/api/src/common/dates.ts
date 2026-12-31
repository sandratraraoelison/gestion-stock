export const DAY_MS = 24 * 60 * 60 * 1000;

/**
 * L'API raisonne en UTC, mais « aujourd'hui » doit être le jour du commerce.
 * tzOffsetMinutes suit la convention JS de Date#getTimezoneOffset()
 * (Madagascar : -180).
 */
export function startOfLocalDay(reference: Date, tzOffsetMinutes: number): Date {
  const offsetMs = tzOffsetMinutes * 60_000;
  const local = new Date(reference.getTime() - offsetMs);
  const midnightAsUtc = Date.UTC(local.getUTCFullYear(), local.getUTCMonth(), local.getUTCDate());
  return new Date(midnightAsUtc + offsetMs);
}

export function localDateKey(date: Date, tzOffsetMinutes: number): string {
  const offsetMs = tzOffsetMinutes * 60_000;
  return new Date(date.getTime() - offsetMs).toISOString().slice(0, 10);
}

export function normalizeTzOffset(value: unknown): number {
  const parsed = typeof value === 'string' ? Number(value) : typeof value === 'number' ? value : NaN;
  if (!Number.isFinite(parsed) || parsed < -840 || parsed > 840) return 0;
  return Math.trunc(parsed);
}

/** Formate un montant en Ariary pour les documents PDF. */
export function formatAr(amount: number): string {
  const sign = amount < 0 ? '-' : '';
  const digits = Math.abs(Math.trunc(amount)).toString().replace(/\B(?=(\d{3})+(?!\d))/g, ' ');
  return `${sign}${digits} Ar`;
}
