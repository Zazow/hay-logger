import webpush from 'web-push';
import { eq, sql } from 'drizzle-orm';
import type { PushSubscriptionRequest } from '@hay/shared';
import { config, pushEnabled } from '../config.js';
import { db } from '../db/index.js';
import { pushSubscriptions } from '../db/schema.js';

if (pushEnabled) {
  webpush.setVapidDetails(config.vapid.subject, config.vapid.publicKey, config.vapid.privateKey);
}

export function saveSubscription(sub: PushSubscriptionRequest): void {
  db.insert(pushSubscriptions)
    .values({ endpoint: sub.endpoint, p256dh: sub.keys.p256dh, auth: sub.keys.auth, createdAt: new Date().toISOString() })
    .onConflictDoUpdate({
      target: pushSubscriptions.endpoint,
      set: { p256dh: sub.keys.p256dh, auth: sub.keys.auth },
    })
    .run();
}

export function removeSubscription(endpoint: string): void {
  db.delete(pushSubscriptions).where(eq(pushSubscriptions.endpoint, endpoint)).run();
}

export function subscriptionCount(): number {
  return db.select({ c: sql<number>`count(*)` }).from(pushSubscriptions).get()?.c ?? 0;
}

export interface PushPayload {
  title: string;
  body: string;
  url?: string;
}

export async function sendToAll(payload: PushPayload): Promise<void> {
  if (!pushEnabled) return;
  const subs = db.select().from(pushSubscriptions).all();
  const data = JSON.stringify(payload);
  await Promise.all(
    subs.map(async (s) => {
      try {
        await webpush.sendNotification(
          { endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } },
          data,
        );
        db.update(pushSubscriptions).set({ lastUsed: new Date().toISOString() }).where(eq(pushSubscriptions.endpoint, s.endpoint)).run();
      } catch (err: unknown) {
        const status = (err as { statusCode?: number }).statusCode;
        if (status === 404 || status === 410) removeSubscription(s.endpoint);
      }
    }),
  );
}
