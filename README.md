# 🌿 Hay Logger

A self-hosted, single-user daily hay-fever logger. Each morning you record a
0–10 severity score, symptom tags, nasal-spray adherence and a note; the app
automatically attaches your local **environmental context** (dust, particulates,
AQI, weather — and **pollen when you're in Europe**) and accumulates clean,
allergist-ready data over months.

Built to run on a homelab (Docker), reachable at `hay.kagh/` behind Caddy, and
usable over VPN while travelling. See [`SPEC.md`](./SPEC.md) for the full design.

> **An honest note on the data.** No weather API models the aeroallergens that
> actually drive hay fever in Saudi Arabia (Russian thistle, date palm, Bermuda
> grass…). There, **dust + particulates + AQI are your real, trackable signal**;
> true per-species pollen only appears when you travel to Europe. The app is
> explicit about this rather than inventing pollen numbers.

---

## Stack

- **Frontend:** Vite + React + TypeScript + Tailwind (off-white, mobile-first PWA)
- **Backend:** Express + TypeScript, served from the same container
- **DB:** SQLite (Drizzle), single file on a mounted volume
- **Env data:** Open-Meteo (free, no API key) — air quality + weather, with
  per-species pollen in Europe
- **Reminders:** Web Push (VAPID) with a smart server-side scheduler

## Deploy (GitHub Actions → GHCR → Dockge)

Pushing to the default branch triggers
[`.github/workflows/docker-publish.yml`](./.github/workflows/docker-publish.yml),
which builds the image and publishes it to the GitHub Container Registry as
`ghcr.io/<owner>/hay-logger:latest`. Pull it on the homelab with Dockge.

**One-time setup**

1. Create a GitHub repo (e.g. `hay-logger`) and push this code. The Action runs
   automatically; watch it under the repo's **Actions** tab.
2. Make the package pullable: either keep the repo/package **public** (Packages →
   the image → Package settings → public), or `docker login ghcr.io` on the
   homelab with a PAT that has `read:packages`.
3. Generate Web Push (VAPID) keys for the `.env`:
   ```bash
   docker run --rm ghcr.io/<owner>/hay-logger:latest npm -w server run gen:vapid
   # or locally: npm -w server run gen:vapid
   ```

**In Dockge**

1. New stack → name it `hay-logger` → paste [`docker-compose.yml`](./docker-compose.yml)
   (it references `ghcr.io/<owner>/hay-logger:latest`).
2. Add a `.env` (from [`.env.example`](./.env.example)): set `AUTH_USERNAME`,
   `AUTH_PASSWORD`, `SESSION_SECRET` (`openssl rand -hex 32`), and the three
   `VAPID_*` keys.
3. **Deploy** — Dockge pulls the image and starts it on `:11437`.

**Updating:** push to GitHub → the Action rebuilds `:latest` → in Dockge hit
**Pull** then **Deploy** (your `./data` volume is preserved).

Then point Caddy at it (see [`Caddyfile.snippet`](./Caddyfile.snippet)) so
`https://hay.kagh/` proxies to `127.0.0.1:11437`. HTTPS is required for
geolocation, install-to-home-screen, and push.

On your Pixel: open `https://hay.kagh/`, **Add to Home screen**, complete the
one-time setup, and allow location + notifications.

The SQLite DB lives in `./data` and is backed up nightly to `./backups`
(last 30 kept). **`./data` is the only irreplaceable thing — keep it safe.**

## Local development

```bash
npm install
npm run db:seed        # create the SQLite file + seed meds/tags/settings
cp .env.example .env   # set AUTH_* and SESSION_SECRET at minimum
npm run dev            # Express on :8080, Vite on :5173 (proxies /api)
```

Open http://localhost:5173. (Push needs HTTPS, so notifications are best tested
via the deployed Caddy URL; everything else works locally.)

Useful scripts:

| Command | Does |
|---|---|
| `npm run dev` | Run server + client with hot reload |
| `npm run build` | Build the client SPA into `client/dist` |
| `npm start` | Run the production server (serves API + built SPA) |
| `npm run typecheck` | Typecheck shared + server + client |
| `npm run db:seed` | Seed the database (idempotent) |
| `npm -w server run gen:vapid` | Generate Web Push VAPID keys |

## Configuration

All via environment variables — see [`.env.example`](./.env.example). The
essentials: `AUTH_USERNAME`, `AUTH_PASSWORD`, `SESSION_SECRET`, the three
`VAPID_*` keys (for push), and `REMINDER_TIMEZONE` (when the daily nudge fires).

## How it works

- **One entry per local day.** Re-opening today edits it. Backfilling recent days
  works — Open-Meteo can still fetch their environment.
- **Three env windows per entry** (overnight / previous-day / morning) are
  summarised *and* the raw hourly arrays are stored, because these APIs have no
  historical endpoint — log time is the only chance to capture it.
- **Antihistamines are timestamped events**, logged any time via the floating
  button, defaulting to your most-recent brand.
- **Reminders** only fire if today isn't logged yet, in your reminder timezone.
- **Reports** (`/report`) print to PDF from the browser — a clean 1–2 page
  clinical summary with a mandatory limitations box, plus a raw-data appendix.

## Roadmap

- **v1 (this):** capture, reminders, descriptive dashboard, PDF report, export.
- **v2:** trigger engine — high-vs-low exposure comparisons, lag discovery,
  medication-free-day filtering — once months of data exist (see `SPEC.md` §14).
- **v3:** optional randomized "experiment mode" (e.g. spray on/off) for real
  causal inference.

Future env providers are pluggable — including an **indoor sensor** (Levoit /
VeSync or a custom ESP32) for overnight ground-truth air quality.
