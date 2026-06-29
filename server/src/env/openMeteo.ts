import {
  AIR_QUALITY_FIELDS,
  POLLEN_FIELDS,
  WEATHER_FIELDS,
  type EnvField,
} from '@hay/shared';
import { addDaysStr } from '../lib/time.js';

const AQ_URL = 'https://air-quality-api.open-meteo.com/v1/air-quality';
const WX_URL = 'https://api.open-meteo.com/v1/forecast';

export interface HourlyGrid {
  time: string[];
  values: Partial<Record<EnvField, (number | null)[]>>;
}

interface OpenMeteoHourly {
  hourly?: { time?: string[]; [k: string]: unknown };
}

async function fetchJson(url: string): Promise<OpenMeteoHourly> {
  const res = await fetch(url, { headers: { accept: 'application/json' } });
  if (!res.ok) {
    const body = await res.text().catch(() => '');
    throw new Error(`Open-Meteo ${res.status}: ${body.slice(0, 200)}`);
  }
  return (await res.json()) as OpenMeteoHourly;
}

/**
 * Fetch hourly air-quality + pollen + weather covering the previous day and the
 * given day, in the location's local timezone. Returns a single aligned grid
 * keyed by the field names used throughout the app (which match Open-Meteo's).
 */
export async function fetchHourlyGrid(
  latitude: number,
  longitude: number,
  timezone: string,
  date: string,
): Promise<HourlyGrid> {
  const startDate = addDaysStr(date, -1);
  const endDate = date;
  const common = `latitude=${latitude}&longitude=${longitude}&timezone=${encodeURIComponent(
    timezone,
  )}&start_date=${startDate}&end_date=${endDate}`;

  const aqHourly = [...AIR_QUALITY_FIELDS, ...POLLEN_FIELDS].join(',');
  const wxHourly = WEATHER_FIELDS.join(',');

  const [aq, wx] = await Promise.all([
    fetchJson(`${AQ_URL}?${common}&hourly=${aqHourly}`),
    fetchJson(`${WX_URL}?${common}&hourly=${wxHourly}&wind_speed_unit=kmh`),
  ]);

  // Use the air-quality time grid as the canonical axis; align weather onto it.
  const time = aq.hourly?.time ?? wx.hourly?.time ?? [];
  const values: Partial<Record<EnvField, (number | null)[]>> = {};

  for (const f of [...AIR_QUALITY_FIELDS, ...POLLEN_FIELDS]) {
    const arr = aq.hourly?.[f];
    if (Array.isArray(arr)) values[f] = arr.map((v) => (typeof v === 'number' ? v : null));
  }

  const wxTime = wx.hourly?.time ?? [];
  const wxIndex = new Map(wxTime.map((t, i) => [t, i]));
  for (const f of WEATHER_FIELDS) {
    const arr = wx.hourly?.[f];
    if (Array.isArray(arr)) {
      values[f] = time.map((t) => {
        const i = wxIndex.get(t);
        const v = i === undefined ? undefined : arr[i];
        return typeof v === 'number' ? v : null;
      });
    }
  }

  return { time, values };
}
