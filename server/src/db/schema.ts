import { sqliteTable, integer, text, real, primaryKey } from 'drizzle-orm/sqlite-core';
import type { EnvRawHourly, EnvSummary, Region, EnvFetchStatus } from '@hay/shared';

// Singleton row (id = 1).
export const settings = sqliteTable('settings', {
  id: integer('id').primaryKey().default(1),
  homeLatitude: real('home_latitude'),
  homeLongitude: real('home_longitude'),
  homeLabel: text('home_label'),
  sleepStart: text('sleep_start').notNull().default('00:00'),
  sleepEnd: text('sleep_end').notNull().default('08:00'),
  reminderTimes: text('reminder_times', { mode: 'json' }).$type<string[]>().notNull().default(['07:00']),
  reminderMidday: integer('reminder_midday', { mode: 'boolean' }).notNull().default(false),
  reminderTimezone: text('reminder_timezone').notNull().default('Asia/Riyadh'),
  nasalSprayName: text('nasal_spray_name').notNull().default('Nasal spray'),
  onboardingComplete: integer('onboarding_complete', { mode: 'boolean' }).notNull().default(false),
});

export const medications = sqliteTable('medications', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  name: text('name').notNull(),
  activeIngredient: text('active_ingredient'),
  defaultDose: text('default_dose'),
  isActive: integer('is_active', { mode: 'boolean' }).notNull().default(true),
  sort: integer('sort').notNull().default(0),
});

export const symptomTags = sqliteTable('symptom_tags', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  label: text('label').notNull(),
  emoji: text('emoji').notNull().default(''),
  isActive: integer('is_active', { mode: 'boolean' }).notNull().default(true),
  sort: integer('sort').notNull().default(0),
  createdAt: text('created_at').notNull(),
  retiredAt: text('retired_at'),
});

export const dailyEntries = sqliteTable('daily_entries', {
  date: text('date').primaryKey(), // YYYY-MM-DD (local)
  timezone: text('timezone').notNull(),
  latitude: real('latitude').notNull(),
  longitude: real('longitude').notNull(),
  locationLabel: text('location_label').notNull().default(''),
  region: text('region').$type<Region>().notNull().default('other'),
  vas: real('vas').notNull(),
  nasalSprayTaken: integer('nasal_spray_taken', { mode: 'boolean' }).notNull().default(false),
  note: text('note'),
  envStatus: text('env_status').$type<EnvFetchStatus>().notNull().default('pending'),
  createdAt: text('created_at').notNull(),
  updatedAt: text('updated_at').notNull(),
});

export const dailyEntryTags = sqliteTable(
  'daily_entry_tags',
  {
    date: text('date')
      .notNull()
      .references(() => dailyEntries.date, { onDelete: 'cascade' }),
    tagId: integer('tag_id')
      .notNull()
      .references(() => symptomTags.id, { onDelete: 'cascade' }),
  },
  (t) => ({ pk: primaryKey({ columns: [t.date, t.tagId] }) }),
);

export const antihistamineEvents = sqliteTable('antihistamine_events', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  takenAt: text('taken_at').notNull(), // ISO timestamp
  medicationId: integer('medication_id')
    .notNull()
    .references(() => medications.id),
  note: text('note'),
  createdAt: text('created_at').notNull(),
});

export const envSnapshots = sqliteTable('env_snapshots', {
  date: text('date')
    .primaryKey()
    .references(() => dailyEntries.date, { onDelete: 'cascade' }),
  provider: text('provider').notNull().default('open-meteo'),
  fetchedAt: text('fetched_at').notNull(),
  latitude: real('latitude').notNull(),
  longitude: real('longitude').notNull(),
  timezone: text('timezone').notNull(),
  region: text('region').$type<Region>().notNull(),
  summary: text('summary', { mode: 'json' }).$type<EnvSummary>().notNull(),
  raw: text('raw', { mode: 'json' }).$type<EnvRawHourly>().notNull(),
});

export const pushSubscriptions = sqliteTable('push_subscriptions', {
  endpoint: text('endpoint').primaryKey(),
  p256dh: text('p256dh').notNull(),
  auth: text('auth').notNull(),
  createdAt: text('created_at').notNull(),
  lastUsed: text('last_used'),
});

export type SettingsRow = typeof settings.$inferSelect;
export type MedicationRow = typeof medications.$inferSelect;
export type SymptomTagRow = typeof symptomTags.$inferSelect;
export type DailyEntryRow = typeof dailyEntries.$inferSelect;
export type AntihistamineEventRow = typeof antihistamineEvents.$inferSelect;
export type EnvSnapshotRow = typeof envSnapshots.$inferSelect;
