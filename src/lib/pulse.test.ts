import { describe, expect, it } from 'vitest';
import { buildDemoSnapshot, DEMO_DAYS, DEMO_META, DEMO_WINDOW, DEMO_LAST_SYNC } from './demo';
import { deriveWorkspace, extractErrorEntry, groupResets, meterStateForPercent, OPTIONAL_PROVIDERS, type RangeSelection } from './derive';
import {
  addDays,
  enumerateDays,
  fmtCompact,
  fmtDuration,
  fmtIstDate,
  fmtIstDateTime,
  fmtIstShort,
  fmtIstTime,
  fmtPercent,
  fmtRangeLabel,
  nextMonthStartAfter,
  nextUtcMidnightAfter,
  utcDateOf,
} from './format';
import { describeSource, isSnapshotStale } from './sources';
import { parseSnapshot, serializeSnapshot, snapshotFileName } from './snapshot';
import { sanitizeLogLines, sanitizeText } from './sanitize';
import { loadManualSnapshot } from './providers/manualSnapshotAdapter';
import { decodePersistedSnapshot, decodeSnapshotLibrary, encodePersistedSnapshot, encodeSnapshotLibrary, isThemePref, MAX_SAVED_SNAPSHOTS, PERSISTED_SNAPSHOT_VERSION } from './storage';
import { DEFAULT_FEEDBACK, getFeedbackPrefs, setFeedbackPrefs, triggerFeedback } from './feedback';
import { buildCustomPalette, contrast, defaultDraft, draftFromPreset, exportThemeFile, parseThemeFile, sanitizeCustomThemes } from './customThemes';
import { collectSmartAlerts, DEFAULT_ALERT_PREFS, isAlertMutedDuringQuiet, isQuietHours, sanitizeAlertPrefs } from './alerts';
import { forecastMeter } from './forecast';
import { reportCsv, reportFilename, reportMarkdown } from './report';
import { DEFAULT_THEME, getThemeDef, resolveThemeId, THEMES } from './themes';
import { demoProvider } from './providers/demoProvider';
import { probeLiveAdapter, LIVE_SNAPSHOT_ENDPOINT } from './providers/cloudflareWorkerProvider';
import type { PulseSnapshot } from './types';

const NOW = new Date('2026-12-15T10:00:00.000Z');
const FULL_RANGE: RangeSelection = { startDate: '2026-12-07', endDate: '2026-12-13' };

function demoModel(range: RangeSelection = FULL_RANGE, now = NOW) {
  const snapshot = buildDemoSnapshot();
  const source = describeSource({ mode: 'demo', snapshot, now });
  return { snapshot, source, model: deriveWorkspace({ snapshot, meta: DEMO_META, source, range, now }) };
}

function snapshotFrom(raw: unknown): PulseSnapshot {
  const res = parseSnapshot(raw);
  if (!res.ok || !res.snapshot) throw new Error('expected valid snapshot: ' + JSON.stringify(res.errors));
  return res.snapshot;
}

function minimalRow(scriptName: string, date: string, requests: number, errors = 0) {
  return { dimensions: { date, scriptName }, sum: { requests, errors } };
}

function minimalSnapshot(overrides: Partial<PulseSnapshot> = {}): PulseSnapshot {
  return {
    start: DEMO_WINDOW.start,
    end: DEMO_WINDOW.end,
    scripts: ['portfolio-web', 'hello-world-scratch'],
    build: { has_reached_build_minutes_limit: false },
    w: [
      minimalRow('portfolio-web', '2026-12-07', 100, 0),
      minimalRow('portfolio-web', '2026-12-08', 250, 3),
      minimalRow('portfolio-web', '2026-12-09', 0, 0),
    ],
    k: [
      { dimensions: { date: '2026-12-07', actionType: 'write' }, sum: { requests: 12 } },
      { dimensions: { date: '2026-12-08', actionType: 'delete' }, sum: { requests: 0 } },
    ],
    errors: [],
    ...overrides,
  };
}

function importModel(snapshot: PulseSnapshot, now = NOW, range?: RangeSelection) {
  const source = describeSource({ mode: 'snapshot', snapshot, fileName: 'pulse.json', importedAt: now.toISOString(), now });
  const model = deriveWorkspace({
    snapshot,
    meta: null,
    source,
    range: range ?? { startDate: utcDateOf(snapshot.start), endDate: utcDateOf(snapshot.end) },
    now,
  });
  return { source, model };
}

/* -------------------------------------------------------------------------- */

describe('snapshot validation', () => {
  it('accepts the demo snapshot and round-trips export → import exactly', () => {
    const demo = buildDemoSnapshot();
    const parsed = parseSnapshot(demo);
    expect(parsed.ok).toBe(true);
    expect(parsed.errors).toEqual([]);
    expect(parsed.warnings).toEqual([]);
    expect(parsed.stats?.workerRows).toBe(105);
    expect(parsed.stats?.kvRows).toBe(28);
    const exported = serializeSnapshot(parsed.snapshot!);
    const reimported = parseSnapshot(JSON.parse(exported));
    expect(reimported.ok).toBe(true);
    expect(reimported.snapshot).toEqual(demo);
    expect(serializeSnapshot(reimported.snapshot!)).toBe(exported);
    expect(snapshotFileName(demo)).toBe('pulse-snapshot-2026-12-13.json');
  });

  it('keeps unknown top-level fields, build refresh date and extra row fields on round-trip', () => {
    const raw = {
      ...minimalSnapshot(),
      build: { has_reached_build_minutes_limit: true, build_minutes_refresh_on: '2027-01-01', plan: 'free' },
      generatedBy: 'pulse-old-version',
      w: [{ ...minimalRow('portfolio-web', '2026-12-07', 100), extraMetric: { nested: true } }],
    };
    const parsed = parseSnapshot(raw);
    expect(parsed.ok).toBe(true);
    expect(parsed.snapshot).toEqual(raw);
    expect(JSON.parse(serializeSnapshot(parsed.snapshot!))).toEqual(raw);
  });

  it.each([
    ['null', null, 'root'],
    ['array', [], 'root'],
    ['missing start', { ...minimalSnapshot(), start: undefined }, 'start'],
    ['date-only start', { ...minimalSnapshot(), start: '2026-12-07' }, 'start'],
    ['start after end', { ...minimalSnapshot(), start: DEMO_WINDOW.end, end: DEMO_WINDOW.start }, 'end'],
    ['scripts not array', { ...minimalSnapshot(), scripts: 'portfolio-web' }, 'scripts'],
    ['duplicate script', { ...minimalSnapshot(), scripts: ['a', 'a'] }, 'scripts[1]'],
    ['build flag missing', { ...minimalSnapshot(), build: {} }, 'build.has_reached_build_minutes_limit'],
    ['bad refresh date', { ...minimalSnapshot(), build: { has_reached_build_minutes_limit: false, build_minutes_refresh_on: 'soon' } }, 'build.build_minutes_refresh_on'],
    ['w not array', { ...minimalSnapshot(), w: {} }, 'w'],
    ['negative requests', { ...minimalSnapshot(), w: [minimalRow('portfolio-web', '2026-12-07', -5)] }, 'w[0].sum.requests'],
    ['NaN-like requests', { ...minimalSnapshot(), w: [minimalRow('portfolio-web', '2026-12-07', 'many' as unknown as number)] }, 'w[0].sum.requests'],
    ['bad date in row', { ...minimalSnapshot(), w: [minimalRow('portfolio-web', '2026-02-30', 5)] }, 'w[0].dimensions.date'],
    ['missing errors sum', { ...minimalSnapshot(), w: [{ dimensions: { date: '2026-12-07', scriptName: 'x' }, sum: { requests: 1 } }] }, 'w[0].sum.errors'],
    ['empty scriptName', { ...minimalSnapshot(), w: [minimalRow('', '2026-12-07', 1)] }, 'w[0].dimensions.scriptName'],
    ['k negative', { ...minimalSnapshot(), k: [{ dimensions: { date: '2026-12-07', actionType: 'read' }, sum: { requests: -1 } }] }, 'k[0].sum.requests'],
    ['errors not array', { ...minimalSnapshot(), errors: {} }, 'errors'],
    ['error entry primitive', { ...minimalSnapshot(), errors: ['boom'] }, 'errors[0]'],
  ])('rejects %s with a path-addressed issue', (_label, input, expectedPath) => {
    const parsed = parseSnapshot(input);
    expect(parsed.ok).toBe(false);
    expect(parsed.snapshot).toBeUndefined();
    expect(parsed.errors.some((e) => e.path === expectedPath)).toBe(true);
  });

  it('warns about out-of-window rows, silent scripts, unlisted scripts, duplicates and partial days', () => {
    const parsed = parseSnapshot(
      minimalSnapshot({
        w: [
          minimalRow('portfolio-web', '2026-12-07', 10),
          minimalRow('portfolio-web', '2026-12-07', 5),
          minimalRow('ghost-worker', '2026-12-08', 7),
          minimalRow('portfolio-web', '2026-12-20', 999),
        ],
      }),
    );
    expect(parsed.ok).toBe(true);
    const text = parsed.warnings.join(' | ');
    expect(text).toMatch(/1 Worker row\(s\) and 0 KV row\(s\) fall outside/);
    expect(text).toMatch(/duplicate Worker row/);
    expect(text).toMatch(/1 script\(s\) have no Worker rows/);
    expect(text).toMatch(/script name\(s\) appear in Worker rows but not in scripts/);
    expect(text).toMatch(/day\(s\) have no Worker rows/);
    // Out-of-window row is preserved in the snapshot for export round-trips.
    expect(parsed.snapshot!.w.length).toBe(4);
  });
});

/* -------------------------------------------------------------------------- */

describe('demo dataset consistency', () => {
  it('has 15 scripts, 7 daily totals matching the approved chart shape and 105 total errors', () => {
    const snapshot = buildDemoSnapshot();
    expect(snapshot.scripts).toHaveLength(15);
    expect(snapshot.w).toHaveLength(15 * 7);
    const daily = DEMO_DAYS.map((d) => snapshot.w.filter((r) => r.dimensions.date === d).reduce((a, r) => a + r.sum.requests, 0));
    expect(daily).toEqual([4210, 5060, 37480, 6140, 17230, 7390, 16120]);
    expect(daily.reduce((a, b) => a + b, 0)).toBe(93630);
    const errors = snapshot.w.reduce((a, r) => a + r.sum.errors, 0);
    expect(errors).toBe(105);
    const lastDay = snapshot.w.filter((r) => r.dimensions.date === '2026-12-13' && r.sum.requests > 0).map((r) => r.dimensions.scriptName);
    expect(lastDay.sort()).toEqual(['flagmaster-web', 'mcp-atlas-web', 'peek-render', 'portfolio-web']);
  });

  it('derives consistent totals, health, alerts and active workers', () => {
    const { model } = demoModel();
    expect(model.totals.requests).toBe(93630);
    expect(model.totals.errors).toBe(105);
    expect(model.totals.workersCount).toBe(15);
    expect(model.totals.activeWorkers).toBe(4);
    expect(model.totals.kvByAction.read.total).toBe(290400);
    expect(model.totals.kvByAction.write.total).toBe(4310);
    expect(model.totals.kvByAction.list.total).toBe(3420);
    expect(model.totals.kvByAction.delete.total).toBe(0);
    expect(model.totals.kvByAction.delete.rows).toBe(7);

    const byId = Object.fromEntries(model.projects.map((p) => [p.id, p]));
    expect(model.projects.map((p) => p.id)).toEqual(['portfolio', 'peek', 'flagmaster', 'mcp-atlas', 'unmapped']);
    expect(byId.portfolio.requests).toBe(23790);
    expect(byId.portfolio.errors).toBe(37);
    expect(byId.portfolio.health).toBe('degraded');
    expect(byId.peek.requests).toBe(28400);
    expect(byId.peek.errors).toBe(68);
    expect(byId.peek.health).toBe('warning');
    expect(byId.flagmaster.health).toBe('healthy');
    expect(byId['mcp-atlas'].health).toBe('healthy');
    expect(byId.portfolio.errors + byId.peek.errors + byId.flagmaster.errors + byId['mcp-atlas'].errors).toBe(model.totals.errors);

    // Deduplicated alerts: incident, usage warning, billing gap.
    expect(model.alerts.map((a) => a.key)).toEqual(['incident:portfolio:exception', 'usage:kv-writes', 'permission:billing']);
    expect(new Set(model.alerts.map((a) => a.key)).size).toBe(model.alerts.length);
    expect(model.alerts[0].href).toBe('#/incidents?id=inc-portfolio-exception');
    expect(model.alerts[1].href).toBe('#/incidents?id=inc-kv-writes');

    // Resources: 15 workers + 7 KV + 5 D1, including unmapped ones.
    expect(model.resources.filter((r) => r.type === 'worker')).toHaveLength(15);
    expect(model.resources.filter((r) => r.type === 'kv')).toHaveLength(7);
    expect(model.resources.filter((r) => r.type === 'd1')).toHaveLength(5);
    expect(model.resources.filter((r) => r.projectId === null).map((r) => r.name).sort()).toEqual(['legacy-notes-cache', 'scratch-import-test']);
    expect(model.resourceById['kv:legacy-notes-cache'].activity.state).toBe('verified-zero');
    expect(model.resourceById['d1:scratch-import-test'].activity.state).toBe('missing');
  });

  it('adds an Unmapped group to projects when unmapped resources exist', () => {
    const { model } = demoModel();
    expect(model.projects.map((p) => p.id)).toContain('unmapped');
    const unmapped = model.projects.find((p) => p.id === 'unmapped')!;
    expect(unmapped.healthLabel).toBe('Unmapped');
    expect(unmapped.kv.map((k) => k.name)).toContain('legacy-notes-cache');
  });

  it('keeps incident occurrence counts equal to their timelines', () => {
    const { model } = demoModel();
    for (const inc of model.incidents) {
      if (!inc.timeline) continue;
      if (inc.timeline.kind === 'minute') {
        const total = inc.timeline.points.reduce((a, p) => a + p.count, 0);
        expect(total).toBe(inc.occurrences);
      } else {
        // Daily usage timeline: the latest day's bucket equals the cycle usage.
        expect(inc.timeline.points.at(-1)?.count).toBe(inc.occurrences);
      }
    }
    const pf = model.incidents.find((i) => i.id === 'inc-portfolio-exception')!;
    expect(pf.stats.find((s) => s.id === 'rate')?.value).toBe('2.8%');
    expect(pf.log?.lines.length).toBe(5);
    expect(model.incidents.find((i) => i.id === 'inc-kv-writes')?.stateLabel).toBe('Warning');
    expect(model.incidents.find((i) => i.id === 'inc-peek-timeout')?.stateLabel).toBe('Resolved');
  });

  it('recomputes metrics for a narrower date range', () => {
    const { model } = demoModel({ startDate: '2026-12-07', endDate: '2026-12-09' });
    expect(model.totals.requests).toBe(4210 + 5060 + 37480);
    expect(model.totals.errors).toBe(0);
    expect(model.totals.activeWorkers).toBe(15);
    expect(model.range.label).toBe('Dec 7 – 9');
    expect(model.range.isFullWindow).toBe(false);
    const portfolio = model.projects.find((p) => p.id === 'portfolio')!;
    expect(portfolio.requests).toBe(1250 + 1500 + 8600);
    // KV writes meter anchored to range end (Dec 9 = 640 of 1,000 → 64%).
    const writes = model.meters.find((m) => m.id === 'kv-writes')!;
    expect(writes.used).toBe(640);
    expect(writes.state).toBe('ok');
    // Latest meters stay anchored to the window end (Dec 13 = 820 → 82% warning).
    const latestWrites = model.latestMeters.find((m) => m.id === 'kv-writes')!;
    expect(latestWrites.used).toBe(820);
    expect(latestWrites.state).toBe('warning');
    // Alerts remain global (not range-dependent).
    expect(model.alerts).toHaveLength(3);
  });

  it('produces the documented demo meter values and states', () => {
    const { model } = demoModel();
    const m = Object.fromEntries(model.latestMeters.map((x) => [x.id, x]));
    expect(m['workers-requests'].used).toBe(16120);
    expect(m['workers-requests'].limit).toBe(100000);
    expect(m['workers-requests'].percent).toBeCloseTo(16.12, 2);
    expect(m['workers-requests'].remaining).toBe(83880);
    expect(m['workers-requests'].state).toBe('ok');

    expect(m['kv-reads'].used).toBe(42300);
    expect(m['kv-reads'].state).toBe('ok');
    expect(m['kv-writes'].used).toBe(820);
    expect(m['kv-writes'].limit).toBe(1000);
    expect(m['kv-writes'].percent).toBeCloseTo(82, 5);
    expect(m['kv-writes'].remaining).toBe(180);
    expect(m['kv-writes'].state).toBe('warning');
    expect(m['kv-writes'].resetLabel).toBe('Dec 14, 05:30 IST');

    expect(m['kv-lists'].used).toBe(640);
    expect(m['kv-lists'].state).toBe('ok');
    expect(m['kv-deletes'].used).toBe(0);
    expect(m['kv-deletes'].state).toBe('verified-zero');
    expect(m['kv-deletes'].stateLabel).toMatch(/Verified zero/);

    expect(m['d1-storage'].used).toBeCloseTo(1092 / 1024, 5);
    expect(m['d1-storage'].limit).toBe(5);
    expect(m['d1-storage'].percent).toBeCloseTo(21.33, 1);
    expect(m['d1-storage'].trendAvailable).toBe(false);

    expect(m['workers-ai'].used).toBe(2740);
    expect(m['workers-ai'].limit).toBe(10000);
    expect(m['workers-ai'].percent).toBeCloseTo(27.4, 5);

    expect(m['builds'].used).toBe(142);
    expect(m['builds'].limit).toBe(3000);
    expect(m['builds'].resetAt).toBe('2027-01-01T00:00:00.000Z');
    expect(m['builds'].resetLabel).toBe('Jan 1, 05:30 IST');
    expect(m['builds'].trendTotal).toBe(142);
    expect(m['builds'].state).toBe('ok');

    // Reset schedule groups daily and monthly resets separately.
    const groups = groupResets(model.latestMeters);
    expect(groups).toHaveLength(2);
    expect(groups[0].meters).toHaveLength(6);
    expect(groups[1].meters.map((x) => x.id)).toEqual(['builds']);
  });

  it('keeps optional providers disconnected and GitHub meters separate', () => {
    expect(OPTIONAL_PROVIDERS.map((p) => p.id)).toEqual(['github', 'firecrawl', 'tavily', 'exa', 'supermemory']);
    const gh = OPTIONAL_PROVIDERS[0];
    expect(gh.state).toBe('disabled');
    expect(gh.meters.map((m) => m.name)).toEqual(['Actions compute minutes', 'Artifacts storage', 'Cache storage']);
    for (const p of OPTIONAL_PROVIDERS) expect(p.meters.every((m) => m.state === 'disabled')).toBe(true);
  });
});

/* -------------------------------------------------------------------------- */

describe('imported snapshot derivation', () => {
  it('derives usage-only meters, inferred projects and honest gaps', () => {
    const snap = snapshotFrom(buildDemoSnapshot());
    const { source, model } = importModel(snap);
    expect(source.mode).toBe('snapshot');
    expect(source.metaIncluded).toBe(false);
    expect(source.gaps.map((g) => g.id)).toEqual(['billing', 'limits', 'meta']);

    // Projects inferred by prefix, including an Unmapped group for scratch scripts.
    expect(model.projects.map((p) => p.id)).toContain('portfolio');
    expect(model.deployments).toEqual([]);
    expect(model.bindings).toEqual([]);
    expect(model.projects.find((p) => p.id === 'portfolio')?.lastDeploy).toBeNull();
    expect(model.projects.find((p) => p.id === 'portfolio')?.stackLabel).toMatch(/Worker/);

    // Derived incidents from the 5 error entries, with no invented timeline or logs.
    expect(model.incidents).toHaveLength(5);
    expect(model.incidents.every((i) => i.derived && i.timeline === null && i.log === null)).toBe(true);
    expect(model.incidents[0].projectName).toBe('Portfolio');
    expect(model.incidents.every((i) => i.stateLabel === 'Unresolved')).toBe(true);

    const m = Object.fromEntries(model.latestMeters.map((x) => [x.id, x]));
    expect(m['workers-requests'].used).toBe(93630);
    expect(m['workers-requests'].limit).toBeNull();
    expect(m['workers-requests'].state).toBe('missing');
    expect(m['workers-requests'].stateLabel).toBe('Limit unavailable');
    expect(m['workers-requests'].percent).toBeNull();
    expect(m['kv-writes'].used).toBe(4310);
    expect(m['kv-writes'].state).toBe('missing');
    expect(m['kv-deletes'].used).toBe(0);
    expect(m['kv-deletes'].state).toBe('verified-zero');
    expect(m['d1-storage'].state).toBe('missing');
    expect(m['d1-storage'].stateLabel).toBe('Not in snapshot');
    expect(m['workers-ai'].state).toBe('missing');
    expect(m['builds'].used).toBeNull();
    expect(m['builds'].limit).toBeNull();
    expect(m['builds'].state).toBe('ok');
    expect(m['builds'].stateLabel).toBe('Limit not reached');
    expect(m['builds'].resetLabel).toBe('Jan 1, 05:30 IST');

    // Alerts: derived exceptions dedupe per project + billing gap (no usage threshold without limits).
    expect(model.alerts.map((a) => a.key)).toEqual(['incident:portfolio:exception', 'incident:peek:exception', 'permission:billing']);
    expect(model.alerts.map((a) => a.count)).toEqual([3, 2, 1]);
  });

  it('reports a verified zero when the errors array is empty and flags missing KV actions', () => {
    const snap = snapshotFrom(minimalSnapshot({ errors: [] }));
    const { source, model } = importModel(snap);
    expect(model.incidents).toHaveLength(0);
    expect(model.alerts.map((a) => a.key)).toEqual(['permission:billing']);
    expect(source.coverage.find((c) => c.id === 'errors')?.detail).toMatch(/Verified zero/);

    const m = Object.fromEntries(model.latestMeters.map((x) => [x.id, x]));
    expect(m['kv-writes'].used).toBe(12);
    expect(m['kv-deletes'].used).toBe(0);
    expect(m['kv-deletes'].state).toBe('verified-zero');
    expect(m['kv-reads'].state).toBe('missing');
    expect(m['kv-reads'].stateLabel).toBe('Not in snapshot');
    expect(m['kv-reads'].trendAvailable).toBe(false);

    // 3 of 7 days have Worker rows → partial coverage.
    expect(m['workers-requests'].state).toBe('partial');
    expect(m['workers-requests'].stateLabel).toMatch(/Partial · 3 of 7 days/);
    expect(m['workers-requests'].used).toBe(350);

    // Scripts without rows are kept as verified-zero resources; unlisted scripts still count.
    expect(model.resources.filter((r) => r.type === 'worker').map((r) => r.name).sort()).toEqual(['hello-world-scratch', 'portfolio-web']);
    expect(model.resourceById['worker:hello-world-scratch'].activity.state).toBe('verified-zero');
    expect(model.projects.map((p) => p.id)).toEqual(['portfolio', 'unmapped']);
  });

  it('marks a reached build limit and honours refresh dates', () => {
    const snap = snapshotFrom(
      minimalSnapshot({
        build: { has_reached_build_minutes_limit: true, build_minutes_refresh_on: '2027-01-01' },
      }),
    );
    const { model } = importModel(snap);
    const builds = model.latestMeters.find((m) => m.id === 'builds')!;
    expect(builds.state).toBe('critical');
    expect(builds.stateLabel).toBe('Build minutes limit reached');
    expect(builds.resetAt).toBe('2027-01-01T00:00:00.000Z');
    expect(builds.resetLabel).toBe('Jan 1, 05:30 IST');
  });

  it('handles an empty Worker rows snapshot without crashing', () => {
    const snap = snapshotFrom(minimalSnapshot({ w: [], k: [], errors: [], scripts: [] }));
    const { model } = importModel(snap);
    expect(model.totals.requests).toBe(0);
    expect(model.projects).toEqual([]);
    expect(model.resources).toEqual([]);
    expect(model.latestMeters.find((m) => m.id === 'workers-requests')?.state).toBe('missing');
    expect(model.incidents).toEqual([]);
  });

  it('marks old windows as stale and adds a freshness alert and gap', () => {
    const snap = snapshotFrom(minimalSnapshot());
    const later = new Date('2026-12-25T00:00:00.000Z');
    expect(isSnapshotStale(snap, NOW).stale).toBe(false);
    expect(isSnapshotStale(snap, later).stale).toBe(true);
    const { source, model } = importModel(snap, later);
    expect(source.stale).toBe(true);
    expect(source.gaps[0].id).toBe('stale');
    expect(model.alerts.map((a) => a.key)).toContain('freshness:stale');
    expect(model.latestMeters.every((m) => m.stale)).toBe(true);
  });

  it('extracts tolerant error entries from varied shapes', () => {
    const a = extractErrorEntry({ script: 'x', type: 'RangeError', msg: 'bad range', occurrences: 4, timestamp: '2026-12-09T10:00:00Z', stack: 'line1\nline2' });
    expect(a.scriptName).toBe('x');
    expect(a.type).toBe('RangeError');
    expect(a.message).toBe('bad range');
    expect(a.count).toBe(4);
    expect(a.stack).toEqual(['line1', 'line2']);
    expect(a.lastSeen).toBe('2026-12-09T10:00:00.000Z');
    const b = extractErrorEntry({ mystery: true });
    expect(b.message).toBe('Unrecognised error entry');
    expect(b.count).toBe(1);
    expect(b.scriptName).toBeNull();
    const c = extractErrorEntry({ dimensions: { scriptName: 'worker-a' }, message: 'oops', count: 2 });
    expect(c.scriptName).toBe('worker-a');
  });
});

/* -------------------------------------------------------------------------- */

describe('providers', () => {
  it('loads demo data without network access', async () => {
    const res = await demoProvider.load();
    expect(res.ok).toBe(true);
    expect(res.payload?.source.mode).toBe('demo');
    expect(res.payload?.meta).toBe(DEMO_META);
  });

  it('rejects an invalid manual import and accepts a valid one', () => {
    const bad = loadManualSnapshot({ start: 'nope' }, { fileName: 'bad.json' });
    expect(bad.ok).toBe(false);
    expect(bad.error?.code).toBe('invalid');
    expect(bad.error?.details?.length).toBeGreaterThan(3);
    expect(bad.error?.details?.some((d) => d.startsWith('start'))).toBe(true);
    expect(bad.payload).toBeUndefined();

    const good = loadManualSnapshot(buildDemoSnapshot(), { fileName: 'demo-export.json', importedAt: '2026-12-15T09:00:00.000Z', now: NOW });
    expect(good.ok).toBe(true);
    expect(good.payload?.source.mode).toBe('snapshot');
    expect(good.payload?.source.fileName).toBe('demo-export.json');
    expect(good.payload?.meta).toBeNull();
    expect(good.payload?.snapshot.w[0].dimensions.scriptName).toBe('portfolio-web');
  });

  it('probes the live adapter honestly when none is configured', async () => {
    const fake404 = (async () => new Response('not found', { status: 404 })) as unknown as typeof fetch;
    const res = await probeLiveAdapter(fake404);
    expect(res.reachable).toBe(false);
    expect(res.status).toBe(404);
    expect(res.message).toContain('/api/snapshot');
    expect(LIVE_SNAPSHOT_ENDPOINT).toBe('/api/snapshot');

    const fakeOk = (async () => new Response(JSON.stringify({ configured: false, message: 'No token configured' }), { status: 200 })) as unknown as typeof fetch;
    const res2 = await probeLiveAdapter(fakeOk);
    expect(res2.reachable).toBe(true);
    expect(res2.message).toBe('No token configured');
  });
});

/* -------------------------------------------------------------------------- */

describe('sanitizer', () => {
  it('redacts tokens, keys, emails, cookies, signed query params and JWTs', () => {
    const jwt = 'eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiIxMjM0In0.SflKxwRJSMeKKF2QT4fwpMeJf36POk6yJV';
    const input = [
      'Authorization: Bearer abcdef123456',
      'api_key=supersecretvalue',
      'Cookie: session=abc123xyz',
      'contact dev@example.com',
      'GET /share/1?token=secret123&page=2',
      'jwt ' + jwt,
      'd1f4e2d1a7c8b90a1b2c3d4e5f6a7b8c9d0e1f2a',
    ].join('\n');
    const out = sanitizeText(input);
    expect(out).not.toContain('abcdef123456');
    expect(out).not.toContain('supersecretvalue');
    expect(out).not.toContain('abc123xyz');
    expect(out).not.toContain('dev@example.com');
    expect(out).not.toContain('secret123');
    expect(out).not.toContain('SflKxwRJSMeKKF2QT4fwpMeJf36POk6yJV');
    expect(out).not.toContain('d1f4e2d1a7c8b90a1b2c3d4e5f6a7b8c9d0e1f2a');
    expect(out).toContain('page=2');
    expect(out).toContain('Bearer [REDACTED]');
    expect(out).toContain('[REDACTED_EMAIL]');
  });

  it('leaves ordinary log lines untouched', () => {
    const lines = [
      'TypeError: Cannot read properties of undefined (reading \'id\')',
      '    at renderShareCard (src/handlers/share.ts:42:21)',
      '2026-12-13T16:59:41.382Z ERROR [portfolio-web] Unhandled exception',
    ];
    expect(sanitizeLogLines(lines)).toEqual(lines);
  });
});

/* -------------------------------------------------------------------------- */

describe('formatters', () => {
  it('renders Asia/Kolkata time from UTC, rolling the date over correctly', () => {
    expect(fmtIstTime('2026-12-13T16:44:00.000Z')).toBe('22:14');
    expect(fmtIstShort('2026-12-13T16:44:00.000Z')).toBe('Dec 13, 22:14');
    expect(fmtIstDateTime('2026-12-13T16:44:00.000Z')).toBe('Dec 13, 2026, 22:14 IST');
    expect(fmtIstDate('2026-12-14T03:35:00.000Z')).toBe('Dec 14, 2026');
    // 20:00 UTC on Dec 13 is 01:30 IST on Dec 14.
    expect(fmtIstDateTime('2026-12-13T20:00:00.000Z')).toBe('Dec 14, 2026, 01:30 IST');
    // Midnight UTC is 05:30 IST the same date.
    expect(fmtIstTime('2026-12-14T00:00:00.000Z')).toBe('05:30');
    expect(DEMO_LAST_SYNC).toBe('2026-12-14T03:35:00.000Z');
  });

  it('formats ranges, numbers, percentages and durations', () => {
    expect(fmtRangeLabel('2026-12-07', '2026-12-13')).toBe('Dec 7 – 13');
    expect(fmtRangeLabel('2026-12-09', '2026-12-09')).toBe('Dec 9');
    expect(fmtRangeLabel('2026-12-28', '2027-01-03')).toBe('Dec 28, 2026 – Jan 3');
    expect(fmtCompact(93630)).toBe('93.6K');
    expect(fmtCompact(16120)).toBe('16.1K');
    expect(fmtCompact(100000)).toBe('100K');
    expect(fmtCompact(2740)).toBe('2.74K');
    expect(fmtCompact(999)).toBe('999');
    expect(fmtCompact(1200000)).toBe('1.2M');
    expect(fmtPercent(82)).toBe('82%');
    expect(fmtPercent(16.12)).toBe('16.1%');
    expect(fmtPercent(2.803)).toBe('2.8%');
    expect(fmtPercent(0.04)).toBe('0.04%');
    expect(fmtPercent(0)).toBe('0%');
    expect(fmtDuration(134)).toBe('2m 14s');
    expect(fmtDuration(64)).toBe('1m 04s');
    expect(fmtDuration(42)).toBe('42s');
  });

  it('handles UTC date maths across month and year boundaries', () => {
    expect(enumerateDays(DEMO_WINDOW.start, DEMO_WINDOW.end)).toEqual(DEMO_DAYS);
    expect(enumerateDays('2026-12-30T00:00:00Z', '2027-01-02T00:00:00Z')).toEqual(['2026-12-30', '2026-12-31', '2027-01-01', '2027-01-02']);
    expect(addDays('2026-12-31', 1)).toBe('2027-01-01');
    expect(nextUtcMidnightAfter('2026-12-13')).toBe('2026-12-14T00:00:00.000Z');
    expect(nextMonthStartAfter('2026-12-13')).toBe('2027-01-01T00:00:00.000Z');
    expect(nextMonthStartAfter('2027-01-31')).toBe('2027-02-01T00:00:00.000Z');
    expect(utcDateOf('2026-12-13T23:59:59.999Z')).toBe('2026-12-13');
  });

  it('classifies meter thresholds consistently', () => {
    expect(meterStateForPercent(0, 0)).toBe('verified-zero');
    expect(meterStateForPercent(79.9, 799)).toBe('ok');
    expect(meterStateForPercent(80, 800)).toBe('warning');
    expect(meterStateForPercent(99.9, 999)).toBe('warning');
    expect(meterStateForPercent(100, 1000)).toBe('critical');
  });
});

describe('build limit alerts for imported snapshots', () => {
  it('raises an error alert when the snapshot reports the build minutes limit is reached', () => {
    const snap = snapshotFrom(minimalSnapshot({ build: { has_reached_build_minutes_limit: true } }));
    const { model } = importModel(snap);
    const alert = model.alerts.find((a) => a.key === 'usage:builds');
    expect(alert).toBeDefined();
    expect(alert?.severity).toBe('error');
    expect(alert?.title).toBe('Build minutes limit reached');
    expect(alert?.href).toBe('#/usage?meter=builds');
    // Error alerts sort ahead of the informational billing gap.
    expect(model.alerts[0].key).toBe('usage:builds');
  });

  it('keeps the demo quota panel limited to four primary meters', () => {
    const { model } = demoModel();
    expect(model.meters.filter((m) => m.primary).map((m) => m.id)).toEqual(['workers-requests', 'kv-writes', 'd1-storage', 'workers-ai']);
    expect(model.latestMeters.map((m) => m.id)).toEqual(['workers-requests', 'kv-reads', 'kv-writes', 'kv-lists', 'kv-deletes', 'd1-storage', 'workers-ai', 'builds']);
  });
});

describe('persisted snapshot record', () => {
  const importedAt = '2026-12-15T09:00:00.000Z';

  it('round-trips a validated snapshot with file name and import time', () => {
    const snapshot = buildDemoSnapshot();
    const record = encodePersistedSnapshot(snapshot, 'demo-export.json', importedAt);
    expect(record.v).toBe(PERSISTED_SNAPSHOT_VERSION);
    const decoded = decodePersistedSnapshot(JSON.parse(JSON.stringify(record)));
    expect(decoded).not.toBeNull();
    expect(decoded?.fileName).toBe('demo-export.json');
    expect(decoded?.importedAt).toBe(importedAt);
    expect(decoded?.snapshot.start).toBe(snapshot.start);
    expect(decoded?.snapshot.end).toBe(snapshot.end);
    expect(decoded?.snapshot.w.length).toBe(snapshot.w.length);
    expect(decoded?.snapshot.k.length).toBe(snapshot.k.length);
    expect(serializeSnapshot(decoded!.snapshot)).toBe(serializeSnapshot(snapshot));
  });

  it('rejects malformed, wrong-version, bad-timestamp and tampered records', () => {
    const snapshot = buildDemoSnapshot();
    expect(decodePersistedSnapshot(null)).toBeNull();
    expect(decodePersistedSnapshot('nope')).toBeNull();
    expect(decodePersistedSnapshot([])).toBeNull();
    expect(decodePersistedSnapshot({ v: 2, importedAt, fileName: null, snapshot })).toBeNull();
    expect(decodePersistedSnapshot({ v: 1, importedAt: 'not-a-date', fileName: null, snapshot })).toBeNull();
    const tampered = JSON.parse(JSON.stringify(snapshot));
    tampered.w[0].sum.requests = -5;
    expect(decodePersistedSnapshot({ v: 1, importedAt, fileName: null, snapshot: tampered })).toBeNull();
    const missing = JSON.parse(JSON.stringify(snapshot));
    delete missing.k;
    expect(decodePersistedSnapshot({ v: 1, importedAt, fileName: null, snapshot: missing })).toBeNull();
  });

  it('normalises oversize and non-string file names', () => {
    const snapshot = buildDemoSnapshot();
    expect(encodePersistedSnapshot(snapshot, 'x'.repeat(500), importedAt).fileName?.length).toBe(200);
    expect(encodePersistedSnapshot(snapshot, '   ', importedAt).fileName).toBeNull();
    const decoded = decodePersistedSnapshot({ v: 1, importedAt, fileName: 42, snapshot });
    expect(decoded?.fileName).toBeNull();
  });
});

describe('feedback preferences', () => {
  it('defaults to sound and haptics enabled and never throws without a DOM', () => {
    expect(DEFAULT_FEEDBACK).toEqual({ sound: true, haptics: true });
    expect(() => triggerFeedback('tap')).not.toThrow();
    expect(() => triggerFeedback('alert')).not.toThrow();
    const current = getFeedbackPrefs();
    expect(typeof current.sound).toBe('boolean');
    expect(setFeedbackPrefs({ sound: false }).sound).toBe(false);
    expect(setFeedbackPrefs({ sound: true }).sound).toBe(true);
  });
});

describe('theme presets', () => {
  it('offers eight complete presets with expected modes', () => {
    expect(THEMES.map((t) => t.id)).toEqual(['dark', 'light', 'ocean', 'forest', 'ember', 'plum', 'sand', 'paper']);
    expect(new Set(THEMES.map((t) => t.id)).size).toBe(8);
    expect(THEMES.filter((t) => t.mode === 'dark').map((t) => t.id)).toEqual(['dark', 'ocean', 'forest', 'ember', 'plum']);
    expect(THEMES.filter((t) => t.mode === 'light').map((t) => t.id)).toEqual(['light', 'sand', 'paper']);
    for (const t of THEMES) {
      expect(t.name.length).toBeGreaterThan(2);
      expect(t.themeColor).toMatch(/^#[0-9A-F]{6}$/i);
      expect(t.bg).toMatch(/^#[0-9A-F]{6}$/i);
      expect(t.accent).toMatch(/^#[0-9A-F]{6}$/i);
    }
    expect(getThemeDef('ocean').mode).toBe('dark');
    expect(getThemeDef('sand').mode).toBe('light');
  });

  it('resolves System to Midnight/Daylight and validates stored preferences', () => {
    expect(resolveThemeId('system', true)).toBe('dark');
    expect(resolveThemeId('system', false)).toBe('light');
    expect(resolveThemeId('ocean', false)).toBe('ocean');
    expect(resolveThemeId('sand', true)).toBe('sand');
    expect(DEFAULT_THEME).toBe('dark');
    for (const id of ['dark', 'light', 'ocean', 'forest', 'ember', 'plum', 'sand', 'paper', 'system']) {
      expect(isThemePref(id)).toBe(true);
    }
    expect(isThemePref('neon')).toBe(false);
    expect(isThemePref(null)).toBe(false);
  });
});

describe('custom theme studio', () => {
  it('builds a complete, contrast-safe palette from a draft', () => {
    const draft = defaultDraft();
    const pal = buildCustomPalette(draft);
    expect(pal.mode).toBe('dark');
    expect(pal.vars['--accent']).toBe('#FF780D');
    expect(pal.vars['--panel']).not.toBe(pal.vars['--bg']);
    expect(pal.vars['--text']).not.toBe(pal.vars['--bg']);
    const light = buildCustomPalette({ base: 'sand', mode: 'light', surface: '#fbf5ea', accent: '#e11d48' });
    expect(light.mode).toBe('light');
    expect(light.vars['--bg']).toBe('#FBF5EA');
    expect(contrast(light.text, light.panel)).toBeGreaterThanOrEqual(7);
    expect(contrast(light.accentText, light.panel)).toBeGreaterThanOrEqual(4.5);
    expect(contrast(light.vars['--muted'], light.panel)).toBeGreaterThanOrEqual(4.5);
    expect(contrast(light.vars['--accent-contrast'], '#E11D48')).toBeGreaterThanOrEqual(3);
    expect(buildCustomPalette({ ...draft, surface: 'not-a-colour' as string }).vars['--bg']).toBe('#101113');
  });

  it('validates, exports and imports shareable theme JSON', () => {
    const draft = draftFromPreset('ocean');
    expect(draft.base).toBe('ocean');
    expect(draft.mode).toBe('dark');
    expect(draft.surface).toBe('#07131C');
    const json = JSON.parse(exportThemeFile({ ...draft, name: 'Lagoon' }));
    expect(json).toMatchObject({ version: 1, name: 'Lagoon', base: 'ocean', mode: 'dark' });
    const parsed = parseThemeFile(json);
    expect(parsed.ok).toBe(true);
    expect(parsed.draft?.name).toBe('Lagoon');
    expect(parseThemeFile({ version: 2, name: 'x', base: 'dark', mode: 'dark', surface: '#101113', accent: '#FF780D' }).ok).toBe(false);
    expect(parseThemeFile({ version: 1, name: '', base: 'dark', mode: 'dark', surface: '#101113', accent: '#FF780D' }).ok).toBe(false);
    expect(parseThemeFile({ version: 1, name: 'x', base: 'nope', mode: 'dark', surface: '#101113', accent: '#FF780D' }).ok).toBe(false);
    expect(parseThemeFile({ version: 1, name: 'x', base: 'dark', mode: 'dark', surface: 'red', accent: '#FF780D' }).ok).toBe(false);
  });

  it('sanitises stored custom themes and drops malformed entries', () => {
    const good = { id: 'ct-1', name: 'My Theme', base: 'sand', mode: 'light', surface: '#fbf5ea', accent: '#0f766e', createdAt: '2026-01-01T00:00:00.000Z', updatedAt: '2026-01-01T00:00:00.000Z' };
    const out = sanitizeCustomThemes([good, { ...good, id: 'BAD ID' }, { ...good, id: 'ct-2', mode: 'sepia' }, { ...good, id: 'ct-1' }, 'nope']);
    expect(out).toHaveLength(1);
    expect(out[0].id).toBe('ct-1');
    expect(out[0].surface).toBe('#FBF5EA');
    expect(sanitizeCustomThemes('nope')).toEqual([]);
  });
});

describe('smart alerts', () => {
  it('collects threshold and incident alerts from the demo snapshot', () => {
    const { model } = demoModel();
    const alerts = collectSmartAlerts(model);
    expect(alerts.some((a) => a.id === 'meter:kv-writes:warning' && a.severity === 'warning' && a.percent != null && a.percent >= 80)).toBe(true);
    expect(alerts.some((a) => a.kind === 'incident' && a.severity === 'critical' && a.projectId === 'portfolio')).toBe(true);
    expect(alerts.some((a) => a.kind === 'incident' && a.projectName === 'Peek' && /KV writes/.test(a.title))).toBe(false);
    expect(alerts[0].severity).toBe('critical');
  });

  it('handles quiet-hours windows that wrap past midnight and project muting', () => {
    const prefs = { ...DEFAULT_ALERT_PREFS, quietHoursEnabled: true, quietStart: '22:00', quietEnd: '07:00', mutedProjects: ['portfolio'] };
    expect(isQuietHours(prefs, new Date(2026, 11, 15, 23, 30))).toBe(true);
    expect(isQuietHours(prefs, new Date(2026, 11, 16, 6, 59))).toBe(true);
    expect(isQuietHours(prefs, new Date(2026, 11, 16, 7, 0))).toBe(false);
    expect(isQuietHours(prefs, new Date(2026, 11, 16, 12, 0))).toBe(false);
    const { model } = demoModel();
    const alerts = collectSmartAlerts(model);
    const portfolioAlert = alerts.find((a) => a.kind === 'incident' && a.projectId === 'portfolio')!;
    const meterAlert = alerts.find((a) => a.kind === 'meter')!;
    expect(isAlertMutedDuringQuiet(portfolioAlert, prefs, new Date(2026, 11, 15, 23, 30))).toBe(true);
    expect(isAlertMutedDuringQuiet(portfolioAlert, prefs, new Date(2026, 11, 16, 12, 0))).toBe(false);
    expect(isAlertMutedDuringQuiet(meterAlert, prefs, new Date(2026, 11, 15, 23, 30))).toBe(false);
    expect(sanitizeAlertPrefs({ quietStart: '99:99', quietEnd: 'nope', mutedProjects: ['a', 'a', 5] })).toMatchObject({ quietStart: '22:00', quietEnd: '07:00', mutedProjects: ['a'] });
  });
});

describe('usage forecasts', () => {
  it('projects daily meters and estimates when the limit would be reached', () => {
    const { model } = demoModel();
    const kvWrites = model.latestMeters.find((m) => m.id === 'kv-writes')!;
    const f = forecastMeter(kvWrites);
    expect(f.available).toBe(true);
    expect(f.projected).toBeGreaterThan(0);
    expect(f.projectedPercent).not.toBeNull();
    expect(f.hitDate).not.toBeNull();
    expect(f.detail).toContain('Next day projects');
    expect(f.basis).toContain('Linear trend across 7 daily points');
  });

  it('projects monthly builds to month end and keeps unavailable meters honest', () => {
    const { model } = demoModel();
    const builds = model.latestMeters.find((m) => m.id === 'builds')!;
    const fb = forecastMeter(builds);
    expect(fb.available).toBe(true);
    expect(fb.projected).not.toBeNull();
    expect(fb.detail).toContain('month-end total');
    const d1 = model.latestMeters.find((m) => m.id === 'd1-storage')!;
    const fd = forecastMeter(d1);
    expect(fd.available).toBe(false);
    expect(fd.detail).toContain('point-in-time');
    const zero = model.latestMeters.find((m) => m.id === 'kv-deletes')!;
    expect(forecastMeter(zero).headline).toBe('No usage to project');
  });

  it('refuses to forecast an imported snapshot without limits', () => {
    const snap = snapshotFrom(minimalSnapshot());
    const imported = importModel(snap);
    const requests = imported.model.meters.find((m) => m.id === 'workers-requests')!;
    const f = forecastMeter(requests);
    expect(f.available).toBe(false);
    expect(f.detail.toLowerCase()).toContain('do not include limits');
  });
});

describe('reports', () => {
  it('builds a workspace Markdown report with summary, attention, usage and incidents', () => {
    const { model } = demoModel();
    const md = reportMarkdown(model, { generatedAt: NOW, sourceName: 'Demo data' });
    expect(md).toContain('# Pulse workspace report');
    expect(md).toContain('## Summary');
    expect(md).toContain('## Needs attention');
    expect(md).toContain('## Usage & limits (latest cycle)');
    expect(md).toContain('| Workers requests |');
    expect(md).toContain('## Open incidents');
    expect(md).toContain('93,630');
  });

  it('builds a project Markdown report scoped to that project', () => {
    const { model } = demoModel();
    const md = reportMarkdown(model, { projectId: 'portfolio', generatedAt: NOW });
    expect(md).toContain('# Pulse project report');
    expect(md).toContain('Portfolio');
    expect(md).toContain('## Resources');
    expect(md).toContain('portfolio-web');
    expect(md).toContain('## Recent deployments');
    expect(md).toContain('## Incidents');
    expect(md).not.toContain('## Usage & limits (latest cycle)');
    expect(reportFilename(model, { projectId: 'portfolio' }, 'md')).toBe('pulse-portfolio-report-2026-12-13.md');
  });

  it('builds CSV with a header, meter rows and proper escaping', () => {
    const { model } = demoModel();
    const csv = reportCsv(model, { generatedAt: NOW });
    expect(csv.startsWith('section,item,metric,value,unit,status')).toBe(true);
    expect(csv).toContain('meter,Workers requests,used,16120,requests,');
    expect(csv).toContain('project,Portfolio,health,Degraded');
    const pCsv = reportCsv(model, { projectId: 'portfolio', generatedAt: NOW });
    expect(pCsv).toContain('resource,portfolio-web,type,Worker');
    expect(reportFilename(model, {}, 'csv')).toBe('pulse-workspace-report-2026-12-13.csv');
  });
});

describe('named snapshot library', () => {
  const snapA = snapshotFrom(minimalSnapshot());
  const snapB = snapshotFrom({ ...minimalSnapshot(), scripts: ['peek-api'], w: [{ dimensions: { date: '2026-12-07', scriptName: 'peek-api' }, sum: { requests: 5, errors: 0 } }] });
  const itemA = { id: 'snap-a', name: 'Winter week', fileName: 'winter-week.json', importedAt: '2026-12-15T09:00:00.000Z', snapshot: snapA };
  const itemB = { id: 'snap-b', name: 'Launch week', fileName: null, importedAt: '2026-12-15T10:00:00.000Z', snapshot: snapB };

  it('round-trips a v2 snapshot library', () => {
    const lib = decodeSnapshotLibrary(JSON.parse(JSON.stringify(encodeSnapshotLibrary('snap-b', [itemA, itemB]))));
    expect(lib).not.toBeNull();
    expect(lib?.v).toBe(2);
    expect(lib?.activeId).toBe('snap-b');
    expect(lib?.items.map((x) => x.id)).toEqual(['snap-a', 'snap-b']);
    expect(lib?.items[1].snapshot.scripts).toEqual(['peek-api']);
  });

  it('falls back to demo when activeId is missing and skips malformed items', () => {
    const lib = decodeSnapshotLibrary({ v: 2, activeId: 'missing', items: [itemA, { ...itemB, id: 'BAD ID' }, { ...itemB, id: 'snap-c', snapshot: { start: 'nope' } }] });
    expect(lib?.activeId).toBeNull();
    expect(lib?.items.map((x) => x.id)).toEqual(['snap-a']);
    expect(decodeSnapshotLibrary({ v: 1, items: [] })).toBeNull();
    expect(decodeSnapshotLibrary(null)).toBeNull();
    expect(decodeSnapshotLibrary('nope')).toBeNull();
    expect(MAX_SAVED_SNAPSHOTS).toBe(20);
  });
});
