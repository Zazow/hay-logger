import { mkdirSync, readdirSync, statSync, unlinkSync } from 'node:fs';
import { join } from 'node:path';
import cron from 'node-cron';
import { config } from '../config.js';
import { sqlite } from '../db/index.js';

const KEEP = 30;

export async function runBackup(): Promise<string> {
  mkdirSync(config.backupDir, { recursive: true });
  const stamp = new Date().toISOString().replace(/[:.]/g, '-');
  const dest = join(config.backupDir, `hay-${stamp}.sqlite`);
  await sqlite.backup(dest);
  pruneOld();
  return dest;
}

function pruneOld(): void {
  const files = readdirSync(config.backupDir)
    .filter((f) => f.startsWith('hay-') && f.endsWith('.sqlite'))
    .map((f) => ({ f, t: statSync(join(config.backupDir, f)).mtimeMs }))
    .sort((a, b) => b.t - a.t);
  for (const { f } of files.slice(KEEP)) {
    try {
      unlinkSync(join(config.backupDir, f));
    } catch {
      /* ignore */
    }
  }
}

/** Nightly backup at 03:30 server time. */
export function scheduleBackups(): void {
  cron.schedule('30 3 * * *', () => {
    runBackup()
      .then((p) => console.log(`[backup] wrote ${p}`))
      .catch((e) => console.error('[backup] failed:', (e as Error).message));
  });
}
