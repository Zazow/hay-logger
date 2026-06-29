import type { EnvField, EnvSnapshot, EnvSummary, EnvWindow, WindowStat } from '@hay/shared';
import { addDaysStr, hourOf } from '../lib/time.js';
import { regionFor } from './region.js';
import { fetchHourlyGrid, type HourlyGrid } from './openMeteo.js';

interface ParsedHour {
  date: string;
  hour: number;
}

function parseHour(ts: string): ParsedHour {
  return { date: ts.slice(0, 10), hour: Number(ts.slice(11, 13)) };
}

function stat(values: (number | null)[]): WindowStat {
  const nums = values.filter((v): v is number => v !== null && Number.isFinite(v));
  if (nums.length === 0) return { mean: null, max: null };
  const mean = nums.reduce((a, b) => a + b, 0) / nums.length;
  const max = Math.max(...nums);
  return { mean: Math.round(mean * 100) / 100, max: Math.round(max * 100) / 100 };
}

/**
 * Compute the index sets for the three analysis windows relative to morning of `date`.
 *  - overnight: the sleep window leading into the morning (handles wrap past midnight)
 *  - previousDay: the full prior calendar day
 *  - morning: the single hour at wake time (sleepEnd)
 */
function windowIndices(
  times: string[],
  date: string,
  sleepStart: string,
  sleepEnd: string,
): Record<EnvWindow, number[]> {
  const prev = addDaysStr(date, -1);
  const sStart = hourOf(sleepStart);
  const sEnd = hourOf(sleepEnd);
  const overnight: number[] = [];
  const previousDay: number[] = [];
  const morning: number[] = [];

  times.forEach((ts, i) => {
    const { date: d, hour } = parseHour(ts);
    if (d === prev) previousDay.push(i);

    if (sStart < sEnd) {
      // same-night window, e.g. 00:00–08:00 on `date`
      if (d === date && hour >= sStart && hour < sEnd) overnight.push(i);
    } else {
      // wraps midnight, e.g. 23:00–07:00 → prev evening + this morning
      if ((d === prev && hour >= sStart) || (d === date && hour < sEnd)) overnight.push(i);
    }

    if (d === date && hour === sEnd) morning.push(i);
  });

  // Fallback for morning if exact wake hour missing: nearest available hour on `date`.
  if (morning.length === 0) {
    let best = -1;
    let bestDist = Infinity;
    times.forEach((ts, i) => {
      const { date: d, hour } = parseHour(ts);
      if (d === date) {
        const dist = Math.abs(hour - sEnd);
        if (dist < bestDist) {
          bestDist = dist;
          best = i;
        }
      }
    });
    if (best >= 0) morning.push(best);
  }

  return { overnight, previousDay, morning };
}

function summarise(grid: HourlyGrid, windows: Record<EnvWindow, number[]>): EnvSummary {
  const summary: EnvSummary = {};
  for (const [field, arr] of Object.entries(grid.values) as [EnvField, (number | null)[]][]) {
    const pick = (idx: number[]) => stat(idx.map((i) => arr[i] ?? null));
    summary[field] = {
      overnight: pick(windows.overnight),
      previousDay: pick(windows.previousDay),
      morning: pick(windows.morning),
    };
  }
  return summary;
}

/** Fetch + build the full environmental snapshot for an entry. */
export async function buildSnapshot(opts: {
  latitude: number;
  longitude: number;
  timezone: string;
  date: string;
  sleepStart: string;
  sleepEnd: string;
}): Promise<EnvSnapshot> {
  const grid = await fetchHourlyGrid(opts.latitude, opts.longitude, opts.timezone, opts.date);
  const windows = windowIndices(grid.time, opts.date, opts.sleepStart, opts.sleepEnd);
  const summary = summarise(grid, windows);
  return {
    provider: 'open-meteo',
    fetchedAt: new Date().toISOString(),
    latitude: opts.latitude,
    longitude: opts.longitude,
    timezone: opts.timezone,
    region: regionFor(opts.latitude, opts.longitude),
    summary,
    raw: { time: grid.time, values: grid.values },
  };
}
