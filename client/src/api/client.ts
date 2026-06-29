import type {
  AntihistamineEvent,
  BootstrapResponse,
  CreateAntihistamineEventRequest,
  DailyEntry,
  DashboardResponse,
  Medication,
  MeResponse,
  ReportRange,
  ReportResponse,
  Settings,
  SymptomTag,
  UpdateSettingsRequest,
  UpsertEntryRequest,
  UpsertMedicationRequest,
  UpsertTagRequest,
} from '@hay/shared';

export class ApiError extends Error {
  constructor(public status: number, message: string) {
    super(message);
  }
}

async function req<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(`/api${path}`, {
    credentials: 'include',
    headers: { 'Content-Type': 'application/json' },
    ...init,
  });
  if (!res.ok) {
    let message = res.statusText;
    try {
      const body = (await res.json()) as { error?: string };
      if (body.error) message = body.error;
    } catch {
      /* ignore */
    }
    throw new ApiError(res.status, message);
  }
  if (res.status === 204) return undefined as T;
  const ct = res.headers.get('content-type') ?? '';
  return (ct.includes('application/json') ? await res.json() : await res.text()) as T;
}

const body = (data: unknown): RequestInit => ({ body: JSON.stringify(data) });

export const api = {
  // Auth
  me: () => req<MeResponse>('/auth/me'),
  login: (username: string, password: string) =>
    req<{ authenticated: boolean }>('/auth/login', { method: 'POST', ...body({ username, password }) }),
  logout: () => req<{ authenticated: boolean }>('/auth/logout', { method: 'POST' }),

  // Bootstrap + config
  bootstrap: () => req<BootstrapResponse>('/bootstrap'),
  getSettings: () => req<Settings>('/settings'),
  updateSettings: (patch: UpdateSettingsRequest) => req<Settings>('/settings', { method: 'PUT', ...body(patch) }),
  listMedications: () => req<Medication[]>('/medications'),
  upsertMedication: (m: UpsertMedicationRequest) => req<Medication>('/medications', { method: 'POST', ...body(m) }),
  listTags: () => req<SymptomTag[]>('/tags'),
  upsertTag: (t: UpsertTagRequest) => req<SymptomTag>('/tags', { method: 'POST', ...body(t) }),

  // Entries
  getEntry: (date: string) => req<DailyEntry>(`/entries/${date}`),
  listEntries: (from: string, to: string) => req<DailyEntry[]>(`/entries?from=${from}&to=${to}`),
  upsertEntry: (e: UpsertEntryRequest) => req<DailyEntry>('/entries', { method: 'PUT', ...body(e) }),
  refreshEnv: (date: string) => req<DailyEntry>(`/entries/${date}/refresh-env`, { method: 'POST' }),

  // Antihistamine events
  listAntihistamine: (from?: string, to?: string) => {
    const qs = new URLSearchParams();
    if (from) qs.set('from', from);
    if (to) qs.set('to', to);
    return req<AntihistamineEvent[]>(`/antihistamine?${qs.toString()}`);
  },
  createAntihistamine: (e: CreateAntihistamineEventRequest) =>
    req<AntihistamineEvent>('/antihistamine', { method: 'POST', ...body(e) }),
  deleteAntihistamine: (id: number) => req<{ deleted: boolean }>(`/antihistamine/${id}`, { method: 'DELETE' }),

  // Insights
  dashboard: (from?: string, to?: string) => {
    const qs = new URLSearchParams();
    if (from) qs.set('from', from);
    if (to) qs.set('to', to);
    return req<DashboardResponse>(`/dashboard?${qs.toString()}`);
  },
  report: (range: ReportRange) => req<ReportResponse>(`/report?range=${range}`),

  // Push
  subscribePush: (sub: { endpoint: string; keys: { p256dh: string; auth: string } }) =>
    req<{ subscribed: boolean }>('/push/subscribe', { method: 'POST', ...body(sub) }),
  unsubscribePush: (endpoint: string) =>
    req<{ subscribed: boolean }>('/push/unsubscribe', { method: 'POST', ...body({ endpoint }) }),
  testPush: () => req<{ sent: boolean; count: number }>('/push/test', { method: 'POST' }),
};

export const exportUrl = (format: 'csv' | 'json') => `/api/export?format=${format}`;
