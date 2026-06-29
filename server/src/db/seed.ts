import { sql } from 'drizzle-orm';
import { SEED_MEDICATIONS, SEED_TAGS } from '@hay/shared';
import { db, initSchema, sqlite } from './index.js';
import { medications, settings, symptomTags } from './schema.js';

/** Idempotent: creates the singleton settings row and seeds meds/tags if empty. */
export function seedIfEmpty(): void {
  initSchema();

  const settingsCount = db.select({ c: sql<number>`count(*)` }).from(settings).all()[0]?.c ?? 0;
  if (settingsCount === 0) {
    db.insert(settings).values({ id: 1, reminderTimezone: 'Asia/Riyadh' }).run();
  }

  const medCount = db.select({ c: sql<number>`count(*)` }).from(medications).all()[0]?.c ?? 0;
  if (medCount === 0) {
    SEED_MEDICATIONS.forEach((m, i) =>
      db
        .insert(medications)
        .values({ name: m.name, activeIngredient: m.activeIngredient, defaultDose: m.defaultDose, sort: i })
        .run(),
    );
  }

  const tagCount = db.select({ c: sql<number>`count(*)` }).from(symptomTags).all()[0]?.c ?? 0;
  if (tagCount === 0) {
    const now = new Date().toISOString();
    SEED_TAGS.forEach((t, i) =>
      db.insert(symptomTags).values({ label: t.label, emoji: t.emoji, sort: i, createdAt: now }).run(),
    );
  }
}

// Allow `npm run db:seed` to run this directly.
if (import.meta.url === `file://${process.argv[1]}`) {
  seedIfEmpty();
  console.log('Seed complete.');
  sqlite.close();
}
