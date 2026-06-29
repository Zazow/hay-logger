import express, { type ErrorRequestHandler } from 'express';
import cookieParser from 'cookie-parser';
import { existsSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { config, pushEnabled } from './config.js';
import { initSchema } from './db/index.js';
import { seedIfEmpty } from './db/seed.js';
import { requireAuth } from './auth/index.js';
import { authRouter } from './routes/auth.js';
import { configRouter } from './routes/config.js';
import { entriesRouter } from './routes/entries.js';
import { insightsRouter } from './routes/insights.js';
import { scheduleReminders } from './services/scheduler.js';
import { scheduleBackups } from './services/backup.js';

const here = dirname(fileURLToPath(import.meta.url));
const clientDist = join(here, '../../client/dist');

// ── DB ───────────────────────────────────────────────────────────────────────
initSchema();
seedIfEmpty();

// ── App ──────────────────────────────────────────────────────────────────────
const app = express();
app.disable('x-powered-by');
app.use(express.json({ limit: '2mb' }));
app.use(cookieParser());

app.get('/api/health', (_req, res) => res.json({ ok: true, push: pushEnabled }));

// Public auth endpoints.
app.use('/api/auth', authRouter);

// Everything else requires a session.
const api = express.Router();
api.use(requireAuth);
api.use(configRouter);
api.use(entriesRouter);
api.use(insightsRouter);
app.use('/api', api);

// ── Static SPA (production) ──────────────────────────────────────────────────
if (existsSync(clientDist)) {
  app.use(express.static(clientDist));
  // SPA fallback for client-side routes (anything not under /api).
  app.get(/^(?!\/api).*/, (_req, res) => {
    res.sendFile(join(clientDist, 'index.html'));
  });
} else {
  console.log('[server] client/dist not found — running API only (dev mode uses the Vite dev server).');
}

// ── JSON error handler (last) ────────────────────────────────────────────────
const errorHandler: ErrorRequestHandler = (err, _req, res, _next) => {
  const message = err instanceof Error ? err.message : 'Internal error';
  console.error('[api] error:', message);
  if (res.headersSent) return;
  res.status(500).json({ error: message });
};
app.use(errorHandler);

// ── Background jobs ──────────────────────────────────────────────────────────
scheduleReminders();
scheduleBackups();

app.listen(config.port, () => {
  console.log(`hay-logger listening on :${config.port}  (push ${pushEnabled ? 'enabled' : 'disabled'})`);
});
