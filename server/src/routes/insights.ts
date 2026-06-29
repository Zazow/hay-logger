import { Router } from 'express';
import { z } from 'zod';
import { localParts } from '../lib/time.js';
import { addDaysStr } from '../lib/time.js';
import { getSettings } from '../db/repo.js';
import { buildDashboard } from '../services/dashboard.js';
import { buildReport } from '../services/report.js';
import { exportCsv, exportJson } from '../services/exportData.js';

export const insightsRouter = Router();

const dateStr = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);

insightsRouter.get('/dashboard', (req, res) => {
  const tz = getSettings().reminderTimezone;
  const today = localParts(tz).date;
  const to = dateStr.safeParse(req.query.to).success ? (req.query.to as string) : today;
  const from = dateStr.safeParse(req.query.from).success ? (req.query.from as string) : addDaysStr(to, -89);
  res.json(buildDashboard(from, to));
});

insightsRouter.get('/report', (req, res) => {
  const range = z.enum(['28d', '90d', 'all']).catch('28d').parse(req.query.range);
  res.json(buildReport(range));
});

insightsRouter.get('/export', (req, res) => {
  const format = z.enum(['csv', 'json']).catch('json').parse(req.query.format);
  const stamp = new Date().toISOString().slice(0, 10);
  if (format === 'csv') {
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="hay-logger-${stamp}.csv"`);
    res.send(exportCsv());
    return;
  }
  res.setHeader('Content-Type', 'application/json');
  res.setHeader('Content-Disposition', `attachment; filename="hay-logger-${stamp}.json"`);
  res.send(JSON.stringify(exportJson(), null, 2));
});
