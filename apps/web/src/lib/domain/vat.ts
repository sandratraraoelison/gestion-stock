/**
 * Ventilation de la TVA pour des prix TTC (la TVA est incluse dans le prix).
 * Retourne des entiers, comme tous les montants de l'application.
 */
export function vatFromGross(gross: number, ratePercent: number): number {
  if (!Number.isFinite(gross) || gross <= 0 || !Number.isFinite(ratePercent) || ratePercent <= 0) return 0;
  return Math.round((gross * ratePercent) / (100 + ratePercent));
}

export function netFromGross(gross: number, ratePercent: number): number {
  return gross - vatFromGross(gross, ratePercent);
}
