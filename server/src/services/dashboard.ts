import {
  ALL_ENV_FIELDS,
  vasBand,
  type CalendarCell,
  type DashboardResponse,
  type EnvField,
  type Region,
  type TimelinePoint,
} from '@hay/shared';
import { antihistamineDayCounts, getSettings, getSnapshot, listEntries } from '../db/repo.js';
import { computeControlSummary, smoothVas } from '../lib/control.js';
import { addDaysStr } from '../lib/time.js';

/** Inclusive number of days spanned by a sorted list of date strings. */
function daySpan(dates: string[]): number {
  if (dates.length === 0) return 0;
  const first = dates[0]!;
  const last = dates[dates.length - 1]!;
  return Math.round((Date.parse(`${last}T00:00:00Z`) - Date.parse(`${first}T00:00:00Z`)) / 86400000) + 1;
}

function overnightMean(date: string, field: EnvField): number | null {
  const snap = getSnapshot(date);
  return snap?.summary[field]?.overnight.mean ?? null;
}

export function buildDashboard(from: string, to: string): DashboardResponse {
  const settings = getSettings();
  const tz = settings.reminderTimezone;
  const entries = listEntries(from, to, false);
  // Widen the UTC query window by ±1 day so events near local midnight aren't
  // dropped before being bucketed into their local calendar day.
  const antihistDays = antihistamineDayCounts(
    `${addDaysStr(from, -1)}T00:00:00.000Z`,
    `${addDaysStr(to, 1)}T23:59:59.999Z`,
    tz,
  );

  // Days in range (inclusive)
  const daysInRange = Math.max(1, Math.round((Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / 86400000) + 1);

  // Pre-load snapshots once.
  const snapByDate = new Map(entries.map((e) => [e.date, getSnapshot(e.date)]));

  const calendar: CalendarCell[] = entries.map((e) => {
    const snap = snapByDate.get(e.date) ?? null;
    return {
      date: e.date,
      vas: e.vas,
      band: vasBand(e.vas),
      nasalSprayTaken: e.nasalSprayTaken,
      antihistamineCount: antihistDays.get(e.date) ?? 0,
      region: e.region,
      dust: snap?.summary.dust?.overnight.max ?? null,
      pm2_5: snap?.summary.pm2_5?.overnight.mean ?? null,
      logged: true,
    };
  });

  const timelinePts = entries.map((e) => ({ date: e.date, vas: e.vas }));
  const smoothed = smoothVas(timelinePts);
  const timeline: TimelinePoint[] = entries.map((e, i) => {
    const snap = snapByDate.get(e.date) ?? null;
    const env: Partial<Record<EnvField, number | null>> = {};
    if (snap) {
      for (const f of ALL_ENV_FIELDS) {
        const v = snap.summary[f]?.overnight.mean;
        if (v !== undefined && v !== null) env[f] = v;
      }
    }
    return {
      date: e.date,
      vas: e.vas,
      vasSmoothed: smoothed[i] ?? null,
      region: e.region,
      nasalSprayTaken: e.nasalSprayTaken,
      antihistamineCount: antihistDays.get(e.date) ?? 0,
      env,
    };
  });

  const summary = computeControlSummary({
    entries: entries.map((e) => ({ date: e.date, vas: e.vas, nasalSprayTaken: e.nasalSprayTaken })),
    daysInRange,
    antihistamineDays: [...antihistDays.values()].filter((c) => c > 0).length,
  });

  // Per-region summaries (never pool Saudi + Europe).
  const byRegion: Partial<Record<Region, ReturnType<typeof computeControlSummary>>> = {};
  for (const region of ['saudi', 'europe', 'other'] as Region[]) {
    const re = entries.filter((e) => e.region === region);
    if (re.length === 0) continue;
    // Per-region completeness is measured against the span of days you were
    // actually logging in that region (you can't log Europe data from Riyadh).
    byRegion[region] = computeControlSummary({
      entries: re.map((e) => ({ date: e.date, vas: e.vas, nasalSprayTaken: e.nasalSprayTaken })),
      daysInRange: daySpan(re.map((e) => e.date)),
      antihistamineDays: re.filter((e) => (antihistDays.get(e.date) ?? 0) > 0).length,
    });
  }

  // Which env fields have any data in range.
  const available = new Set<EnvField>();
  for (const e of entries) {
    const snap = snapByDate.get(e.date);
    if (!snap) continue;
    for (const f of ALL_ENV_FIELDS) {
      const s = snap.summary[f];
      if (s && (s.overnight.mean !== null || s.previousDay.mean !== null || s.morning.mean !== null)) {
        available.add(f);
      }
    }
  }

  return {
    range: { from, to },
    calendar,
    timeline,
    summary,
    byRegion,
    availableEnvFields: ALL_ENV_FIELDS.filter((f) => available.has(f)),
  };
}
