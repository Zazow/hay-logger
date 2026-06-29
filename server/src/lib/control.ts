import { vasBand, type ControlBand, type ControlSummary } from '@hay/shared';
import { addDaysStr } from './time.js';

export function mean(xs: number[]): number | null {
  if (xs.length === 0) return null;
  return Math.round((xs.reduce((a, b) => a + b, 0) / xs.length) * 100) / 100;
}

export function quantile(sorted: number[], q: number): number {
  if (sorted.length === 0) return 0;
  const pos = (sorted.length - 1) * q;
  const base = Math.floor(pos);
  const rest = pos - base;
  const lo = sorted[base] ?? 0;
  const hi = sorted[base + 1] ?? lo;
  return Math.round((lo + rest * (hi - lo)) * 100) / 100;
}

export function median(xs: number[]): number | null {
  if (xs.length === 0) return null;
  return quantile([...xs].sort((a, b) => a - b), 0.5);
}

export function iqr(xs: number[]): [number, number] | null {
  if (xs.length === 0) return null;
  const s = [...xs].sort((a, b) => a - b);
  return [quantile(s, 0.25), quantile(s, 0.75)];
}

/** Count episodes of 3+ consecutive CALENDAR days with VAS ≥ 5 (MASK-air escalation rule). */
export function uncontrolledStreaks(entries: { date: string; vas: number }[]): number {
  const sorted = [...entries].sort((a, b) => a.date.localeCompare(b.date));
  let episodes = 0;
  let run = 0;
  let prevDate: string | null = null;
  for (const e of sorted) {
    const uncontrolled = e.vas >= 5;
    const consecutive = prevDate !== null && addDaysStr(prevDate, 1) === e.date;
    if (uncontrolled && consecutive) {
      run += 1;
    } else if (uncontrolled) {
      run = 1;
    } else {
      run = 0;
    }
    if (run === 3) episodes += 1; // count each episode once when it reaches length 3
    prevDate = e.date;
  }
  return episodes;
}

/** Heuristic ARIA classification from VAS (we don't capture impairment directly). */
function ariaClass(symptomaticFraction: number, uncontrolledPct: number, meanVas: number | null): string {
  const persistence = symptomaticFraction >= 4 / 7 ? 'Persistent' : 'Intermittent';
  const severity = uncontrolledPct >= 0.2 || (meanVas ?? 0) >= 5 ? 'moderate–severe' : 'mild';
  return `${persistence}, ${severity}`;
}

export function computeControlSummary(params: {
  entries: { date: string; vas: number; nasalSprayTaken: boolean }[];
  daysInRange: number;
  antihistamineDays: number;
}): ControlSummary {
  const { entries, daysInRange, antihistamineDays } = params;
  const vasList = entries.map((e) => e.vas);
  const daysLogged = entries.length;

  const bandCounts: Record<ControlBand, number> = { well: 0, partly: 0, uncontrolled: 0 };
  for (const v of vasList) bandCounts[vasBand(v)] += 1;
  const bandPct: Record<ControlBand, number> = {
    well: daysLogged ? bandCounts.well / daysLogged : 0,
    partly: daysLogged ? bandCounts.partly / daysLogged : 0,
    uncontrolled: daysLogged ? bandCounts.uncontrolled / daysLogged : 0,
  };

  const sprayDays = entries.filter((e) => e.nasalSprayTaken).length;
  const symptomaticFraction = daysLogged ? vasList.filter((v) => v >= 2).length / daysLogged : 0;
  const mv = mean(vasList);

  return {
    daysLogged,
    daysInRange,
    completeness: daysInRange ? Math.round((daysLogged / daysInRange) * 100) / 100 : 0,
    meanVas: mv,
    medianVas: median(vasList),
    iqr: iqr(vasList),
    bandCounts,
    bandPct,
    uncontrolledStreaks: uncontrolledStreaks(entries),
    nasalSprayAdherencePct: daysLogged ? Math.round((sprayDays / daysLogged) * 100) : null,
    antihistamineDays,
    ariaClass: daysLogged ? ariaClass(symptomaticFraction, bandPct.uncontrolled, mv) : '—',
  };
}

/** Trailing 7-calendar-day moving average of VAS over date-ordered points. */
export function smoothVas(points: { date: string; vas: number | null }[]): (number | null)[] {
  return points.map((p, i) => {
    if (p.vas === null) return null;
    const windowStart = addDaysStr(p.date, -6);
    const vals: number[] = [];
    for (let j = i; j >= 0; j--) {
      const q = points[j]!;
      if (q.date < windowStart) break;
      if (q.vas !== null) vals.push(q.vas);
    }
    return mean(vals);
  });
}
