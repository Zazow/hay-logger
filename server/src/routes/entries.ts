import { Router } from 'express';
import { z } from 'zod';
import {
  createAntihistamineEvent,
  deleteAntihistamineEvent,
  getEntry,
  listAntihistamineEvents,
  listEntries,
  upsertEntry,
} from '../db/repo.js';
import { regionFor } from '../env/region.js';
import { fetchAndStoreEnv } from '../services/entryEnv.js';

export const entriesRouter = Router();

const dateStr = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);

const upsertSchema = z.object({
  date: dateStr,
  vas: z.number().min(0).max(10),
  nasalSprayTaken: z.boolean(),
  note: z.string().nullable().optional(),
  tagIds: z.array(z.number()),
  latitude: z.number().min(-90).max(90),
  longitude: z.number().min(-180).max(180),
  locationLabel: z.string().optional(),
  timezone: z.string().min(1),
});

entriesRouter.get('/entries', (req, res) => {
  const from = dateStr.safeParse(req.query.from);
  const to = dateStr.safeParse(req.query.to);
  if (!from.success || !to.success) {
    res.status(400).json({ error: 'from and to (YYYY-MM-DD) required' });
    return;
  }
  res.json(listEntries(from.data, to.data, false));
});

entriesRouter.get('/entries/:date', (req, res) => {
  const date = dateStr.safeParse(req.params.date);
  if (!date.success) {
    res.status(400).json({ error: 'Invalid date' });
    return;
  }
  const entry = getEntry(date.data, true);
  if (!entry) {
    res.status(404).json({ error: 'Not found' });
    return;
  }
  res.json(entry);
});

entriesRouter.put('/entries', (req, res) => {
  const parsed = upsertSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Invalid entry' });
    return;
  }
  const d = parsed.data;
  upsertEntry({
    date: d.date,
    timezone: d.timezone,
    latitude: d.latitude,
    longitude: d.longitude,
    locationLabel: d.locationLabel ?? '',
    region: regionFor(d.latitude, d.longitude),
    vas: d.vas,
    nasalSprayTaken: d.nasalSprayTaken,
    note: d.note ?? null,
    tagIds: d.tagIds,
  });

  // Fetch the environmental snapshot in the background.
  void fetchAndStoreEnv(d.date);

  res.json(getEntry(d.date, true));
});

entriesRouter.post('/entries/:date/refresh-env', async (req, res) => {
  const date = dateStr.safeParse(req.params.date);
  if (!date.success) {
    res.status(400).json({ error: 'Invalid date' });
    return;
  }
  await fetchAndStoreEnv(date.data);
  const entry = getEntry(date.data, true);
  if (!entry) {
    res.status(404).json({ error: 'Not found' });
    return;
  }
  res.json(entry);
});

// ── Antihistamine events ─────────────────────────────────────────────────────

const createEventSchema = z.object({
  medicationId: z.number(),
  takenAt: z.string().datetime().optional(),
  note: z.string().nullable().optional(),
});

entriesRouter.get('/antihistamine', (req, res) => {
  const from = z.string().optional().safeParse(req.query.from);
  const to = z.string().optional().safeParse(req.query.to);
  const fromIso = (from.success && from.data) || new Date(Date.now() - 90 * 86400000).toISOString();
  const toIso = (to.success && to.data) || new Date().toISOString();
  res.json(listAntihistamineEvents(fromIso, toIso));
});

entriesRouter.post('/antihistamine', (req, res) => {
  const parsed = createEventSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid event' });
    return;
  }
  res.json(
    createAntihistamineEvent({
      medicationId: parsed.data.medicationId,
      takenAt: parsed.data.takenAt ?? new Date().toISOString(),
      note: parsed.data.note ?? null,
    }),
  );
});

entriesRouter.delete('/antihistamine/:id', (req, res) => {
  const id = z.coerce.number().safeParse(req.params.id);
  if (!id.success) {
    res.status(400).json({ error: 'Invalid id' });
    return;
  }
  deleteAntihistamineEvent(id.data);
  res.json({ deleted: true });
});
