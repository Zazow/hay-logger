import cron from 'node-cron';
import { pushEnabled } from '../config.js';
import { getEntry, getSettings } from '../db/repo.js';
import { localParts } from '../lib/time.js';
import { sendToAll } from './push.js';

const sentSlots = new Set<string>(); // `${date}:${time}` already nudged

/**
 * Smart reminder: every minute, in the user's reminder timezone, fire a push
 * ONLY if the configured time has arrived and today's entry is still missing.
 */
export function scheduleReminders(): void {
  if (!pushEnabled) {
    console.log('[reminders] VAPID keys not set — push reminders disabled.');
    return;
  }

  cron.schedule('* * * * *', () => {
    try {
      const settings = getSettings();
      const { date, time } = localParts(settings.reminderTimezone);
      const slots = [...settings.reminderTimes];
      if (settings.reminderMidday) slots.push('12:00');
      if (!slots.includes(time)) return;

      const slotKey = `${date}:${time}`;
      if (sentSlots.has(slotKey)) return;

      if (getEntry(date, false)) return; // already logged today

      sentSlots.add(slotKey);
      // keep the set small
      if (sentSlots.size > 50) sentSlots.clear();

      void sendToAll({
        title: 'Hay fever check-in',
        body: "Good morning — how's your nose today? Tap to log before you forget.",
        url: '/',
      });
    } catch (err) {
      console.error('[reminders] tick failed:', (err as Error).message);
    }
  });
}
