// Timezone-aware date helpers built on native Intl (no extra deps).
// Open-Meteo returns hourly timestamps already in the requested local timezone
// (e.g. "2026-06-29T07:00"), so window selection is pure string comparison.

/** Current local calendar day + wall-clock time in an IANA timezone. */
export function localParts(tz: string, when: Date = new Date()): { date: string; time: string; weekday: number } {
  const fmt = new Intl.DateTimeFormat('en-CA', {
    timeZone: tz,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
    weekday: 'short',
  });
  const parts = fmt.formatToParts(when);
  const get = (t: string) => parts.find((p) => p.type === t)?.value ?? '';
  let hour = get('hour');
  if (hour === '24') hour = '00';
  const weekdayMap: Record<string, number> = { Sun: 0, Mon: 1, Tue: 2, Wed: 3, Thu: 4, Fri: 5, Sat: 6 };
  return {
    date: `${get('year')}-${get('month')}-${get('day')}`,
    time: `${hour}:${get('minute')}`,
    weekday: weekdayMap[get('weekday')] ?? 0,
  };
}

/** Shift a YYYY-MM-DD string by `n` days (DST-safe: anchored at UTC noon). */
export function addDaysStr(dateStr: string, n: number): string {
  const d = new Date(`${dateStr}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}

/** Hour as integer from an 'HH:MM' string. */
export function hourOf(hhmm: string): number {
  return Number(hhmm.slice(0, 2));
}

/** Local ISO key "YYYY-MM-DDTHH:00" for an hour on a date. */
export function hourKey(date: string, hour: number): string {
  return `${date}T${String(hour).padStart(2, '0')}:00`;
}
