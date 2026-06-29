// ─────────────────────────────────────────────────────────────────────────────
// @hay/shared — the single source of truth for the API contract and domain model.
// Imported verbatim by both the Express server and the React client.
// ─────────────────────────────────────────────────────────────────────────────

// ── Domain enums ─────────────────────────────────────────────────────────────

/** Which CAMS model / interpretation applies to the entry's location. */
export type Region = 'saudi' | 'europe' | 'other';

/** ARIA VAS control bands on the 0–10 scale. */
export type ControlBand = 'well' | 'partly' | 'uncontrolled';

export function vasBand(vas: number): ControlBand {
  if (vas < 2) return 'well';
  if (vas < 5) return 'partly';
  return 'uncontrolled';
}

export const CONTROL_BAND_LABEL: Record<ControlBand, string> = {
  well: 'Well controlled',
  partly: 'Partly controlled',
  uncontrolled: 'Uncontrolled',
};

// ── Environmental field catalogue ────────────────────────────────────────────

/** Air-quality / particulate fields (available globally via Open-Meteo / CAMS). */
export const AIR_QUALITY_FIELDS = [
  'pm2_5',
  'pm10',
  'dust',
  'ozone',
  'nitrogen_dioxide',
  'sulphur_dioxide',
  'carbon_monoxide',
  'ammonia',
  'aerosol_optical_depth',
  'us_aqi',
  'european_aqi',
] as const;
export type AirQualityField = (typeof AIR_QUALITY_FIELDS)[number];

/** Pollen fields — meaningful in Europe only (null in Saudi Arabia). */
export const POLLEN_FIELDS = [
  'alder_pollen',
  'birch_pollen',
  'grass_pollen',
  'mugwort_pollen',
  'olive_pollen',
  'ragweed_pollen',
] as const;
export type PollenField = (typeof POLLEN_FIELDS)[number];

/** Weather context fields. */
export const WEATHER_FIELDS = [
  'temperature_2m',
  'relative_humidity_2m',
  'dew_point_2m',
  'wind_speed_10m',
  'wind_direction_10m',
  'wind_gusts_10m',
  'surface_pressure',
  'precipitation',
  'uv_index',
] as const;
export type WeatherField = (typeof WEATHER_FIELDS)[number];

export type EnvField = AirQualityField | PollenField | WeatherField;

export const ALL_ENV_FIELDS: EnvField[] = [
  ...AIR_QUALITY_FIELDS,
  ...POLLEN_FIELDS,
  ...WEATHER_FIELDS,
];

/** Human labels + units for display. */
export const ENV_FIELD_META: Record<EnvField, { label: string; unit: string; pollen?: boolean }> = {
  pm2_5: { label: 'PM2.5', unit: 'µg/m³' },
  pm10: { label: 'PM10', unit: 'µg/m³' },
  dust: { label: 'Dust', unit: 'µg/m³' },
  ozone: { label: 'Ozone', unit: 'µg/m³' },
  nitrogen_dioxide: { label: 'NO₂', unit: 'µg/m³' },
  sulphur_dioxide: { label: 'SO₂', unit: 'µg/m³' },
  carbon_monoxide: { label: 'CO', unit: 'µg/m³' },
  ammonia: { label: 'NH₃', unit: 'µg/m³' },
  aerosol_optical_depth: { label: 'Aerosol optical depth', unit: '' },
  us_aqi: { label: 'US AQI', unit: '' },
  european_aqi: { label: 'European AQI', unit: '' },
  alder_pollen: { label: 'Alder pollen', unit: 'grains/m³', pollen: true },
  birch_pollen: { label: 'Birch pollen', unit: 'grains/m³', pollen: true },
  grass_pollen: { label: 'Grass pollen', unit: 'grains/m³', pollen: true },
  mugwort_pollen: { label: 'Mugwort pollen', unit: 'grains/m³', pollen: true },
  olive_pollen: { label: 'Olive pollen', unit: 'grains/m³', pollen: true },
  ragweed_pollen: { label: 'Ragweed pollen', unit: 'grains/m³', pollen: true },
  temperature_2m: { label: 'Temperature', unit: '°C' },
  relative_humidity_2m: { label: 'Humidity', unit: '%' },
  dew_point_2m: { label: 'Dew point', unit: '°C' },
  wind_speed_10m: { label: 'Wind speed', unit: 'km/h' },
  wind_direction_10m: { label: 'Wind direction', unit: '°' },
  wind_gusts_10m: { label: 'Wind gusts', unit: 'km/h' },
  surface_pressure: { label: 'Pressure', unit: 'hPa' },
  precipitation: { label: 'Precipitation', unit: 'mm' },
  uv_index: { label: 'UV index', unit: '' },
};

// ── Environmental snapshot shape ─────────────────────────────────────────────

/** Three time windows captured per entry, relative to the morning reading. */
export type EnvWindow = 'overnight' | 'previousDay' | 'morning';

/** Per-field, per-window aggregate. `morning` is an instant value (mean==max). */
export interface WindowStat {
  mean: number | null;
  max: number | null;
}

/** summary[field][window] = { mean, max }.  Pollen fields are null outside Europe. */
export type EnvSummary = Partial<Record<EnvField, Record<EnvWindow, WindowStat>>>;

/** Raw hourly arrays kept for future-proof re-analysis (no historical API). */
export interface EnvRawHourly {
  time: string[]; // ISO local timestamps
  values: Partial<Record<EnvField, (number | null)[]>>;
}

export interface EnvSnapshot {
  provider: 'open-meteo';
  fetchedAt: string;
  latitude: number;
  longitude: number;
  timezone: string;
  region: Region;
  summary: EnvSummary;
  raw: EnvRawHourly;
}

// ── Core records ─────────────────────────────────────────────────────────────

export interface SymptomTag {
  id: number;
  label: string;
  emoji: string;
  isActive: boolean;
  sort: number;
}

export interface Medication {
  id: number;
  name: string;
  activeIngredient: string | null;
  defaultDose: string | null;
  isActive: boolean;
  sort: number;
}

export interface AntihistamineEvent {
  id: number;
  takenAt: string; // ISO timestamp
  medicationId: number;
  medicationName: string;
  note: string | null;
}

export type EnvFetchStatus = 'pending' | 'ok' | 'failed';

export interface DailyEntry {
  date: string; // local calendar day, YYYY-MM-DD
  timezone: string;
  latitude: number;
  longitude: number;
  locationLabel: string;
  region: Region;
  vas: number; // 0–10
  nasalSprayTaken: boolean;
  note: string | null;
  tagIds: number[];
  envStatus: EnvFetchStatus;
  env: EnvSnapshot | null;
  createdAt: string;
  updatedAt: string;
}

export interface Settings {
  homeLatitude: number | null;
  homeLongitude: number | null;
  homeLabel: string | null;
  sleepStart: string; // 'HH:MM' local
  sleepEnd: string; // 'HH:MM' local
  reminderTimes: string[]; // ['07:00']
  reminderMidday: boolean;
  reminderTimezone: string;
  nasalSprayName: string;
  onboardingComplete: boolean;
}

// ── Request DTOs ─────────────────────────────────────────────────────────────

export interface LoginRequest {
  username: string;
  password: string;
}

export interface UpsertEntryRequest {
  date: string;
  vas: number;
  nasalSprayTaken: boolean;
  note?: string | null;
  tagIds: number[];
  latitude: number;
  longitude: number;
  locationLabel?: string;
  timezone: string;
}

export interface CreateAntihistamineEventRequest {
  medicationId: number;
  takenAt?: string; // defaults to now
  note?: string | null;
}

export interface UpsertMedicationRequest {
  id?: number;
  name: string;
  activeIngredient?: string | null;
  defaultDose?: string | null;
  isActive?: boolean;
}

export interface UpsertTagRequest {
  id?: number;
  label: string;
  emoji: string;
  isActive?: boolean;
}

export type UpdateSettingsRequest = Partial<Omit<Settings, 'onboardingComplete'>> & {
  onboardingComplete?: boolean;
};

export interface PushSubscriptionRequest {
  endpoint: string;
  keys: { p256dh: string; auth: string };
}

// ── Response DTOs ────────────────────────────────────────────────────────────

export interface AuthState {
  authenticated: boolean;
  username?: string;
}

export interface MeResponse extends AuthState {
  vapidPublicKey: string;
  pushSubscribed: boolean;
}

export interface BootstrapResponse {
  settings: Settings;
  medications: Medication[];
  tags: SymptomTag[];
  mostRecentMedicationId: number | null;
}

export interface ApiError {
  error: string;
}

// ── Dashboard ────────────────────────────────────────────────────────────────

export interface CalendarCell {
  date: string;
  vas: number | null;
  band: ControlBand | null;
  nasalSprayTaken: boolean | null;
  antihistamineCount: number;
  region: Region | null;
  /** Headline particulate exposure (overnight max dust) for the underline bar. */
  dust: number | null;
  pm2_5: number | null;
  logged: boolean;
}

export interface TimelinePoint {
  date: string;
  vas: number | null;
  vasSmoothed: number | null;
  region: Region | null;
  nasalSprayTaken: boolean | null;
  antihistamineCount: number;
  env: Partial<Record<EnvField, number | null>>; // overnight mean per field
}

export interface ControlSummary {
  daysLogged: number;
  daysInRange: number;
  completeness: number; // 0–1
  meanVas: number | null;
  medianVas: number | null;
  iqr: [number, number] | null;
  bandCounts: Record<ControlBand, number>;
  bandPct: Record<ControlBand, number>;
  uncontrolledStreaks: number; // count of 3+ consecutive uncontrolled-day episodes
  nasalSprayAdherencePct: number | null;
  antihistamineDays: number;
  ariaClass: string; // e.g. "Intermittent, mild" (heuristic)
}

export interface DashboardResponse {
  range: { from: string; to: string };
  calendar: CalendarCell[];
  timeline: TimelinePoint[];
  summary: ControlSummary;
  byRegion: Partial<Record<Region, ControlSummary>>;
  /** Which env fields actually have data in this range (for chart selection). */
  availableEnvFields: EnvField[];
}

export type ReportRange = '28d' | '90d' | 'all';

export interface ReportResponse {
  generatedAt: string;
  range: { from: string; to: string; label: string };
  summary: ControlSummary;
  byRegion: Partial<Record<Region, ControlSummary>>;
  timeline: TimelinePoint[];
  topTags: { label: string; emoji: string; count: number; pct: number }[];
  medications: { name: string; activeIngredient: string | null; days: number }[];
  entries: DailyEntry[]; // appendix
  nasalSprayName: string;
}

// ── Misc ─────────────────────────────────────────────────────────────────────

export const SEED_TAGS: { label: string; emoji: string }[] = [
  { label: 'Runny nose', emoji: '🤧' },
  { label: 'Sneezing', emoji: '💨' },
  { label: 'Itchy eyes (behind)', emoji: '👁️' },
  { label: 'Watery eyes', emoji: '💧' },
];

export const SEED_MEDICATIONS: { name: string; activeIngredient: string; defaultDose: string }[] = [
  { name: 'Telfast', activeIngredient: 'Fexofenadine', defaultDose: '180 mg' },
  { name: 'Darine', activeIngredient: 'Desloratadine', defaultDose: '5 mg' },
];

export function isoDate(d: Date): string {
  return d.toISOString().slice(0, 10);
}
