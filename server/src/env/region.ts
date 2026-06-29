import type { Region } from '@hay/shared';

/**
 * Coarse region tagging that drives how pollen is interpreted.
 * Saudi Arabia (lat ≤ 33) and Europe (lat ≥ 35) separate cleanly by latitude,
 * so there is no overlap in the shared longitude band.
 */
export function regionFor(lat: number, lon: number): Region {
  if (lat >= 16 && lat <= 33 && lon >= 34 && lon <= 56) return 'saudi';
  if (lat >= 35 && lat <= 72 && lon >= -25 && lon <= 45) return 'europe';
  return 'other';
}
