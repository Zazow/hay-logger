import { drizzle } from 'drizzle-orm/better-sqlite3';
import Database from 'better-sqlite3';
import { mkdirSync } from 'node:fs';
import { dirname } from 'node:path';
import { config } from '../config.js';
import * as schema from './schema.js';

mkdirSync(dirname(config.databasePath), { recursive: true });

export const sqlite = new Database(config.databasePath);
sqlite.pragma('journal_mode = WAL');
sqlite.pragma('foreign_keys = ON');

/**
 * Idempotent schema creation so a fresh `docker run` boots with no separate
 * migration step. Mirrors src/db/schema.ts. drizzle-kit push remains available
 * for development.
 */
export function initSchema(): void {
  sqlite.exec(`
    CREATE TABLE IF NOT EXISTS settings (
      id INTEGER PRIMARY KEY DEFAULT 1,
      home_latitude REAL,
      home_longitude REAL,
      home_label TEXT,
      sleep_start TEXT NOT NULL DEFAULT '00:00',
      sleep_end TEXT NOT NULL DEFAULT '08:00',
      reminder_times TEXT NOT NULL DEFAULT '["07:00"]',
      reminder_midday INTEGER NOT NULL DEFAULT 0,
      reminder_timezone TEXT NOT NULL DEFAULT 'Asia/Riyadh',
      nasal_spray_name TEXT NOT NULL DEFAULT 'Nasal spray',
      onboarding_complete INTEGER NOT NULL DEFAULT 0
    );

    CREATE TABLE IF NOT EXISTS medications (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      active_ingredient TEXT,
      default_dose TEXT,
      is_active INTEGER NOT NULL DEFAULT 1,
      sort INTEGER NOT NULL DEFAULT 0
    );

    CREATE TABLE IF NOT EXISTS symptom_tags (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      label TEXT NOT NULL,
      emoji TEXT NOT NULL DEFAULT '',
      is_active INTEGER NOT NULL DEFAULT 1,
      sort INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL,
      retired_at TEXT
    );

    CREATE TABLE IF NOT EXISTS daily_entries (
      date TEXT PRIMARY KEY,
      timezone TEXT NOT NULL,
      latitude REAL NOT NULL,
      longitude REAL NOT NULL,
      location_label TEXT NOT NULL DEFAULT '',
      region TEXT NOT NULL DEFAULT 'other',
      vas REAL NOT NULL,
      nasal_spray_taken INTEGER NOT NULL DEFAULT 0,
      note TEXT,
      env_status TEXT NOT NULL DEFAULT 'pending',
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS daily_entry_tags (
      date TEXT NOT NULL REFERENCES daily_entries(date) ON DELETE CASCADE,
      tag_id INTEGER NOT NULL REFERENCES symptom_tags(id) ON DELETE CASCADE,
      PRIMARY KEY (date, tag_id)
    );

    CREATE TABLE IF NOT EXISTS antihistamine_events (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      taken_at TEXT NOT NULL,
      medication_id INTEGER NOT NULL REFERENCES medications(id),
      note TEXT,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS env_snapshots (
      date TEXT PRIMARY KEY REFERENCES daily_entries(date) ON DELETE CASCADE,
      provider TEXT NOT NULL DEFAULT 'open-meteo',
      fetched_at TEXT NOT NULL,
      latitude REAL NOT NULL,
      longitude REAL NOT NULL,
      timezone TEXT NOT NULL,
      region TEXT NOT NULL,
      summary TEXT NOT NULL,
      raw TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS push_subscriptions (
      endpoint TEXT PRIMARY KEY,
      p256dh TEXT NOT NULL,
      auth TEXT NOT NULL,
      created_at TEXT NOT NULL,
      last_used TEXT
    );

    CREATE INDEX IF NOT EXISTS idx_antihistamine_taken_at ON antihistamine_events(taken_at);
    CREATE INDEX IF NOT EXISTS idx_entry_tags_date ON daily_entry_tags(date);
  `);
}

export const db = drizzle(sqlite, { schema });
export { schema };
