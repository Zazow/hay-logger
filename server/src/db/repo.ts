import { and, asc, desc, eq, gte, inArray, lte, sql } from 'drizzle-orm';
import type {
  AntihistamineEvent,
  DailyEntry,
  EnvSnapshot,
  Medication,
  Settings,
  SymptomTag,
} from '@hay/shared';
import { db } from './index.js';
import {
  antihistamineEvents,
  dailyEntries,
  dailyEntryTags,
  envSnapshots,
  medications,
  settings,
  symptomTags,
  type AntihistamineEventRow,
  type DailyEntryRow,
  type EnvSnapshotRow,
  type MedicationRow,
  type SettingsRow,
  type SymptomTagRow,
} from './schema.js';

// ── Settings ─────────────────────────────────────────────────────────────────

export function getSettings(): Settings {
  let row = db.select().from(settings).where(eq(settings.id, 1)).get();
  if (!row) {
    db.insert(settings).values({ id: 1 }).run();
    row = db.select().from(settings).where(eq(settings.id, 1)).get();
  }
  return settingsToDto(row!);
}

function settingsToDto(r: SettingsRow): Settings {
  return {
    homeLatitude: r.homeLatitude,
    homeLongitude: r.homeLongitude,
    homeLabel: r.homeLabel,
    sleepStart: r.sleepStart,
    sleepEnd: r.sleepEnd,
    reminderTimes: r.reminderTimes,
    reminderMidday: r.reminderMidday,
    reminderTimezone: r.reminderTimezone,
    nasalSprayName: r.nasalSprayName,
    onboardingComplete: r.onboardingComplete,
  };
}

export function updateSettings(patch: Partial<Settings>): Settings {
  getSettings(); // ensure row exists
  db.update(settings).set(patch).where(eq(settings.id, 1)).run();
  return getSettings();
}

// ── Medications ──────────────────────────────────────────────────────────────

function medToDto(r: MedicationRow): Medication {
  return {
    id: r.id,
    name: r.name,
    activeIngredient: r.activeIngredient,
    defaultDose: r.defaultDose,
    isActive: r.isActive,
    sort: r.sort,
  };
}

export function listMedications(includeInactive = true): Medication[] {
  const rows = db
    .select()
    .from(medications)
    .orderBy(asc(medications.sort), asc(medications.id))
    .all();
  return rows.filter((r) => includeInactive || r.isActive).map(medToDto);
}

export function upsertMedication(input: {
  id?: number;
  name: string;
  activeIngredient?: string | null;
  defaultDose?: string | null;
  isActive?: boolean;
}): Medication {
  if (input.id) {
    db.update(medications)
      .set({
        name: input.name,
        activeIngredient: input.activeIngredient ?? null,
        defaultDose: input.defaultDose ?? null,
        ...(input.isActive === undefined ? {} : { isActive: input.isActive }),
      })
      .where(eq(medications.id, input.id))
      .run();
    const updated = db.select().from(medications).where(eq(medications.id, input.id)).get();
    if (!updated) throw new Error(`Medication ${input.id} not found`);
    return medToDto(updated);
  }
  const maxSort = db.select({ m: sql<number>`coalesce(max(sort), -1)` }).from(medications).get()?.m ?? -1;
  const res = db
    .insert(medications)
    .values({
      name: input.name,
      activeIngredient: input.activeIngredient ?? null,
      defaultDose: input.defaultDose ?? null,
      isActive: input.isActive ?? true,
      sort: maxSort + 1,
    })
    .run();
  return medToDto(db.select().from(medications).where(eq(medications.id, Number(res.lastInsertRowid))).get()!);
}

export function mostRecentMedicationId(): number | null {
  const row = db
    .select({ medicationId: antihistamineEvents.medicationId })
    .from(antihistamineEvents)
    .orderBy(desc(antihistamineEvents.takenAt))
    .limit(1)
    .get();
  if (row) return row.medicationId;
  const first = db.select().from(medications).where(eq(medications.isActive, true)).orderBy(asc(medications.sort)).get();
  return first?.id ?? null;
}

// ── Tags ─────────────────────────────────────────────────────────────────────

function tagToDto(r: SymptomTagRow): SymptomTag {
  return { id: r.id, label: r.label, emoji: r.emoji, isActive: r.isActive, sort: r.sort };
}

export function listTags(includeInactive = true): SymptomTag[] {
  const rows = db.select().from(symptomTags).orderBy(asc(symptomTags.sort), asc(symptomTags.id)).all();
  return rows.filter((r) => includeInactive || r.isActive).map(tagToDto);
}

export function upsertTag(input: { id?: number; label: string; emoji: string; isActive?: boolean }): SymptomTag {
  if (input.id) {
    db.update(symptomTags)
      .set({
        label: input.label,
        emoji: input.emoji,
        ...(input.isActive === undefined ? {} : { isActive: input.isActive, retiredAt: input.isActive ? null : new Date().toISOString() }),
      })
      .where(eq(symptomTags.id, input.id))
      .run();
    const updated = db.select().from(symptomTags).where(eq(symptomTags.id, input.id)).get();
    if (!updated) throw new Error(`Tag ${input.id} not found`);
    return tagToDto(updated);
  }
  const maxSort = db.select({ m: sql<number>`coalesce(max(sort), -1)` }).from(symptomTags).get()?.m ?? -1;
  const res = db
    .insert(symptomTags)
    .values({ label: input.label, emoji: input.emoji, sort: maxSort + 1, createdAt: new Date().toISOString() })
    .run();
  return tagToDto(db.select().from(symptomTags).where(eq(symptomTags.id, Number(res.lastInsertRowid))).get()!);
}

// ── Env snapshots ────────────────────────────────────────────────────────────

function snapshotToDto(r: EnvSnapshotRow): EnvSnapshot {
  return {
    provider: 'open-meteo',
    fetchedAt: r.fetchedAt,
    latitude: r.latitude,
    longitude: r.longitude,
    timezone: r.timezone,
    region: r.region,
    summary: r.summary,
    raw: r.raw,
  };
}

export function saveSnapshot(date: string, snap: EnvSnapshot): void {
  db.insert(envSnapshots)
    .values({
      date,
      provider: 'open-meteo',
      fetchedAt: snap.fetchedAt,
      latitude: snap.latitude,
      longitude: snap.longitude,
      timezone: snap.timezone,
      region: snap.region,
      summary: snap.summary,
      raw: snap.raw,
    })
    .onConflictDoUpdate({
      target: envSnapshots.date,
      set: {
        fetchedAt: snap.fetchedAt,
        latitude: snap.latitude,
        longitude: snap.longitude,
        timezone: snap.timezone,
        region: snap.region,
        summary: snap.summary,
        raw: snap.raw,
      },
    })
    .run();
}

export function getSnapshot(date: string): EnvSnapshot | null {
  const r = db.select().from(envSnapshots).where(eq(envSnapshots.date, date)).get();
  return r ? snapshotToDto(r) : null;
}

// ── Daily entries ────────────────────────────────────────────────────────────

function entryRowToDto(r: DailyEntryRow, tagIds: number[], env: EnvSnapshot | null): DailyEntry {
  return {
    date: r.date,
    timezone: r.timezone,
    latitude: r.latitude,
    longitude: r.longitude,
    locationLabel: r.locationLabel,
    region: r.region,
    vas: r.vas,
    nasalSprayTaken: r.nasalSprayTaken,
    note: r.note,
    tagIds,
    envStatus: r.envStatus,
    env,
    createdAt: r.createdAt,
    updatedAt: r.updatedAt,
  };
}

function tagIdsFor(date: string): number[] {
  return db.select({ tagId: dailyEntryTags.tagId }).from(dailyEntryTags).where(eq(dailyEntryTags.date, date)).all().map((x) => x.tagId);
}

export function getEntry(date: string, withEnv = true): DailyEntry | null {
  const r = db.select().from(dailyEntries).where(eq(dailyEntries.date, date)).get();
  if (!r) return null;
  return entryRowToDto(r, tagIdsFor(date), withEnv ? getSnapshot(date) : null);
}

export interface UpsertEntryInput {
  date: string;
  timezone: string;
  latitude: number;
  longitude: number;
  locationLabel: string;
  region: DailyEntry['region'];
  vas: number;
  nasalSprayTaken: boolean;
  note: string | null;
  tagIds: number[];
}

export function upsertEntry(input: UpsertEntryInput): void {
  const now = new Date().toISOString();
  const existing = db.select().from(dailyEntries).where(eq(dailyEntries.date, input.date)).get();
  db.insert(dailyEntries)
    .values({
      date: input.date,
      timezone: input.timezone,
      latitude: input.latitude,
      longitude: input.longitude,
      locationLabel: input.locationLabel,
      region: input.region,
      vas: input.vas,
      nasalSprayTaken: input.nasalSprayTaken,
      note: input.note,
      envStatus: 'pending',
      createdAt: existing?.createdAt ?? now,
      updatedAt: now,
    })
    .onConflictDoUpdate({
      target: dailyEntries.date,
      set: {
        timezone: input.timezone,
        latitude: input.latitude,
        longitude: input.longitude,
        locationLabel: input.locationLabel,
        region: input.region,
        vas: input.vas,
        nasalSprayTaken: input.nasalSprayTaken,
        note: input.note,
        updatedAt: now,
      },
    })
    .run();

  // Replace the tag set.
  db.delete(dailyEntryTags).where(eq(dailyEntryTags.date, input.date)).run();
  const validTagIds = input.tagIds.length
    ? db.select({ id: symptomTags.id }).from(symptomTags).where(inArray(symptomTags.id, input.tagIds)).all().map((x) => x.id)
    : [];
  for (const tagId of validTagIds) {
    db.insert(dailyEntryTags).values({ date: input.date, tagId }).onConflictDoNothing().run();
  }
}

export function setEntryEnvStatus(date: string, status: DailyEntry['envStatus']): void {
  db.update(dailyEntries).set({ envStatus: status }).where(eq(dailyEntries.date, date)).run();
}

export function listEntries(from: string, to: string, withEnv = false): DailyEntry[] {
  const rows = db
    .select()
    .from(dailyEntries)
    .where(and(gte(dailyEntries.date, from), lte(dailyEntries.date, to)))
    .orderBy(asc(dailyEntries.date))
    .all();

  // Batch-load tags.
  const tagRows = rows.length
    ? db
        .select()
        .from(dailyEntryTags)
        .where(and(gte(dailyEntryTags.date, from), lte(dailyEntryTags.date, to)))
        .all()
    : [];
  const tagsByDate = new Map<string, number[]>();
  for (const t of tagRows) {
    const arr = tagsByDate.get(t.date) ?? [];
    arr.push(t.tagId);
    tagsByDate.set(t.date, arr);
  }

  return rows.map((r) =>
    entryRowToDto(r, tagsByDate.get(r.date) ?? [], withEnv ? getSnapshot(r.date) : null),
  );
}

// ── Antihistamine events ─────────────────────────────────────────────────────

function eventToDto(r: AntihistamineEventRow, medName: string): AntihistamineEvent {
  return { id: r.id, takenAt: r.takenAt, medicationId: r.medicationId, medicationName: medName, note: r.note };
}

export function createAntihistamineEvent(input: { medicationId: number; takenAt: string; note: string | null }): AntihistamineEvent {
  const res = db
    .insert(antihistamineEvents)
    .values({ medicationId: input.medicationId, takenAt: input.takenAt, note: input.note, createdAt: new Date().toISOString() })
    .run();
  const row = db.select().from(antihistamineEvents).where(eq(antihistamineEvents.id, Number(res.lastInsertRowid))).get()!;
  const med = db.select().from(medications).where(eq(medications.id, row.medicationId)).get();
  return eventToDto(row, med?.name ?? 'Unknown');
}

export function deleteAntihistamineEvent(id: number): void {
  db.delete(antihistamineEvents).where(eq(antihistamineEvents.id, id)).run();
}

export function listAntihistamineEvents(fromIso: string, toIso: string): AntihistamineEvent[] {
  const rows = db
    .select()
    .from(antihistamineEvents)
    .where(and(gte(antihistamineEvents.takenAt, fromIso), lte(antihistamineEvents.takenAt, toIso)))
    .orderBy(desc(antihistamineEvents.takenAt))
    .all();
  const meds = new Map(db.select().from(medications).all().map((m) => [m.id, m.name]));
  return rows.map((r) => eventToDto(r, meds.get(r.medicationId) ?? 'Unknown'));
}

/** Map of localDate(in tz) -> count of antihistamine events, for a date range. */
export function antihistamineDayCounts(fromIso: string, toIso: string, tz: string): Map<string, number> {
  const rows = db
    .select()
    .from(antihistamineEvents)
    .where(and(gte(antihistamineEvents.takenAt, fromIso), lte(antihistamineEvents.takenAt, toIso)))
    .all();
  const map = new Map<string, number>();
  const fmt = new Intl.DateTimeFormat('en-CA', { timeZone: tz, year: 'numeric', month: '2-digit', day: '2-digit' });
  for (const r of rows) {
    const localDate = fmt.format(new Date(r.takenAt));
    map.set(localDate, (map.get(localDate) ?? 0) + 1);
  }
  return map;
}
