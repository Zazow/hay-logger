import { ALL_ENV_FIELDS } from '@hay/shared';
import { listEntries, listMedications, listTags } from '../db/repo.js';

function csvCell(v: unknown): string {
  if (v === null || v === undefined) return '';
  const s = String(v);
  return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

/** Flat CSV: one row per logged day, including the overnight env summary fields. */
export function exportCsv(): string {
  const entries = listEntries('0000-01-01', '9999-12-31', true);
  const tags = new Map(listTags().map((t) => [t.id, t.label]));

  const envCols = ALL_ENV_FIELDS.flatMap((f) => [`${f}_overnight_mean`, `${f}_overnight_max`, `${f}_prevday_mean`, `${f}_morning`]);
  const header = [
    'date', 'timezone', 'latitude', 'longitude', 'location', 'region', 'vas', 'band',
    'nasal_spray_taken', 'symptoms', 'note', 'env_status', ...envCols,
  ];

  const rows = entries.map((e) => {
    const base = [
      e.date, e.timezone, e.latitude, e.longitude, e.locationLabel, e.region, e.vas,
      e.vas < 2 ? 'well' : e.vas < 5 ? 'partly' : 'uncontrolled',
      e.nasalSprayTaken ? 'yes' : 'no',
      e.tagIds.map((id) => tags.get(id) ?? id).join('; '),
      e.note ?? '', e.envStatus,
    ];
    const env = ALL_ENV_FIELDS.flatMap((f) => {
      const s = e.env?.summary[f];
      return [s?.overnight.mean ?? '', s?.overnight.max ?? '', s?.previousDay.mean ?? '', s?.morning.mean ?? ''];
    });
    return [...base, ...env].map(csvCell).join(',');
  });

  return [header.join(','), ...rows].join('\n');
}

/** Full fidelity JSON export including raw hourly arrays. */
export function exportJson(): unknown {
  return {
    exportedAt: new Date().toISOString(),
    version: 1,
    medications: listMedications(),
    tags: listTags(),
    entries: listEntries('0000-01-01', '9999-12-31', true),
  };
}
