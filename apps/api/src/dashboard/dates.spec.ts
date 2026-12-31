import { formatAr, localDateKey, normalizeTzOffset, startOfLocalDay } from '../common/dates';

describe('dates et montants (dashboard)', () => {
  it('calcule le début du jour à Madagascar (UTC+3)', () => {
    // 22 h 30 UTC le 30 = 01 h 30 le 31 à Antananarivo.
    const reference = new Date('2026-12-30T22:30:00.000Z');
    const start = startOfLocalDay(reference, -180);
    expect(start.toISOString()).toBe('2026-12-30T21:00:00.000Z');
  });

  it('calcule le début du jour en UTC', () => {
    const reference = new Date('2026-12-31T10:00:00.000Z');
    expect(startOfLocalDay(reference, 0).toISOString()).toBe('2026-12-31T00:00:00.000Z');
  });

  it('donne la clé de jour locale', () => {
    expect(localDateKey(new Date('2026-12-30T22:30:00.000Z'), -180)).toBe('2026-12-31');
    expect(localDateKey(new Date('2026-12-30T20:30:00.000Z'), -180)).toBe('2026-12-30');
  });

  it('ignore un décalage invalide', () => {
    expect(normalizeTzOffset('abc')).toBe(0);
    expect(normalizeTzOffset('9999')).toBe(0);
    expect(normalizeTzOffset('-180')).toBe(-180);
  });

  it('formate les montants en Ariary', () => {
    expect(formatAr(18500)).toBe('18 500 Ar');
    expect(formatAr(0)).toBe('0 Ar');
    expect(formatAr(-2500)).toBe('-2 500 Ar');
  });
});
