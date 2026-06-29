import { Router } from 'express';
import { z } from 'zod';
import type { BootstrapResponse } from '@hay/shared';
import {
  getSettings,
  listMedications,
  listTags,
  mostRecentMedicationId,
  updateSettings,
  upsertMedication,
  upsertTag,
} from '../db/repo.js';
import { removeSubscription, saveSubscription, sendToAll, subscriptionCount } from '../services/push.js';

export const configRouter = Router();

// ── Bootstrap (everything the SPA needs on load) ─────────────────────────────
configRouter.get('/bootstrap', (_req, res) => {
  const body: BootstrapResponse = {
    settings: getSettings(),
    medications: listMedications(),
    tags: listTags(),
    mostRecentMedicationId: mostRecentMedicationId(),
  };
  res.json(body);
});

// ── Settings ─────────────────────────────────────────────────────────────────
const timeStr = z.string().regex(/^\d{2}:\d{2}$/);
const settingsSchema = z
  .object({
    homeLatitude: z.number().nullable(),
    homeLongitude: z.number().nullable(),
    homeLabel: z.string().nullable(),
    sleepStart: timeStr,
    sleepEnd: timeStr,
    reminderTimes: z.array(timeStr),
    reminderMidday: z.boolean(),
    reminderTimezone: z.string().min(1),
    nasalSprayName: z.string().min(1),
    onboardingComplete: z.boolean(),
  })
  .partial();

configRouter.get('/settings', (_req, res) => res.json(getSettings()));
configRouter.put('/settings', (req, res) => {
  const parsed = settingsSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Invalid settings' });
    return;
  }
  res.json(updateSettings(parsed.data));
});

// ── Medications ──────────────────────────────────────────────────────────────
const medSchema = z.object({
  id: z.number().optional(),
  name: z.string().min(1),
  activeIngredient: z.string().nullable().optional(),
  defaultDose: z.string().nullable().optional(),
  isActive: z.boolean().optional(),
});

configRouter.get('/medications', (_req, res) => res.json(listMedications()));
configRouter.post('/medications', (req, res) => {
  const parsed = medSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid medication' });
    return;
  }
  res.json(upsertMedication(parsed.data));
});

// ── Symptom tags ─────────────────────────────────────────────────────────────
const tagSchema = z.object({
  id: z.number().optional(),
  label: z.string().min(1),
  emoji: z.string().default(''),
  isActive: z.boolean().optional(),
});

configRouter.get('/tags', (_req, res) => res.json(listTags()));
configRouter.post('/tags', (req, res) => {
  const parsed = tagSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid tag' });
    return;
  }
  res.json(upsertTag(parsed.data));
});

// ── Push subscription ────────────────────────────────────────────────────────
const subSchema = z.object({
  endpoint: z.string().url(),
  keys: z.object({ p256dh: z.string(), auth: z.string() }),
});

configRouter.post('/push/subscribe', (req, res) => {
  const parsed = subSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid subscription' });
    return;
  }
  saveSubscription(parsed.data);
  res.json({ subscribed: true });
});

configRouter.post('/push/unsubscribe', (req, res) => {
  const endpoint = z.string().url().safeParse(req.body?.endpoint);
  if (endpoint.success) removeSubscription(endpoint.data);
  res.json({ subscribed: false, count: subscriptionCount() });
});

configRouter.post('/push/test', async (_req, res) => {
  const count = subscriptionCount();
  if (count === 0) {
    res.status(400).json({ error: 'No device subscribed. Enable reminders first.' });
    return;
  }
  await sendToAll({
    title: 'Hay Logger test 🌿',
    body: "Notifications work — your daily reminder will look like this.",
    url: '/',
  });
  res.json({ sent: true, count });
});
