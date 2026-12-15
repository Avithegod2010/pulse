# Pulse

Pulse is a local-first developer resource workspace for Cloudflare resources: one dense
dashboard for requests, errors, quotas, projects, Workers, KV namespaces, D1 databases,
incidents, usage meters and data-source health. It runs fully locally with a clearly
labelled synthetic demo dataset and a validated snapshot import/export format. No live
Cloudflare account is connected by default, nothing is deployed automatically, and no
tokens or credentials are stored in this repository.

Built with Vite, React 19, TypeScript and CSS variables. The only runtime dependencies are
`react`, `react-dom`, `lucide-react` (line icons), bundled Geist / Geist Mono variable
fonts and Capacitor (Android shell) — all free and open source. Charts are hand-built,
accessible SVG components. Licensed under the [MIT License](LICENSE).

---

## Features

| Screen | Highlights |
| --- | --- |
| **Overview** | Dark composition (reference 01): deduplicated *Needs attention* strip, broad orange area chart, quota meters, project cards with sparklines. Light composition (reference 02): stat strip, chart, worker distribution ring, callout, projects table. Date-range presets + custom range recompute every metric from the same dataset. |
| **Projects** | Searchable project index. Detail view for Portfolio, Peek, FlagMaster, MCP Atlas (and Unmapped when present): Production / Preview environment filter, Summary / Deployments / Bindings / Logs tabs, dotted-canvas topology graph with selectable nodes and inspector, list alternative, recent deployments, errors (last 24h) and latest deploy. |
| **Resources** | Workers, KV namespaces and D1 grouped by project. Search, type, environment, favourites and sorting filters; expandable groups; 7-day activity sparklines; saved views; inspector with activity bars, dependencies, hostnames, latest deploy, local favourites and notes; retire-safety warning on zero-activity resources. Unmapped resources are preserved. |
| **Usage & limits** | Each Cloudflare meter shown separately with usage, remaining, unit, limit, period, reset time (IST) and source: Workers requests, KV reads/writes/lists/deletes, D1 storage, Workers AI, Builds. Selecting a row shows its trend and details. Upcoming resets grouped by timestamp. Optional providers (GitHub Actions, Firecrawl, Tavily, Exa, Supermemory) stay disconnected; GitHub compute, artifacts and caches are separate planned meters. |
| **Incidents** | Inbox with search, project filter and All/Open/Resolved tabs. Detail view with stats, per-minute error timeline, redacted log excerpt with sanitized copy, checklist, local acknowledgment and honest unavailable states. |
| **Connections & settings** | Source mode, observation window, last sync (IST + UTC), read coverage (Covered / Simulated / Missing), permission gaps, import/export with validation, reset-to-demo confirmation, server-side live adapter guidance with a real `/api/snapshot` probe, optional provider setup guidance, an **eight-theme gallery plus System**, sound/touch feedback, Help & guide link, sidebar control and local-data reset. |
| **Android app** | Native shell around the same responsive web app (Capacitor, app id `dev.pulse.app`). Bundles the built assets offline; no remote URL is loaded. |
| **Guide & feedback** | Five-step welcome guide on first launch (replayable from Help & guide), a Help page with quick start, badge glossary, import steps and FAQ, plus on-device sound, haptics and vibration with independent Sound / Touch feedback switches in Settings and the phone menu. |

Global: command palette (`Ctrl K` / `⌘ K`) searching projects, resources, incidents, pages
and actions; notification inbox with the same deduplicated alerts; quick theme toggle; toasts;
skip link; focus-visible outlines; tooltips; reduced-motion support; phone header, bottom
navigation and bottom-sheet detail views that close by swiping down (or scrolling down past
the end) as well as tapping outside or pressing Esc.

---

## Run locally

Requirements: Node.js 20+ and npm. Use your platform's shell for the commands below.

```bash
npm install          # once
npm run dev          # http://localhost:5173
```

| Script | Purpose |
| --- | --- |
| `npm run dev` | Vite development server |
| `npm run typecheck` | Type check app + worker adapter |
| `npm run test` | 51 Vitest unit tests (validation, derivation, persistence, feedback, themes, sanitizers, formatters) |
| `npm run build` | Type check + production build into `dist/` |
| `npm run preview` | Serve the production build at http://localhost:4173 |
| `npm run e2e` | 183 Playwright checks against a running server |
| `npm run shots` | Reference-matching screenshots into `shots/` |
| `npm run shots:extra` | Extra viewports and dark inner screens into `shots/` |
| `npm run android:sync` | Build web app + sync assets into the Android project |

`npm run e2e` and the screenshot scripts use `playwright-core` with your installed
Chrome (`channel: 'chrome'`, headless). For the production build, run `npm run preview`
in one terminal and `PULSE_URL=http://localhost:4173 npm run e2e` (PowerShell:
`$env:PULSE_URL='http://localhost:4173'; npm run e2e`) in another.

Screenshots (`shots/`) are generated locally and are not committed.

---

## Android app

The `android/` directory contains a Capacitor 9 project (application id `dev.pulse.app`,
minSdk 26, compileSdk/targetSdk 37, Java 21). It loads the bundled web build from
`android/app/src/main/assets/public`, so the app works offline with the same demo data,
local persistence and snapshot import/export as the web version.

```bash
npm run android:sync   # rebuilds dist/, runs "cap sync android", vendors Capacitor module
cd android && ./gradlew assembleDebug    # or open ./android in Android Studio
```

Why `android/capacitor-android` is committed: `cap sync` normally points Gradle at
`node_modules/@capacitor/android`, which is not present on build runners that receive
only the repository tree. `npm run android:sync` copies that module (MIT, licence kept
alongside) and rewrites `android/capacitor.settings.gradle` to use the vendored copy.
The copied web assets and generated Capacitor config are committed for the same reason.

Requirements for building the APK: JDK 21 and Android SDK Platform 37 (and a recent
Gradle via the included wrapper, 9.8.2). Debug APKs are signed with the builder's debug
key; production signing keys belong in your CI secret store and must never be committed.

Touch feedback uses the WebView vibration API (the manifest declares `VIBRATE`); sounds are
short tones synthesized at runtime with the Web Audio API, so the APK bundles no audio
files, requests no audio permission and adds no plugin dependency. Both default to on and
are stored in `pulse.v1.feedback`.

---

## Themes

Eight complete themes plus **System** (follows the device between Midnight and Daylight),
selectable from Settings → Appearance, the desktop profile menu and the phone menu sheet.
Every theme overrides the full semantic palette — surfaces, text, accent, charts, status
colours, shadows and focus rings — not just an accent colour.

| Theme | Mode | Character |
| --- | --- | --- |
| **Midnight** | Dark | Pulse orange on deep charcoal (original default) |
| **Daylight** | Light | Warm paper with burnt orange (original light theme) |
| **Ocean** | Dark | Bright azure on deep navy |
| **Forest** | Dark | Fresh moss green on night pine |
| **Ember** | Dark | Warm coral on fireplace dark |
| **Plum** | Dark | Orchid violet on aubergine |
| **Sand** | Light | Deep teal on sun-warmed cream |
| **Paper** | Light | Cobalt blue on cool newsprint |

The quick theme button in the top bar still jumps between Midnight and Daylight. Theme choice
is stored under `pulse.v1.theme`; System is stored as `system`. Tokens live in
`src/styles/tokens.css` (base Midnight/Daylight) and `src/styles/themes.css` (all preset
overrides, with accent and status tints derived via `color-mix`). A contrast audit of every
preset's normal-text pairs (text, muted, faint, accent links, status text/badges, primary
button) confirmed AA ≥ 4.5:1. Existing stored values `dark`, `light` and `system` remain valid.

## Data model

### Demo dataset (labelled everywhere)

One deterministic synthetic dataset drives every number, chart, status and alert. Window:
**Dec 7 – 13, 2026 (UTC days)**; demo last sync **Dec 14, 2026, 09:05 IST**.

- 15 Workers across 4 projects, 93,630 requests, 105 errors (37 on Portfolio on Dec 13,
  68 on Peek on Dec 11), 4 Workers active on the final day.
- KV: 290,400 reads, 4,310 writes, 3,420 lists, 0 deletes (verified-zero rows).
- 7 KV namespaces, 5 D1 databases (1.07 GB total), 27 resources; two are unmapped and
  preserved: `legacy-notes-cache` (zero activity) and `scratch-import-test`.
- 3 incidents: open Portfolio exception (2.8% error rate, 37 errors, 1,320 affected
  requests), open KV writes warning (820 of 1,000, 82%), resolved Peek render timeouts.
- Demo quota limits are **assumptions based on Cloudflare's documented Free plan limits**
  (checked 2026-12-15): Workers 100,000 requests/day; KV 100,000 reads/day and 1,000
  writes/lists/deletes per day (reset 00:00 UTC); D1 5 GB total / 500 MB per DB; Workers AI
  10,000 Neurons/day; Workers Builds 3,000 minutes/month. These are labelled "assumed for
  demo" and never presented as billing facts.
- Demo hostnames use the reserved `.example` TLD (`*.pulse-demo.example`). The project
  header therefore offers **Copy site URL** instead of opening a non-resolving link.

### Manual snapshot adapter

Import/export uses the Pulse JSON shape:

```json
{
  "start": "ISO UTC",
  "end": "ISO UTC",
  "scripts": ["..."],
  "build": { "has_reached_build_minutes_limit": false, "build_minutes_refresh_on": "optional" },
  "w": [{ "dimensions": { "date": "YYYY-MM-DD", "scriptName": "..." }, "sum": { "requests": 0, "errors": 0 } }],
  "k": [{ "dimensions": { "date": "YYYY-MM-DD", "actionType": "read" }, "sum": { "requests": 0 } }],
  "errors": []
}
```

- Validation is path-addressed (`w[3].sum.requests: requests must be a finite number…`).
  Invalid files are rejected without changing the current dataset, including non-JSON and
  files over 10 MB. Unknown fields, build refresh dates and extra row fields survive a
  round-trip export → import.
- **Imported snapshots persist in this browser** under `pulse.v1.snapshot` (schema
  version 1, validated again on startup). Reloading restores the last valid import. If
  the record is corrupt, tampered with or from an unsupported version it is discarded and
  the built-in demo is used. If browser storage is unavailable or full, the import still
  works for the current tab and the UI says so explicitly.
- **Reset to demo** removes the saved snapshot and restores the demo dataset.
  **Reset all local data** clears every `pulse.v1.*` entry (including the saved snapshot)
  and returns to demo. Exports are canonical JSON downloads (`pulse-snapshot-<end-date>.json`).
- Imported data keeps every gap explicit: Workers totals are shown without limits
  ("Limit unavailable"), missing days mark Workers requests "Partial", KV actions without
  rows show "Not in snapshot", build status comes only from
  `has_reached_build_minutes_limit`, D1 storage and Workers AI show "Not in snapshot",
  deployments/bindings/hostnames/logs show honest empty states, and incidents are derived
  from `errors` entries without inventing timelines or logs.
- Distinct states: **missing**, **partial**, **stale** (window ended > 7 days ago),
  **disabled** (optional providers not connected) and **verified-zero** (rows present and
  all zero) are modelled and displayed separately.

### Providers & Cloudflare migration

- `src/lib/providers/` defines the `PulseProvider` interface with:
  - `demoProvider` (built-in dataset, no network),
  - `manualSnapshotAdapter` (validated local imports),
  - `cloudflareWorkerProvider` + `probeLiveAdapter` (future server-side adapter; reports
    honestly when no adapter is configured).
- `worker/` contains the prepared, **undeployed** Cloudflare Worker adapter: serves the
  built SPA as static assets and exposes a read-only same-origin `GET /api/snapshot`
  backed by GraphQL `workersInvocationsAdaptive` and `kvOperationsAdaptiveGroups` plus
  the Workers scripts list. Tokens live only in Worker secrets
  (`CLOUDFLARE_API_TOKEN`, `CLOUDFLARE_ACCOUNT_ID`) and never enter the bundle, browser
  storage, logs or exports. See `worker/README.md` for setup, limitations and the
  re-verification checklist before any live deployment.
- Billing/subscription and exact build minutes require their own verified sources; the
  adapter and UI treat them as gaps instead of guessing. The adapter is not deployed by
  this repository's default scripts.

### Local persistence

Stored in `localStorage` under `pulse.v1.*` in this browser only: theme, sidebar state,
date range, selected meter, resource/incident/project filters, notes, favourites, saved
views, incident checklist, local acknowledgments, sound/touch feedback preferences
(`pulse.v1.feedback`), welcome-guide completion (`pulse.v1.onboarded`) and the last
imported snapshot (`pulse.v1.snapshot`). No analytics, no telemetry, no background polling,
no remote writes.

---

## Design references → implementation notes

| Reference | Status |
| --- | --- |
| 01 dark dashboard | Composition matched with honest data: 3 real alerts instead of 4 illustrative ones, quota panel shows 4 primary meters, status words ("Degraded", "Warning", "Healthy") come from derived health. |
| 02 light overview | Matched: stat strip, chart, ring, callout, projects table left-aligned like the reference. Alert count is 2 open incidents + 1 gap rather than "3 exceptions". |
| 03 project detail | Matched: topology graph, inspector, recent deployments. "Copy site URL" replaces "Visit site" because demo hostnames are non-resolving. |
| 04 resource explorer | Matched: toolbar, grouped tree, sparklines, inspector, activity bars. Type icons are used consistently on KV rows. |
| 05 usage & limits | Matched: meter table, reset schedule, selected trend, provider balances. Optional providers are **Not connected** per spec instead of the mockup's illustrative "Connected"; Workers Builds is 142 / 3,000 min; D1 is 1.07 / 5 GB. |
| 06 incidents | Matched: inbox, tabs, stats, timeline, dark log excerpt with Copy, checklist, actions. Timestamps are IST; numbers derive from the synthetic dataset. |
| 07 mobile | Matched: phone Overview, Usage and Worker detail sheet. Full tables reflow to compact rows; touch targets ≥ 44 px. |

Mobile-first polish: solid bottom navigation, compact project cards, a compact needs-attention
list on Overview, collapsible advanced resource filters, one-line incident cards, understated
usage rows, calm route/card/sheet motion (all disabled under reduced motion), a first-launch
welcome guide with a Help page, complete selectable themes, and bottom sheets that close by
swiping down (grabber affordance plus handler; short drags snap back).

Design reference mockups are not included in this repository and are never imported,
bundled or served by the app. Contrast of key text/background pairs was measured
(WCAG AA ≥ 4.5:1 for normal text) in both base themes and all six custom presets;
light-theme helper text was darkened to reach 4.9:1+.

---

## Verification

Run from the repository root:

| Check | Result |
| --- | --- |
| `npm run typecheck` (app + worker adapter) | pass |
| `npm run test` | 51 / 51 unit tests pass |
| `npm run build` | pass (Vite production build, no reference PNGs in `dist/`) |
| `npm run e2e` (dev server) | 183 / 183 checks pass, 0 console errors |
| `npm run e2e` (production build via `vite preview`) | 183 / 183 checks pass, 0 console errors |
| Layout checks at 1536×1024, 1024×768, 768×1024, 390×844 | no horizontal overflow on any route |

E2E coverage includes: theme + sidebar persistence, date range presets/custom/persisted,
project drill-down, topology selection + list alternative, tabs, environment filter and
preview empty states, deployment filter, bindings, logs + sanitized copy, palette
keyboard navigation and empty state, notifications, resource type/env/favourites/sort
filters, saved views, group collapse, unmapped resources and retire warning, usage meter
selection + resets + disconnected providers, incident filters/search/checklist/local
acknowledgment persistence, export → import round-trip, invalid and non-JSON rejection
with state preserved, imported snapshot persistence across reload, reset-to-demo and
reset-all-local-data clearing the saved snapshot, stale and partial/limit-reached
snapshots, verified-zero empty incident state, local adapter probe, mobile bottom
navigation, menu sheet, detail sheets and 404 route. It also covers the first-launch
welcome guide (persisted dismissal, replay from Help), the Help page, feedback switches in
the phone menu and Settings, the collapsible mobile resource filters, all eight theme
presets (palette variables, persistence, System/legacy validation, phone menu switching)
and settings-sheet swipe-down dismissal (close, snap-back and backdrop tap).

Unit tests cover snapshot validation and round-trip export, derivation consistency,
coverage states, metering thresholds, sanitizer redaction, formatters, persisted snapshot
record validation, feedback preference defaults and theme preset resolution.

---

## Project structure

```
.
├─ index.html, package.json, tsconfig.json, tsconfig.worker.json, vite.config.ts, vitest.config.ts
├─ capacitor.config.ts          # Capacitor app id / name / webDir
├─ public/favicon.svg
├─ src/
│  ├─ main.tsx, App.tsx, router.ts
│  ├─ lib/        types, format, sanitize, snapshot (validate/export), demo (fixture), derive (model),
│  │              sources, projects, storage (localStorage + persisted snapshot), feedback (sound/haptics),
│  │              themes (8 presets + System), providers/*
│  ├─ state/      AppContext.tsx (theme, dataset, filters, feedback/tour, notes/favourites/views/acks, toasts)
│  ├─ hooks/      useMediaQuery, useDismiss, chart, download
│  ├─ components/ charts/*, layout/{AppShell, Overlays}, ui/{Ui, Modal, Menu, CodeBlock, MeterGlyph},
│  │              icons/Glyphs, WelcomeTour, ThemePicker, RangeMenu
│  ├─ pages/      Overview, Projects, ProjectDetail, Resources, Usage, Incidents, Connections, Help
│  └─ styles/     tokens, themes (presets), base, shell, components, overview, project, resources, usage,
│                 incidents, connections, polish (mobile calm, motion, guide, feedback, sheet drag)
├─ worker/        wrangler.toml, src/index.ts, README.md   (prepared adapter, not deployed)
├─ android/       Capacitor Android project (app/, gradlew, vendored capacitor-android/, synced web assets)
├─ scripts/       e2e.mjs, screenshots.mjs, screenshots-extra.mjs, sync-android.mjs, start-dev.mjs
├─ CONTRIBUTING.md, SECURITY.md, LICENSE, README.md, IMPLEMENTATION_PLAN.md
```

---

## Remaining requirements for live data / Cloudflare deployment

1. **Explicit approval and hosting** — no Wrangler deploy, remote push or hosted change is
   performed by default.
2. **Cloudflare API token** with read-only scopes (Account Analytics Read, Workers Scripts
   Read, plus per-feature read scopes) stored via `wrangler secret put`; re-verify GraphQL
   fields, Free-plan limits and reset rules against current Cloudflare docs before enabling
   live mode.
3. **Verified sources for gaps**: billing/plan/subscription, exact build minutes, D1
   storage, Workers AI and log tailing each need their own verified, permissioned source.
4. **Optional providers** (GitHub Actions, Firecrawl, Tavily, Exa, Supermemory) need
   server-side adapters before their meters can show real values.

No credentials are requested, printed, stored or committed. No live account data is
fabricated; every illustrative value is generated from the labelled demo fixture or the
imported snapshot.

---

## Security & license

See [SECURITY.md](SECURITY.md) for reporting vulnerabilities and the secrets policy, and
[CONTRIBUTING.md](CONTRIBUTING.md) for development and Android sync guidelines.

MIT © Pulse contributors. Third-party dependencies keep their own licenses; the vendored
Capacitor Android module includes its MIT license at `android/capacitor-android/LICENSE`.
