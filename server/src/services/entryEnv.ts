import { getEntry, getSettings, saveSnapshot, setEntryEnvStatus } from '../db/repo.js';
import { buildSnapshot } from '../env/snapshot.js';

/** Fetch the Open-Meteo snapshot for an entry and persist it. Safe to call fire-and-forget. */
export async function fetchAndStoreEnv(date: string): Promise<'ok' | 'failed'> {
  const entry = getEntry(date, false);
  if (!entry) return 'failed';
  const s = getSettings();
  try {
    const snap = await buildSnapshot({
      latitude: entry.latitude,
      longitude: entry.longitude,
      timezone: entry.timezone,
      date,
      sleepStart: s.sleepStart,
      sleepEnd: s.sleepEnd,
    });
    saveSnapshot(date, snap);
    setEntryEnvStatus(date, 'ok');
    return 'ok';
  } catch (err) {
    console.error(`[env] snapshot failed for ${date}:`, (err as Error).message);
    setEntryEnvStatus(date, 'failed');
    return 'failed';
  }
}
