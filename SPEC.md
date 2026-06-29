# Hay Fever Logger — Design Spec

> Single source of truth for the build. Self-hosted, single-user daily hay-fever
> tracker that correlates symptoms with environmental exposure to help identify
> triggers and prevention, and to share clean reports with an allergist.

---

## 1. Goals & non-goals

**Goal:** Log hay-fever state every morning in ~15 seconds, automatically attach
the local environmental context (dust, particulates, AQI, weather, and — in
Europe — pollen), and accumulate months of clean data to (a) reveal personal
triggers and (b) produce an allergist-ready report.

**Primary user:** one person, lives in **Saudi Arabia**, travels to **Europe**.
The app must work **globally**, never pool the two regions.

**Non-goals (v1):** multi-user accounts; mobile-native apps; live trigger
"causation" claims (deferred to v2 once data exists); indoor-sensor ingestion
(design seam only).

### The honest premise (read this first)
No weather API models the aeroallergens that actually drive Saudi hay fever
(Russian thistle/*Salsola*, date palm, Bermuda grass, *Prosopis*, *Chenopodium*).
In Saudi Arabia, **dust + particulates + AQI are the real loggable triggers**;
true per-species pollen only becomes meaningful in Europe. The app is explicit
about this and never fabricates pollen signal where none exists.

---

## 2. Architecture

- **Single Docker image** deployed on the home lab (Ubuntu, "kagh").
- **Express (TypeScript)** serves both the JSON API and the built static SPA on
  one port; **SQLite** file lives on a mounted Docker volume.
- Reverse-proxied by **Caddy** at `hay.kagh/` (Caddy terminates TLS with its own
  cert → HTTPS, which the PWA, geolocation, and web push all require).
- Remote access via the user's self-hosted **VPN** (travel use).

```
[Pixel PWA] ──HTTPS──> [Caddy hay.kagh] ──> [Docker: Express + SPA] ──> [SQLite volume]
                                                      │
                                                      └─> Open-Meteo (server-side fetch)
                                                      └─> Web Push (VAPID) ──> Pixel
```

## 3. Tech stack

| Layer | Choice |
|---|---|
| Frontend | **Vite + TypeScript + React + Tailwind** (SPA, PWA) |
| Backend | **Express + TypeScript** |
| Shared | A `shared/` package of request/response **types** consumed by both sides |
| DB | **SQLite** via **Drizzle** (typed queries + migrations) |
| Charts | **Observable Plot** (calendar heatmap + timelines; no heavy charting framework) |
| Notifications | **Web Push** (VAPID + service worker); ntfy documented as fallback |
| Packaging | One Docker image; SQLite + backups on a mounted volume |

## 4. Auth

- App-level **single-user** login. Username + password from **env vars**
  (`AUTH_USERNAME`, `AUTH_PASSWORD`); `SESSION_SECRET` signs a **long-lived
  (~90d, auto-renewing) httpOnly cookie** so there's no daily re-login on the phone.
- No third-party auth service; no multi-user scaffolding.

## 5. Theme / UX

- **Off-white, minimal, light** theme. Mobile-first (logging at 6 a.m.).
- Prints clean for the allergist report.

---

## 6. Data model (SQLite / Drizzle)

```
settings (singleton)
  home_lat, home_lon, home_label
  sleep_start (default '00:00'), sleep_end (default '08:00')   -- local, for overnight window
  reminder_times (json, e.g. ["07:00"]), reminder_midday (bool)
  nasal_spray_name
  units ('metric'), theme ('light')

medications                 -- antihistamine brands (configurable)
  id, name, active_ingredient?, default_dose?, is_active, sort
  -- seed: Telfast (fexofenadine), Darine (desloratadine 5 mg)

symptom_tags                -- editable; entries snapshot which were active
  id, label, emoji, is_active, sort, created_at, retired_at?
  -- seed: Runny nose 🤧, Sneezing 💨, Itchy eyes (behind) 👁️, Watery eyes 💧

daily_entries               -- one per local calendar day
  id, local_date UNIQUE, timezone,
  location_lat, location_lon, location_label, region ('saudi'|'europe'|'other'),
  vas (0-10),               -- the primary outcome (ARIA VAS; >=5 = uncontrolled)
  nasal_spray_taken (bool), -- "last night"
  note (text),
  env_fetch_status, created_at, updated_at

daily_entry_tags            -- M:N snapshot of tags active that day
  entry_id, tag_id

antihistamine_events        -- 0..n per day, timestamped
  id, taken_at, medication_id, note?, created_at

env_snapshots               -- 1:1 with daily_entries
  entry_id,
  provider ('open-meteo'), fetched_at, location_lat, location_lon,
  raw_hourly (json),        -- ~prior 48h hourly arrays (future-proof; no historical re-fetch)
  summary (json)            -- per-field 3-window stats (see §7)

push_subscriptions
  id, endpoint, keys (json), created_at, last_used
```

Design note: `raw_hourly` is captured because these APIs have **no historical
endpoint** — log time is the only chance to record it. `summary` holds the
convenient derived stats; raw stays underneath so future analysis isn't limited
by today's window choices.

---

## 7. Environmental data layer

**Pluggable providers**, each contributing **namespaced** fields to the daily
snapshot. Indoor vs outdoor is a **first-class** distinction (`outdoor_pm25` vs
`indoor_pm25`).

**v1 provider: Open-Meteo** (free, no key, server-side):
- **Air Quality API** — dust, pm2_5, pm10, ozone, no2, so2, co, ammonia, AOD,
  us_aqi, european_aqi; **per-species pollen (alder/birch/grass/mugwort/olive/
  ragweed) — Europe only** (null in Saudi).
- **Forecast API** — temperature, relative_humidity, dew_point, wind
  speed/direction/gusts, surface_pressure, precipitation, uv_index.

**Fetch logic:** on entry save/edit, the backend queries Open-Meteo for the
entry's coordinates, hourly, covering the **prior ~48h up to log time** in the
entry's **local timezone** (`past_days` + current). It stores `raw_hourly` and
computes `summary` for each field over **three windows**:

| Window | Definition | Stats |
|---|---|---|
| Overnight | sleep window (default 00:00–08:00 local, configurable) | mean + max |
| Previous day | the full prior local calendar day | mean + max |
| Morning | value at/nearest log time | instant |

`region` (saudi/europe/other) is derived from coordinates and gates whether
pollen is treated as meaningful.

**Future providers (design seams, not built):**
- **Google Pollen API** — optional toggle (needs Google Cloud billing + key); only
  source with any Saudi pollen (low-confidence, wrong species) + richer Europe.
- **Indoor sensor** — Levoit/VeSync API (Core 200S/300S/400S report PM2.5) and/or
  a custom ESP32 + SEN5x exposing local HTTP/MQTT (PM, VOC, CO₂, humidity, temp).
  Potentially the strongest Saudi signal (8h overnight ground-truth exposure).

---

## 8. Screens & flows (v1)

### 8.1 Morning entry (the one screen that matters)
One mobile screen, ~10–15 s. Order:
1. **Date + location** (auto-detected via geolocation; tap to override; falls back
   to configured home if denied).
2. **VAS slider 0–10** — *"How bad is it right now?"* Starts **untouched**, must be
   moved to register (no pre-fill, no bias). Shows value + band (well/partly/uncontrolled).
3. **Symptom tag chips** — tap-to-toggle (Runny / Sneeze / Itchy eyes / Watery), editable set.
4. **Nasal spray last night?** — Yes / No (answered fresh each day, never remembered).
5. **+ add note** — optional, collapsed.
6. **Save** → environmental snapshot fetched silently; post-save shows today's
   dust/AQI/pollen context.

Nothing is remembered between days. One entry per local calendar day (re-open = edit).
Backfill of recent missed days allowed (Open-Meteo `past_days` fills the environment).

### 8.2 Antihistamine event
A **persistent "+ Antihistamine"** button on the home screen, outside the daily form.
Tap → logs an event at **time = now** (editable / back-datable), brand defaulted to
**most-recently-used** (change only if different). Multiple per day allowed.

### 8.3 Dashboard (v1 = descriptive only)
- **Calendar heatmap (home):** cell fill = **VAS 0–10** (fixed colorblind-safe scale —
  *the major blocks*); + antihistamine pill-dot (count if >1); + thin underline bar
  colored by dust/particulate level; + nasal-spray ring; + travel marker. Secondary
  layers **toggleable**.
- **Time-aligned small multiples:** VAS (with control bands + 7-day moving average)
  over aligned panels for exposures and a medication/adherence track, **shared x-axis,
  no dual-axis charts**.
- **Control-status summary:** % days well-controlled (<2) / partly (2–<5) /
  uncontrolled (≥5), mean & median VAS, ARIA badge, "3+ consecutive uncontrolled days"
  episodes flagged.
- **Data-coverage panel:** % days logged, days per location, informative-missingness flag.

### 8.4 Settings / first-run wizard
One-time setup: home location, sleep window, antihistamine brands, nasal-spray name,
reminder time(s); then grant **location** + **notification** permissions. Editable later:
symptom tags, medications, reminder schedule.

---

## 9. Reminders

- **PWA Web Push** (VAPID keypair: public in client, private in server env; service
  worker receives push). Install PWA to home screen; grant permission once.
- **Server-side smart scheduler** (node-cron): at each configured time, push **only if
  today's local-date entry is missing**. Optional gentle midday second nudge.
- Notification **deep-links** to the entry screen. **ntfy** documented as fallback.

---

## 10. Allergist report (v1, descriptive)

Printable **1–2 page PDF** in MASK-air style (low chartjunk, plain language). Ranges:
**last 28 days**, **last 90 days**, **per-trip**. Header always prints exact range +
days logged + completeness %.

Sections:
1. **Header / completeness** — range, location(s), days logged, completeness %, scoring method.
2. **Control summary (headline)** — % well/partly/uncontrolled, mean/median VAS (IQR),
   ARIA classification badge.
3. **Medication & adherence** — antihistamine days, oral-steroid courses, nasal-spray
   adherence %, note where antihistamine spikes track symptoms (reactive self-treatment).
4. **Time-aligned timeline figure** — VAS + control bands; medication events; environmental
   exposures (particulate/dust foregrounded for Saudi, European pollen during travel),
   split/segmented by location.
5. **Top symptom tags** by frequency.
6. **Limitations box (mandatory)** — N-of-1 observational; single location-time sampling;
   medication & seasonal confounding; exposures co-move; associations not proof.
7. **Appendix** — full daily-data table.

> v1 deliberately makes **no "candidate trigger" claims** — there isn't enough data yet.
> Those appear in v2.

Exports: **CSV + JSON** download (portability, allergist appendix, future sensor merge).

---

## 11. Operational

- **Auto DB backup:** nightly copy of the SQLite file to `backups/` on the volume,
  retain ~30.
- **Timezone/travel:** entries keyed to the **local calendar day where the user
  physically is**; timezone stored per entry; Open-Meteo queried in local time so
  Europe-trip mornings (and their overnight windows) are correct.
- **Units:** metric (µg/m³, °C, hPa).

---

## 12. API surface (sketch)

```
POST   /api/auth/login            POST /api/auth/logout      GET /api/auth/me
GET    /api/settings              PUT  /api/settings
GET    /api/entries?from&to       GET  /api/entries/:date
POST   /api/entries               PUT  /api/entries/:date    POST /api/env/refresh/:date
POST   /api/antihistamine-events  GET  /api/antihistamine-events   DELETE /api/antihistamine-events/:id
GET    /api/medications           POST/PUT/DELETE …
GET    /api/tags                  POST/PUT/DELETE …
GET    /api/dashboard             -- heatmap + timeline + control-summary data
GET    /api/report?range=28d|90d|trip&format=pdf|html
GET    /api/export?format=csv|json
POST   /api/push/subscribe        DELETE /api/push/subscribe
GET    /api/health
```

---

## 13. Roadmap

| Phase | When | Scope |
|---|---|---|
| **v1** | now | Capture (entry + antihistamine events), reminders, PWA, calendar heatmap, timeline, control summary, descriptive PDF report, export, backup |
| **v2** | after ~2–3 months of data | **Trigger engine** (see §14): high-vs-low exposure comparison, lag discovery, particulate/pollen indices, medication-free-day filtering, honest correlation surface, candidate-trigger report section |
| **v3** | optional, with allergist | **Randomized N-of-1 experiment mode** (e.g. spray on/off in counterbalanced blocks with washout) — the only causal-strength result |

---

## 14. v2 analysis methodology (captured now; built later)

Verified against clinical + n-of-1 statistics literature. Build the engine to *this*
spec — it is deliberately humble to avoid manufacturing false findings.

- **Primary method:** binned **high-vs-low exposure-day comparison** at a
  biologically-justified lag → difference in mean VAS + CI + per-group n, in plain
  words ("on high-dust days your typical score was 6 vs 3 on low-dust days; 22 vs 48 days").
  *Not* a trigger×lag correlation matrix.
- **Lags:** overnight, prior-day (primary for congestion), 1–3 day cumulative —
  **cap at 3 days** (7+ day "load" can reverse sign via desensitization). Per-exposure
  emphasis: pollen 0–1 + 3-day cumulative; PM/dust same-day/overnight + 2–3 day delay;
  ozone de-emphasized (lower-airway, not nasal).
- **Collinearity:** collapse dust+PM10+PM2.5+AQI → one **particulate index**, pollens →
  one **pollen index** by default; show correlation matrix/VIF; flag co-moving variables
  as "can't separate."
- **Anti-spurious:** detrend (subtract 7-day moving average / analyze residuals) before
  claiming day-to-day links; offer a **case-crossover** view.
- **Significance:** **never naive p-values.** Moving-block bootstrap (~7–14d blocks) for
  CIs, or surface **effective sample size** N_eff = N·(1−r1·r2)/(1+r1·r2). Spearman only
  as a secondary descriptor. FDR (Benjamini-Hochberg) for exploratory scans; pre-select a
  small primary-trigger set.
- **Medication confound:** medication-free-day filter = primary exposure view; headline
  outcome = combined symptom-medication score (MASK-air % uplift). Antihistamine is a
  severity **marker**, never an exposure (reverse causation).
- **Location:** always segment Saudi vs Europe; gate EU-pollen analysis to days in Europe.
- **Symptom decomposition:** irritative (itch/sneeze/watery = early-phase, same-day) vs
  congestion (late-phase, prior-day) lags computed separately when tags allow.
- **Data-sufficiency gate:** require a multi-month span covering both high and low exposure
  and ≥10–15 days per bin before showing effect estimates; else descriptive-only + "not
  enough data yet."
- **Honesty guardrails:** every insight labeled *"a pattern, not proof — a hypothesis to
  discuss or test"*; always show raw points + n behind any summary; report completeness
  and informative missingness.

---

## 15. Environmental fields captured per entry (reference)

Air quality / dust (global): `pm2_5, pm10, dust, ozone, no2, so2, co, ammonia,
aerosol_optical_depth, us_aqi, european_aqi`.
Pollen (Europe only): `alder, birch, grass, mugwort, olive, ragweed`.
Weather: `temperature_2m, relative_humidity_2m, dew_point_2m, wind_speed_10m,
wind_direction_10m, wind_gusts_10m, surface_pressure, precipitation, uv_index`.
Each stored as raw hourly (~48h) + overnight mean/max + prior-day mean/max + morning instant.
