# Pulse — Implementation Plan & Task List

Stack: Vite + React 19 + TypeScript, CSS variables, `lucide-react` line icons, bundled Geist / Geist Mono
variable fonts (offline-safe), custom accessible SVG charts (no chart dependency), Vitest for unit
tests, Playwright (system Chrome, headless) for E2E and screenshots, Capacitor 9 for the Android shell.
All dependencies are free and open source.

## Verified facts (Cloudflare docs, checked 2026-12-15)

| Product | Workers Free allowance | Reset |
| --- | --- | --- |
| Workers requests | 100,000 / day | 00:00 UTC daily |
| KV reads | 100,000 / day | 00:00 UTC daily |
| KV writes / deletes / lists | 1,000 each / day | 00:00 UTC daily |
| D1 storage | 5 GB total per account, 500 MB per DB, 10 DBs | total stored, no reset |
| Workers AI | 10,000 Neurons / day | 00:00 UTC daily |
| Workers Builds | 3,000 build minutes / month | monthly |

GraphQL datasets for the future live adapter: `workersInvocationsAdaptive` (dimensions `date`,
`scriptName`; sum `requests`, `errors`) and `kvOperationsAdaptiveGroups` (dimensions `date`,
`actionType`; sum `requests`). GraphQL is operational analytics only; plan/billing details need a
separate verified source.

## Phases

### Phase 0 — Scaffold
- [x] Inspect design kit, read `Pulse-OpenCode.md` + `Pulse-Universal.md`, viewed all 7 references
- [x] Verify tooling (Node, Chrome, npm registry) and Cloudflare limits / GraphQL fields
- [x] Create project with free dependencies only

### Phase 1 — Data layer
- [x] Snapshot validator / canonical exporter / sanitizer (`src/lib/snapshot.ts`, `sanitize.ts`)
- [x] One deterministic demo fixture: Dec 7–13 2026 UTC, 15 Workers, 93,630 requests, 105 errors
- [x] Derivation engine: range metrics, project health, resources, meters, alerts, incidents, topology
- [x] Sources/coverage descriptors with missing, partial, stale, disabled and verified-zero states
- [x] Provider interface + demo, manual snapshot, and future Cloudflare Worker adapter
- [x] Unit tests: 48 passing

### Phase 2 — Shell, tokens, dashboard
- [x] Dark + light token sets; measured AA contrast (light helper text darkened to 4.9:1+)
- [x] App shell: expanded sidebar (252 px) / 76 px rail / tablet rail / phone header + bottom bar + sheet
- [x] Interactive accessible AreaChart, Sparkline, Donut, BarChart, TimelineChart
- [x] Overview: dark composition (01) and light composition (02) from identical metrics; range control
- [x] Command palette (Ctrl/⌘ K), notification inbox, toasts, dialogs with focus trap

### Phase 3 — Inner screens
- [x] Projects index with search + empty state
- [x] Project detail: env filter, 4 tabs, topology graph + list alternative, node inspector, deployments
      (filter + copy actions), bindings, redacted logs, errors (last 24h), empty states
- [x] Resources: search, type/env/favourites filters, sorting, saved views, collapsible groups,
      favorites + notes, activity bars, dependents, retire warning, inspector/sheet, unmapped group
- [x] Usage: 8 Cloudflare meters with usage/remaining/limit/unit/period/reset/source, selectable trend,
      reset schedule, missing-limit/verified-zero/partial states, disconnected optional providers
      with GitHub compute / artifacts / caches kept separate
- [x] Incidents: search, project filter, tabs, detail stats, timeline, dark log viewer + sanitized copy,
      checklist, local acknowledgment, honest unavailable states
- [x] Connections & settings: source info, coverage, gaps, import/export + error list, reset-to-demo
      confirmation, live adapter guidance + real probe, optional provider guidance, theme, local reset

### Phase 4 — Mobile & polish
- [x] Phone Overview, Usage and worker/meter/incident/resource detail sheets matching reference 07
- [x] 1536×1024, 1024×768, 768×1024, 390×844 checked; no horizontal overflow on any route
- [x] Motion, reduced-motion, tooltips, ≥44 px mobile touch targets, visible focus, skip link

### Phase 5 — Verification
- [x] `npm run typecheck` (app + worker adapter) clean
- [x] `npm run test` — 64/64 passing
- [x] `npm run build` — production build succeeds
- [x] `npm run e2e` — 236/236 checks pass on dev server, 0 console errors
- [x] Same E2E suite against `npm run preview` (production build)
- [x] Screenshot comparison against references; discrepancies fixed (chart label clipping,
      tooltip placement, phone composition, toolbar wrapping, caption clipping, table alignment)
- [x] README, worker adapter skeleton

### Phase 6 — Distribution, persistence & open source (added 2026-12-15)
- [x] Snapshot persistence: imports stored under `pulse.v1.snapshot` (versioned envelope, re-validated on
      startup, corrupt records discarded, storage-full fallback keeps the import for the tab only).
      Reset to demo and Reset all local data remove the saved snapshot; copy and E2E updated.
- [x] Local git repository initialised at `My Dashboard` (design kit stays outside the repo)
- [x] Open-source prep: MIT LICENSE, README, CONTRIBUTING, SECURITY, neutral branding in demo data,
      no personal paths or secrets; .gitignore covers env, keystores, logs and build output
- [x] Android shell: Capacitor 9 (`dev.pulse.app`, minSdk 26, compile/target SDK 37, Java 21) with
      committed web assets and a vendored `android/capacitor-android` module; `npm run android:sync`
      regenerates both. APK compiled through the private cloud builder (no local Gradle).

### Phase 7 — Polish, guide & feedback (added 2026-12-15)
- [x] On-device feedback engine (`src/lib/feedback.ts`): generated Web Audio tones (no audio files,
      no licences) and haptic/vibration patterns for tap, select, toggle, refresh, success, warning,
      error and alert cues; Sound and Touch feedback switches in Help, Settings and the phone menu;
      defaults on and stored in `pulse.v1.feedback`; manifest `VIBRATE` permission added.
- [x] First-launch welcome guide (5 steps, replayable from Help & guide and Settings), persisted
      completion in `pulse.v1.onboarded`; new `#/help` page with quick start, badge glossary,
      import steps, feedback switches, privacy notes and FAQ.
- [x] Mobile-first calm pass (`src/styles/polish.css`): solid header/bottom nav, hidden redundant
      chips, compact Overview with needs-attention list and condensed projects table, compact project
      cards, collapsible advanced Resource filters, simplified resource rows, quieter Usage rows and
      one-line Incident cards.
- [x] Motion: route transitions, staggered mobile card entrance, pop-in tour visuals, animated tab
      indicator and switch thumb, press-scale feedback on touch devices; all disabled under reduced motion.
- [x] Tests: 49 unit tests, 172 E2E checks (guide flow + replay, Help, feedback toggles, mobile filters).
- [x] Android sync (assets + manifest) and updated APK built via the private cloud builder.

### Phase 8 — Complete themes & sheet dismissal (added 2026-12-15)
- [x] Eight complete themes plus System: Midnight, Daylight, Ocean, Forest, Ember, Plum, Sand,
      Paper. Full semantic token overrides in `themes.css` (`data-theme-id`), metadata in
      `src/lib/themes.ts`, `data-theme` still tracks dark/light composition. Contrast-audited
      AA >= 4.5:1 for every preset; legacy stored values remain valid.
- [x] ThemePicker (full preview cards in Settings, compact swatches in profile menu and phone
      sheet); quick topbar toggle still jumps Midnight <-> Daylight; `pulse.v1.theme` persists.
- [x] Bottom sheets close by swiping down from the top/grabber, or scrolling past the end;
      short drags snap back; visible grabber + hint. Works for settings, resource, meter and
      incident sheets via the shared Modal.
- [x] Tests: 51 unit tests, 183 E2E checks (theme gallery, palette, persistence, sheet swipe).
- [x] Android sync + updated APK signed with the stable `pulse-debug` profile (in-place update).

### Phase 9 — Community features & native extras (added 2026-12-15)
- [x] #2 Custom theme studio: create/edit/delete up to 12 themes from any preset with Dark/Light,
      six surface tones + colour picker and accent swatches + picker; live preview; palette
      computed in JS with contrast correction; export/import theme JSON; community-themes/
      examples + format doc; custom swatches in profile menu and phone sheet.
- [x] #3 Android home-screen widget (PulseWidgetProvider + layout/drawables) fed by a JS bridge
      (workspace, open-alert count, top alert, top two usage meters, updated time, refresh/open);
      share-to-import for JSON/text via ACTION_SEND queued in MainActivity and validated by the
      same import path; widget/share are no-ops on the web.
- [x] #5 Interactive chart day selection (pointer + keyboard) with pinned day-detail panel;
      Compare periods panel with two selectable ranges, mini charts and directional delta table.
- [x] #6 Smart alerts page: 80% warning / 95% critical thresholds, incident alerts, in-app cue,
      device-notification preference, Android POST_NOTIFICATIONS flow and test alert, quiet hours
      (overnight-safe) with per-project muting; reduce-motion switch applied via root data attr;
      labelled feedback test cues in Settings.
- [x] #7 Named snapshot library v2: up to 20 snapshots, captured-at timeline in Settings and
      header switcher, Use/Rename/Delete, legacy v1 migration, Reset-to-demo keeps library.
- [x] #8 Forecast cards on Usage detail and mobile meter sheet: linear daily projection + limit
      date, month-end projection for Builds, honest unavailable/no-usage states.
- [x] #9 Reports: workspace and project Markdown summaries + CSV exports from Overview and
      project detail headers.
- [x] #4 skipped per user decision (no GitHub push/tag/release, CI templates or release keys).
- [x] Tests: 64 unit tests, 236 E2E checks; Android sync + updated APK built with stable debug key.

## Deliberate, documented deviations from mockups
- Demo values are internally consistent rather than copied from illustrations (93,630 requests;
  105 errors; KV writes 820/1,000; D1 1.07/5 GB; Builds 142/3,000 min).
- Optional providers are shown "Not connected" (spec) rather than the mockup's "Connected".
- "Copy site URL" replaces "Visit site" because demo hostnames use `.example` and do not resolve.
- Health statuses are derived (Portfolio Degraded, Peek Warning, FlagMaster/MCP Atlas Healthy).
- "Active" workers = Workers with requests on the final day of the selected range (documented in UI).

## Remaining before live data / Cloudflare deployment
- Explicit approval to deploy (hosting, remote push, Wrangler deploy were not performed).
- Read-only Cloudflare API token stored as Worker secrets; re-verify GraphQL fields/limits.
- Separate verified sources for billing, exact build minutes, D1 storage, Workers AI, logs.
- Server-side adapters for the optional providers.
- [x] Published to GitHub: https://github.com/Avithegod2010/pulse — `main` at `d36e8f7`,
      tag & release `v1.0.0` with the debug APK attached. CI workflow not added.
