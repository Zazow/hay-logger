import type { ReportRange, ReportResponse } from '@hay/shared';
import { addDaysStr, localParts } from '../lib/time.js';
import {
  getSettings,
  listAntihistamineEvents,
  listEntries,
  listMedications,
  listTags,
} from '../db/repo.js';
import { buildDashboard } from './dashboard.js';

export function resolveRange(range: ReportRange): { from: string; to: string; label: string } {
  const settings = getSettings();
  const today = localParts(settings.reminderTimezone).date;
  if (range === '28d') return { from: addDaysStr(today, -27), to: today, label: 'Last 28 days' };
  if (range === '90d') return { from: addDaysStr(today, -89), to: today, label: 'Last 90 days' };
  // all
  const first = listEntries('0000-01-01', today, false)[0];
  return { from: first?.date ?? today, to: today, label: 'All data' };
}

export function buildReport(range: ReportRange): ReportResponse {
  const { from, to, label } = resolveRange(range);
  const settings = getSettings();
  const dash = buildDashboard(from, to);
  const entries = listEntries(from, to, true); // with env for the appendix
  const tags = listTags();
  const tagMeta = new Map(tags.map((t) => [t.id, t]));

  // Top symptom tags by frequency.
  const tally = new Map<number, number>();
  for (const e of entries) for (const id of e.tagIds) tally.set(id, (tally.get(id) ?? 0) + 1);
  const daysLogged = entries.length || 1;
  const topTags = [...tally.entries()]
    .map(([id, count]) => ({
      label: tagMeta.get(id)?.label ?? 'Unknown',
      emoji: tagMeta.get(id)?.emoji ?? '',
      count,
      pct: Math.round((count / daysLogged) * 100),
    }))
    .sort((a, b) => b.count - a.count);

  // Medication days (distinct local-days with an event of each medication).
  // Query a ±1-day-widened UTC window, then bucket by local day and keep only
  // local days within [from, to] (avoids both dropping and over-counting edges).
  const events = listAntihistamineEvents(`${addDaysStr(from, -1)}T00:00:00.000Z`, `${addDaysStr(to, 1)}T23:59:59.999Z`);
  const fmt = new Intl.DateTimeFormat('en-CA', {
    timeZone: settings.reminderTimezone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  });
  const medDays = new Map<number, Set<string>>();
  for (const ev of events) {
    const day = fmt.format(new Date(ev.takenAt));
    if (day < from || day > to) continue;
    const set = medDays.get(ev.medicationId) ?? new Set<string>();
    set.add(day);
    medDays.set(ev.medicationId, set);
  }
  const medications = listMedications()
    .map((m) => ({ name: m.name, activeIngredient: m.activeIngredient, days: medDays.get(m.id)?.size ?? 0 }))
    .filter((m) => m.days > 0);

  return {
    generatedAt: new Date().toISOString(),
    range: { from, to, label },
    summary: dash.summary,
    byRegion: dash.byRegion,
    timeline: dash.timeline,
    topTags,
    medications,
    entries,
    nasalSprayName: settings.nasalSprayName,
  };
}
