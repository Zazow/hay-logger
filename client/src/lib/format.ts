import type { ControlBand, Region } from '@hay/shared';

export const BAND_COLOR: Record<ControlBand, string> = {
  well: '#4f9d69',
  partly: '#e0a32e',
  uncontrolled: '#cf5a4e',
};

export const REGION_LABEL: Record<Region, string> = {
  saudi: 'Saudi Arabia',
  europe: 'Europe',
  other: 'Other',
};

/**
 * Sequential 0–10 VAS colour ramp for the calendar heatmap.
 * Anchored to the full scale (never auto-rescaled) so months stay comparable.
 * green (calm) → amber → red (severe).
 */
export function vasColor(vas: number | null): string {
  if (vas === null || Number.isNaN(vas)) return '#efeae0';
  const stops: [number, [number, number, number]][] = [
    [0, [233, 241, 232]], // very pale green
    [2, [120, 190, 140]],
    [5, [224, 163, 46]], // amber
    [7.5, [207, 110, 70]],
    [10, [176, 58, 48]], // deep red
  ];
  const v = Math.max(0, Math.min(10, vas));
  let lo = stops[0]!;
  let hi = stops[stops.length - 1]!;
  for (let i = 0; i < stops.length - 1; i++) {
    if (v >= stops[i]![0] && v <= stops[i + 1]![0]) {
      lo = stops[i]!;
      hi = stops[i + 1]!;
      break;
    }
  }
  const span = hi[0] - lo[0] || 1;
  const t = (v - lo[0]) / span;
  const c = lo[1].map((ch, i) => Math.round(ch + t * (hi[1][i]! - ch)));
  return `rgb(${c[0]}, ${c[1]}, ${c[2]})`;
}

/** Text colour that reads on a given VAS cell. */
export function vasTextColor(vas: number | null): string {
  if (vas === null) return '#7a756b';
  return vas >= 4 ? '#fffefb' : '#2b2a26';
}

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

export function parseLocalDate(date: string): Date {
  const [y, m, d] = date.split('-').map(Number);
  return new Date(y!, (m ?? 1) - 1, d ?? 1);
}

export function formatDate(date: string): string {
  const d = parseLocalDate(date);
  return `${WEEKDAYS[d.getDay()]} ${d.getDate()} ${MONTHS[d.getMonth()]}`;
}

export function formatLongDate(date: string): string {
  const d = parseLocalDate(date);
  return `${d.getDate()} ${MONTHS[d.getMonth()]} ${d.getFullYear()}`;
}

export function formatTime(iso: string): string {
  return new Date(iso).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
}

export function pct(x: number): string {
  return `${Math.round(x * 100)}%`;
}
