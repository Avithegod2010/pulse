import type {
  BindingDef,
  DeploymentDef,
  Health,
  IncidentDef,
  ProjectIcon,
  PulseSnapshot,
  ResourceEnv,
  ResourceType,
  SourceInfo,
  TopologyDef,
  WorkspaceMeta,
} from './types';
import {
  enumerateDays,
  fmtCompact,
  fmtInt,
  fmtIstDate,
  fmtIstDayMonth,
  fmtIstShort,
  fmtIstTime,
  fmtPercent,
  fmtPercent1,
  fmtRangeLabel,
  nextMonthStartAfter,
  nextUtcMidnightAfter,
  pluralize,
  slugify,
  utcDateOf,
} from './format';
import { PROJECT_BY_ID, PROJECT_CATALOG, projectIdForScript } from './projects';
import { sanitizeLogLines } from './sanitize';

/* -------------------------------------------------------------------------- */
/*  Model types                                                               */
/* -------------------------------------------------------------------------- */

export interface RangeSelection {
  startDate: string;
  endDate: string;
}

export interface ActivitySummary {
  series: number[];
  total: number | null;
  unit: string;
  state: 'ok' | 'verified-zero' | 'missing';
}

export interface ResourceRow {
  id: string;
  type: ResourceType;
  name: string;
  projectId: string | null;
  env: ResourceEnv;
  description: string;
  hostnames: string[];
  triggers: string[];
  runtime: string | null;
  activity: ActivitySummary;
  errorsInRange: number | null;
  errorState: 'ok' | 'verified-zero' | 'missing';
  lastActiveDate: string | null;
  sizeBytes: number | null;
  verifiedMeta: boolean;
}

export interface ProjectView {
  id: string;
  name: string;
  tagline: string;
  description: string;
  icon: ProjectIcon;
  color: string;
  stackLabel: string;
  unmapped: boolean;
  workers: ResourceRow[];
  kv: ResourceRow[];
  d1: ResourceRow[];
  requests: number;
  errors: number;
  errorRatePct: number;
  workersCount: number;
  activeWorkers: number;
  daily: number[];
  dailyErrors: number[];
  lastDeploy: DeploymentDef | null;
  openIncidents: number;
  health: Health;
  healthLabel: string;
  healthReason: string;
}

export type MeterState = 'ok' | 'warning' | 'critical' | 'missing' | 'partial' | 'verified-zero' | 'disabled';
export type MeterIcon = 'requests' | 'kv' | 'storage' | 'ai' | 'builds';

export interface MeterView {
  id: string;
  product: string;
  icon: MeterIcon;
  used: number | null;
  limit: number | null;
  remaining: number | null;
  percent: number | null;
  unit: string;
  unitPlural: string;
  periodKind: 'daily' | 'monthly' | 'total' | 'window' | 'status';
  periodLabel: string;
  resetAt: string | null;
  resetLabel: string;
  source: string;
  state: MeterState;
  stateLabel: string;
  note: string | null;
  trend: { date: string; value: number }[];
  trendAvailable: boolean;
  trendTotal: number | null;
  cycleDate: string | null;
  primary: boolean;
  stale: boolean;
}

export interface ExternalMeterView {
  name: string;
  unit: string;
  state: 'disabled';
  stateLabel: string;
}

export interface ExternalProviderView {
  id: string;
  name: string;
  description: string;
  state: 'disabled';
  stateLabel: string;
  meters: ExternalMeterView[];
  setup: string;
  coverageNote: string;
}

export type AlertKind = 'incident' | 'usage' | 'permission' | 'freshness';
export type AlertIcon = 'incident' | 'gauge' | 'key' | 'clock' | 'shield';

export interface AlertView {
  id: string;
  key: string;
  kind: AlertKind;
  severity: 'error' | 'warning' | 'info';
  icon: AlertIcon;
  title: string;
  subtitle: string;
  href: string;
  count: number;
}

export interface IncidentStat {
  id: string;
  icon: 'rate' | 'errors' | 'requests' | 'pops' | 'usage' | 'limit' | 'remaining' | 'percent' | 'clock';
  label: string;
  value: string;
  chip?: string;
  tone?: 'default' | 'danger' | 'warning' | 'success' | 'accent';
}

export interface IncidentView {
  id: string;
  projectId: string | null;
  projectName: string;
  projectColor: string;
  projectIcon: ProjectIcon;
  workerName: string | null;
  resourceName: string | null;
  resourceTypeLabel: string | null;
  kind: IncidentDef['kind'];
  severity: IncidentDef['severity'];
  status: IncidentDef['status'];
  title: string;
  summary: string;
  startedAt: string;
  lastSeenAt: string;
  resolvedAt: string | null;
  occurrences: number;
  exceptionGroups: IncidentDef['exceptionGroups'];
  timeline: IncidentDef['timeline'];
  log: { title: string; lines: string[]; sanitizedText: string } | null;
  checks: string[];
  stats: IncidentStat[];
  stateLabel: string;
  windowLabel: string | null;
  errorRateDelta: string | null;
  affectedRoute: string | null;
  meterId: string | null;
  sourceNote: string | null;
  derived: boolean;
  breadcrumb: string[];
  searchText: string;
}

export interface WorkspaceModel {
  window: { startIso: string; endIso: string; days: string[]; startDate: string; endDate: string };
  range: { startDate: string; endDate: string; days: string[]; label: string; isFullWindow: boolean };
  totals: {
    requests: number;
    errors: number;
    errorRatePct: number;
    workersCount: number;
    activeWorkers: number;
    kvOps: number;
    kvByAction: Record<string, { rows: number; total: number; daily: number[] }>;
    rangeRequestsDaily: number[];
    rangeErrorsDaily: number[];
    fullRequestsDaily: number[];
    fullErrorsDaily: number[];
    workerDaysWithRows: number;
    partialWorkerCoverage: boolean;
    /** Errors recorded on each Worker on the final day of the window ("last 24h" relative to the window). */
    windowEndWorkerErrors: Record<string, number>;
  };
  projects: ProjectView[];
  resources: ResourceRow[];
  resourceById: Record<string, ResourceRow>;
  bindings: BindingDef[];
  deployments: DeploymentDef[];
  topology: Record<string, TopologyDef>;
  alerts: AlertView[];
  incidents: IncidentView[];
  /** Meters anchored to the selected range end (used by the Overview quota panel). */
  meters: MeterView[];
  /** Meters anchored to the snapshot's latest day (used by the Usage screen and alerts). */
  latestMeters: MeterView[];
  externalProviders: ExternalProviderView[];
  meta: WorkspaceMeta | null;
  source: SourceInfo;
  derivedAt: string;
}

/* -------------------------------------------------------------------------- */
/*  Static descriptors                                                        */
/* -------------------------------------------------------------------------- */

export const OPTIONAL_PROVIDERS: ExternalProviderView[] = [
  {
    id: 'github',
    name: 'GitHub Actions',
    description: 'CI usage for connected repositories. Compute, artifacts and caches are tracked as separate meters.',
    state: 'disabled',
    stateLabel: 'Not connected',
    meters: [
      { name: 'Actions compute minutes', unit: 'minutes', state: 'disabled', stateLabel: 'Not connected' },
      { name: 'Artifacts storage', unit: 'GB-month', state: 'disabled', stateLabel: 'Not connected' },
      { name: 'Cache storage', unit: 'GB-month', state: 'disabled', stateLabel: 'Not connected' },
    ],
    setup: 'Add a server-side GitHub adapter with a read-only token that can read Actions billing usage. Compute minutes, artifacts storage and cache storage stay separate meters.',
    coverageNote: 'Optional · no data source configured',
  },
  {
    id: 'firecrawl',
    name: 'Firecrawl',
    description: 'Scraping credits for scripts that use Firecrawl.',
    state: 'disabled',
    stateLabel: 'Not connected',
    meters: [{ name: 'Credits', unit: 'credits', state: 'disabled', stateLabel: 'Not connected' }],
    setup: 'Add a server-side adapter that reads the Firecrawl team credit balance with a key stored as a Worker secret.',
    coverageNote: 'Optional · no data source configured',
  },
  {
    id: 'tavily',
    name: 'Tavily',
    description: 'Search API request allowance.',
    state: 'disabled',
    stateLabel: 'Not connected',
    meters: [{ name: 'API requests', unit: 'requests', state: 'disabled', stateLabel: 'Not connected' }],
    setup: 'Add a server-side adapter for Tavily usage with the API key stored as a Worker secret.',
    coverageNote: 'Optional · no data source configured',
  },
  {
    id: 'exa',
    name: 'Exa',
    description: 'Search requests for research tools.',
    state: 'disabled',
    stateLabel: 'Not connected',
    meters: [{ name: 'Search requests', unit: 'requests', state: 'disabled', stateLabel: 'Not connected' }],
    setup: 'Add a server-side adapter for Exa usage with the API key stored as a Worker secret.',
    coverageNote: 'Optional · no data source configured',
  },
  {
    id: 'supermemory',
    name: 'Supermemory',
    description: 'Memory operations for assistant projects.',
    state: 'disabled',
    stateLabel: 'Not connected',
    meters: [{ name: 'Memory operations', unit: 'operations', state: 'disabled', stateLabel: 'Not connected' }],
    setup: 'Add a server-side adapter for Supermemory usage with the API key stored as a Worker secret.',
    coverageNote: 'Optional · no data source configured',
  },
];

/* -------------------------------------------------------------------------- */
/*  Small helpers                                                             */
/* -------------------------------------------------------------------------- */

function sum(arr: number[]): number {
  return arr.reduce((a, b) => a + b, 0);
}

function isPlainObject(v: unknown): v is Record<string, unknown> {
  return typeof v === 'object' && v !== null && !Array.isArray(v);
}

function asString(v: unknown): string | null {
  return typeof v === 'string' && v.trim().length > 0 ? v.trim() : null;
}

function asNumber(v: unknown): number | null {
  return typeof v === 'number' && Number.isFinite(v) && v >= 0 ? v : null;
}

/** Resolve which project a Worker name belongs to (metadata first, then prefix map). */
export function resolveProjectId(name: string, meta: WorkspaceMeta | null): string | null {
  if (meta) {
    const def = meta.workers.find((w) => w.name === name);
    if (def) return def.projectId;
  }
  return projectIdForScript(name);
}

export function envLabel(env: ResourceEnv): string {
  return env === 'production' ? 'Production' : env === 'preview' ? 'Preview' : 'Unspecified';
}

export function healthLabelFor(health: Health): string {
  return health === 'healthy' ? 'Healthy' : health === 'warning' ? 'Warning' : health === 'degraded' ? 'Degraded' : 'Unmapped';
}

/* -------------------------------------------------------------------------- */
/*  Snapshot error entries → normalised incident inputs                       */
/* -------------------------------------------------------------------------- */

export interface NormalizedErrorEntry {
  scriptName: string | null;
  type: string;
  message: string;
  count: number;
  firstSeen: string | null;
  lastSeen: string | null;
  stack: string[] | null;
  raw: Record<string, unknown>;
}

export function extractErrorEntry(raw: Record<string, unknown>): NormalizedErrorEntry {
  const dims = isPlainObject(raw.dimensions) ? raw.dimensions : null;
  const scriptName = asString(raw.scriptName) ?? asString(raw.script) ?? asString(raw.worker) ?? (dims ? asString(dims.scriptName) : null);
  const type = asString(raw.name) ?? asString(raw.type) ?? asString(raw.errorType) ?? 'Error';
  const message =
    asString(raw.message) ?? asString(raw.error) ?? asString(raw.msg) ?? asString(raw.title) ?? 'Unrecognised error entry';
  const count = asNumber(raw.count) ?? asNumber(raw.occurrences) ?? asNumber(raw.total) ?? asNumber(raw.requests) ?? 1;
  const timeOf = (v: unknown): string | null => {
    const s = asString(v);
    if (!s) return null;
    const ms = Date.parse(s);
    return Number.isNaN(ms) ? null : new Date(ms).toISOString();
  };
  const lastSeen = timeOf(raw.lastSeen) ?? timeOf(raw.timestamp) ?? timeOf(raw.date) ?? timeOf(raw.time);
  const firstSeen = timeOf(raw.firstSeen) ?? lastSeen;
  const stackRaw = raw.stack ?? raw.stackTrace ?? raw.log ?? raw.lines;
  let stack: string[] | null = null;
  if (Array.isArray(stackRaw)) {
    const lines = stackRaw.filter((l): l is string => typeof l === 'string');
    if (lines.length > 0) stack = lines;
  } else if (typeof stackRaw === 'string' && stackRaw.trim()) {
    stack = stackRaw.split(/\r?\n/);
  }
  return { scriptName, type, message, count, firstSeen, lastSeen, stack, raw };
}

/* -------------------------------------------------------------------------- */
/*  Main derivation                                                           */
/* -------------------------------------------------------------------------- */

export interface DeriveInput {
  snapshot: PulseSnapshot;
  meta: WorkspaceMeta | null;
  source: SourceInfo;
  range: RangeSelection;
  now?: Date;
}

export function deriveWorkspace(input: DeriveInput): WorkspaceModel {
  const { snapshot, meta, source } = input;
  const now = input.now ?? new Date();

  /* ------------------------------ window/range ----------------------------- */
  const windowDays = enumerateDays(snapshot.start, snapshot.end);
  const windowStartDate = windowDays[0] ?? utcDateOf(snapshot.start);
  const windowEndDate = windowDays.at(-1) ?? utcDateOf(snapshot.end);
  let startDate = windowDays.includes(input.range.startDate) ? input.range.startDate : windowStartDate;
  let endDate = windowDays.includes(input.range.endDate) ? input.range.endDate : windowEndDate;
  if (startDate > endDate) {
    const tmp = startDate;
    startDate = windowEndDate < startDate ? windowStartDate : windowEndDate;
    endDate = tmp;
    if (startDate > endDate) {
      startDate = windowStartDate;
      endDate = windowEndDate;
    }
  }
  const rangeDays = windowDays.filter((d) => d >= startDate && d <= endDate);
  const fullIdx = new Map(windowDays.map((d, i) => [d, i]));
  const rangeStartIdx = fullIdx.get(rangeDays[0] ?? windowStartDate) ?? 0;
  const rangeEndIdx = fullIdx.get(rangeDays.at(-1) ?? windowEndDate) ?? windowDays.length - 1;

  /* --------------------------- worker aggregation -------------------------- */
  const workerMap = new Map<string, { requests: number[]; errors: number[]; rows: number[] }>();
  const ensureWorker = (name: string) => {
    let entry = workerMap.get(name);
    if (!entry) {
      entry = {
        requests: windowDays.map(() => 0),
        errors: windowDays.map(() => 0),
        rows: windowDays.map(() => 0),
      };
      workerMap.set(name, entry);
    }
    return entry;
  };
  for (const s of snapshot.scripts) ensureWorker(s);
  for (const row of snapshot.w) {
    const idx = fullIdx.get(row.dimensions.date);
    if (idx === undefined) continue; // out-of-window rows are excluded from metrics
    const entry = ensureWorker(row.dimensions.scriptName);
    entry.requests[idx] += row.sum.requests;
    entry.errors[idx] += row.sum.errors;
    entry.rows[idx] += 1;
  }
  if (meta) for (const w of meta.workers) ensureWorker(w.name);

  const workerNames = [...workerMap.keys()];

  /* ----------------------------- KV aggregation ---------------------------- */
  const kvActions = new Map<string, { daily: number[]; rows: number[] }>();
  const ensureAction = (action: string) => {
    let entry = kvActions.get(action);
    if (!entry) {
      entry = { daily: windowDays.map(() => 0), rows: windowDays.map(() => 0) };
      kvActions.set(action, entry);
    }
    return entry;
  };
  for (const row of snapshot.k) {
    const idx = fullIdx.get(row.dimensions.date);
    if (idx === undefined) continue;
    const action = row.dimensions.actionType.trim().toLowerCase();
    const entry = ensureAction(action);
    entry.daily[idx] += row.sum.requests;
    entry.rows[idx] += 1;
  }

  const fullRequestsDaily = windowDays.map((_, i) => sum(workerNames.map((n) => workerMap.get(n)!.requests[i])));
  const fullErrorsDaily = windowDays.map((_, i) => sum(workerNames.map((n) => workerMap.get(n)!.errors[i])));
  const rangeRequestsDaily = fullRequestsDaily.slice(rangeStartIdx, rangeEndIdx + 1);
  const rangeErrorsDaily = fullErrorsDaily.slice(rangeStartIdx, rangeEndIdx + 1);

  const totalsRequests = sum(rangeRequestsDaily);
  const totalsErrors = sum(rangeErrorsDaily);
  const kvByAction: WorkspaceModel['totals']['kvByAction'] = {};
  for (const [action, entry] of kvActions) {
    kvByAction[action] = { rows: sum(entry.rows), total: sum(entry.daily.slice(rangeStartIdx, rangeEndIdx + 1)), daily: entry.daily };
  }
  const kvOps = Object.values(kvByAction).reduce((a, b) => a + b.total, 0);

  const workerDaysWithRows = windowDays.filter((_, i) => workerNames.some((n) => workerMap.get(n)!.rows[i] > 0)).length;

  /* ------------------------------- resources ------------------------------- */
  const resources: ResourceRow[] = [];

  // Workers
  for (const name of workerNames) {
    const entry = workerMap.get(name)!;
    const def = meta?.workers.find((w) => w.name === name);
    const projectId = def ? def.projectId : projectIdForScript(name);
    const env: ResourceEnv = def?.env ?? 'unknown';
    const dailyFull = entry.requests;
    const hasAnyRows = entry.rows.some((r) => r > 0);
    const slice = dailyFull.slice(rangeStartIdx, rangeEndIdx + 1);
    const total = sum(slice);
    let lastActiveDate: string | null = null;
    rangeDays.forEach((d, i) => {
      if (slice[i] > 0) lastActiveDate = d;
    });
    const errorsInRange = sum(entry.errors.slice(rangeStartIdx, rangeEndIdx + 1));
    resources.push({
      id: 'worker:' + name,
      type: 'worker',
      name,
      projectId,
      env,
      description: def?.description ?? 'Worker script listed in the imported snapshot.',
      hostnames: def?.hostnames ?? [],
      triggers: def?.triggers ?? [],
      runtime: def?.runtime ?? null,
      activity: {
        series: slice,
        total,
        unit: 'requests',
        state: hasAnyRows ? (total === 0 ? 'verified-zero' : 'ok') : 'verified-zero',
      },
      errorsInRange,
      errorState: errorsInRange === 0 ? 'verified-zero' : 'ok',
      lastActiveDate,
      sizeBytes: null,
      verifiedMeta: Boolean(def),
    });
  }

  // KV namespaces & D1 databases (only when metadata is available)
  if (meta) {
    for (const def of meta.kv) {
      const seriesFull = meta.kvActivity[def.name];
      const slice = seriesFull ? seriesFull.slice(rangeStartIdx, rangeEndIdx + 1) : [];
      const total = seriesFull ? sum(slice) : null;
      let lastActiveDate: string | null = null;
      if (seriesFull) {
        rangeDays.forEach((d, i) => {
          if ((slice[i] ?? 0) > 0) lastActiveDate = d;
        });
      }
      resources.push({
        id: 'kv:' + def.name,
        type: 'kv',
        name: def.name,
        projectId: def.projectId,
        env: def.env,
        description: def.description,
        hostnames: [],
        triggers: [],
        runtime: null,
        activity: {
          series: slice,
          total,
          unit: 'ops',
          state: total === null ? 'missing' : total === 0 ? 'verified-zero' : 'ok',
        },
        errorsInRange: null,
        errorState: 'missing',
        lastActiveDate,
        sizeBytes: null,
        verifiedMeta: true,
      });
    }
    for (const def of meta.d1) {
      resources.push({
        id: 'd1:' + def.name,
        type: 'd1',
        name: def.name,
        projectId: def.projectId,
        env: def.env,
        description: def.description,
        hostnames: [],
        triggers: [],
        runtime: null,
        activity: { series: [], total: null, unit: 'ops', state: 'missing' },
        errorsInRange: null,
        errorState: 'missing',
        lastActiveDate: null,
        sizeBytes: def.sizeBytes,
        verifiedMeta: true,
      });
    }
  }

  const resourceById: Record<string, ResourceRow> = {};
  for (const r of resources) resourceById[r.id] = r;

  /* ----------------------------- project views ----------------------------- */
  const projectDefs = (meta ? meta.projects : PROJECT_CATALOG);
  const activeProjectIds = new Set<string>();
  let hasUnmapped = false;
  for (const r of resources) {
    if (r.projectId === null) hasUnmapped = true;
    else activeProjectIds.add(r.projectId);
  }
  const projectIds = projectDefs.filter((p) => activeProjectIds.has(p.id)).map((p) => p.id);
  if (hasUnmapped) projectIds.push('unmapped');

  const topology: Record<string, TopologyDef> = meta ? meta.topology : {};
  if (!meta) {
    // Build a minimal, clearly inferred topology for imported snapshots.
    for (const pid of projectIds) {
      if (pid === 'unmapped') continue;
      const workersInProject = resources.filter((r) => r.type === 'worker' && r.projectId === pid);
      if (workersInProject.length === 0) continue;
      topology[pid] = {
        columns: [
          [{ id: 'visitors', kind: 'visitors', label: 'Visitors', sublabel: 'web · HTTPS' }],
          workersInProject.map((w) => ({
            id: w.id,
            kind: 'worker' as const,
            refName: w.name,
            label: w.name,
            sublabel: 'Worker · inferred from snapshot',
          })),
        ],
        edges: workersInProject.map((w, i) => ({
          id: 'e-inferred-' + i,
          from: 'visitors',
          to: w.id,
          label: 'HTTPS',
          inferred: true,
        })),
      };
    }
  }

  const projects: ProjectView[] = projectIds.map((pid) => {
    const base = pid === 'unmapped' ? null : meta?.projects.find((p) => p.id === pid) ?? PROJECT_BY_ID[pid];
    const inProject = (r: ResourceRow) => (pid === 'unmapped' ? r.projectId === null : r.projectId === pid);
    const prWorkers = resources.filter((r) => r.type === 'worker' && inProject(r));
    const prKv = resources.filter((r) => r.type === 'kv' && inProject(r));
    const prD1 = resources.filter((r) => r.type === 'd1' && inProject(r));
    const prDeploys = meta ? meta.deployments.filter((d) => d.projectId === pid) : [];
    const sortedDeploys = [...prDeploys].sort((a, b) => Date.parse(b.deployedAt) - Date.parse(a.deployedAt));
    const lastDeploy = sortedDeploys.find((d) => d.env === 'production') ?? sortedDeploys[0] ?? null;

    const daily = rangeDays.map((_, i) => sum(prWorkers.map((w) => w.activity.series[i] ?? 0)));
    const dailyErrors = rangeDays.map((_, i) =>
      sum(
        prWorkers.map((w) => {
          const entry = workerMap.get(w.name);
          if (!entry) return 0;
          return entry.errors[rangeStartIdx + i] ?? 0;
        }),
      ),
    );
    const requests = sum(daily);
    const errors = sum(dailyErrors);
    const lastRangeIdx = rangeDays.length - 1;
    const activeWorkers = prWorkers.filter((w) => (w.activity.series[lastRangeIdx] ?? 0) > 0).length;

    const parts: string[] = [];
    if (prWorkers.length > 0) parts.push('Workers');
    if (prKv.length > 0) parts.push('KV');
    if (prD1.length > 0) parts.push('D1');
    if (meta && meta.bindings.some((b) => b.projectId === pid && b.type === 'assets')) parts.push('Assets');
    const stackLabel =
      pid === 'unmapped'
        ? 'Not linked to a project'
        : meta
          ? 'Cloudflare ' + parts.join(' + ')
          : `${prWorkers.length} ${pluralize(prWorkers.length, 'Worker')} · grouped by name`;

    return {
      id: pid,
      name: base?.name ?? 'Unmapped',
      tagline: base?.tagline ?? 'Resources without a project match',
      description: base?.description ?? 'Resources that could not be matched to a known project. They are preserved so nothing is hidden.',
      icon: base?.icon ?? 'layers',
      color: base?.color ?? '#8A8F98',
      stackLabel,
      unmapped: pid === 'unmapped',
      workers: prWorkers,
      kv: prKv,
      d1: prD1,
      requests,
      errors,
      errorRatePct: requests > 0 ? (errors / requests) * 100 : 0,
      workersCount: prWorkers.length,
      activeWorkers,
      daily,
      dailyErrors,
      lastDeploy,
      openIncidents: 0,
      health: 'healthy',
      healthLabel: 'Healthy',
      healthReason: '',
    };
  });

  /* ------------------------------- incidents ------------------------------- */
  const incidents: IncidentView[] = [];

  const statsForIncident = (def: IncidentDef): { stats: IncidentStat[]; delta: string | null } => {
    if (def.kind === 'usage') {
      const meter = meta ? buildMeters(snapshot, meta, source, windowDays, windowEndDate, now).find((m) => m.id === (def.meterId ?? '')) : null;
      const used = meter?.used ?? def.occurrences;
      const limit = meter?.limit ?? null;
      const remaining = meter?.remaining ?? null;
      const stats: IncidentStat[] = [
        { id: 'usage', icon: 'usage', label: 'Usage (cycle)', value: used != null ? fmtInt(used) : '—', tone: 'warning' },
        { id: 'limit', icon: 'limit', label: 'Limit', value: limit != null ? fmtInt(limit) : '—' },
        { id: 'remaining', icon: 'remaining', label: 'Remaining', value: remaining != null ? fmtInt(remaining) : '—' },
        { id: 'percent', icon: 'percent', label: 'Used', value: meter?.percent != null ? fmtPercent(meter.percent) : '—', tone: 'warning' },
      ];
      return { stats, delta: null };
    }
    const req = def.affectedRequests;
    const rate = req && req > 0 ? (def.occurrences / req) * 100 : null;
    let delta: string | null = null;
    if (rate != null && def.baselineRatePct != null) {
      const d = rate - def.baselineRatePct;
      delta = `${d >= 0 ? '↑' : '↓'} ${Math.abs(d).toFixed(1)} pp`;
    }
    const stats: IncidentStat[] = [
      {
        id: 'rate',
        icon: 'rate',
        label: 'Error rate',
        value: rate != null ? fmtPercent1(rate) : '—',
        tone: 'default',
      },
      { id: 'errors', icon: 'errors', label: 'Errors (window)', value: fmtCompact(def.occurrences), tone: 'danger' },
      { id: 'requests', icon: 'requests', label: 'Requests (window)', value: req != null ? fmtCompact(req) : '—' },
      {
        id: 'pops',
        icon: 'pops',
        label: 'Affected POPs',
        value: def.affectedPops != null ? String(def.affectedPops) : '—',
      },
    ];
    return { stats, delta };
  };

  if (meta) {
    for (const def of meta.incidents) {
      const base = def.projectId ? meta.projects.find((p) => p.id === def.projectId) ?? PROJECT_BY_ID[def.projectId] : null;
      const workerDef = def.workerName ? meta.workers.find((w) => w.name === def.workerName) : null;
      const { stats, delta } = statsForIncident(def);
      const log = def.log
        ? (() => {
            const lines = sanitizeLogLines(def.log.lines);
            return { title: def.log.title, lines, sanitizedText: lines.join('\n') };
          })()
        : null;
      const stateLabel = def.status === 'resolved' ? 'Resolved' : def.severity === 'error' ? 'Ongoing' : 'Warning';
      const resourceTypeLabel = def.kind === 'usage' ? 'KV namespace' : 'Worker';
      const breadcrumb = [
        base?.name ?? 'Unmapped',
        def.kind === 'usage' ? 'KV' : 'Workers',
        def.resourceName ?? def.workerName ?? 'Unknown resource',
      ];
      const windowLabel = def.kind === 'usage' ? null : `${fmtIstShort(def.startedAt)} – ${fmtIstTime(def.lastSeenAt)} IST`;
      const searchText = [def.title, def.summary, base?.name, def.workerName, def.resourceName, def.kind, stateLabel]
        .filter(Boolean)
        .join(' ')
        .toLowerCase();
      incidents.push({
        id: def.id,
        projectId: def.projectId,
        projectName: base?.name ?? 'Unmapped',
        projectColor: base?.color ?? '#8A8F98',
        projectIcon: base?.icon ?? 'layers',
        workerName: def.workerName,
        resourceName: def.resourceName,
        resourceTypeLabel,
        kind: def.kind,
        severity: def.severity,
        status: def.status,
        title: def.title,
        summary: def.summary,
        startedAt: def.startedAt,
        lastSeenAt: def.lastSeenAt,
        resolvedAt: def.resolvedAt,
        occurrences: def.occurrences,
        exceptionGroups: def.exceptionGroups,
        timeline: def.timeline,
        log,
        checks: def.checks,
        stats,
        stateLabel,
        windowLabel,
        errorRateDelta: delta,
        affectedRoute: def.affectedRoute,
        meterId: def.meterId ?? null,
        sourceNote: def.sourceNote ?? null,
        derived: false,
        breadcrumb,
        searchText,
      });
      void workerDef;
    }
  } else {
    // Derive incidents from snapshot.errors entries (honest: no invented timelines/logs).
    const groups = new Map<string, NormalizedErrorEntry[]>();
    snapshot.errors.forEach((raw, i) => {
      const entry = extractErrorEntry(raw);
      const key = [entry.scriptName ?? 'unknown', entry.type, entry.message].join('|');
      const list = groups.get(key) ?? [];
      list.push({ ...entry, raw: { ...raw, __index: i } });
      groups.set(key, list);
    });
    let gi = 0;
    for (const [key, entries] of groups) {
      gi += 1;
      const first = entries[0];
      const scriptName = first.scriptName;
      const projectId = scriptName ? resolveProjectId(scriptName, null) : null;
      const base = projectId ? PROJECT_BY_ID[projectId] : null;
      const occurrences = sum(entries.map((e) => e.count));
      const lastSeens = entries.map((e) => e.lastSeen).filter((v): v is string => Boolean(v)).sort();
      const firstSeens = entries.map((e) => e.firstSeen).filter((v): v is string => Boolean(v)).sort();
      const lastSeenAt = lastSeens.at(-1) ?? snapshot.end;
      const startedAt = firstSeens[0] ?? lastSeenAt;
      const stackLines = entries.flatMap((e) => e.stack ?? []);
      const log = stackLines.length > 0
        ? (() => {
            const lines = sanitizeLogLines(stackLines);
            return { title: 'Log excerpt (from snapshot error entry)', lines, sanitizedText: lines.join('\n') };
          })()
        : null;
      const resourceName = scriptName ?? 'Unmapped';
      const title = `${scriptName ?? 'Unmapped'} exception`;
      const summary = `${first.type}: ${first.message}${entries.length > 1 ? ` (and ${entries.length - 1} related entr${entries.length - 1 === 1 ? 'y' : 'ies'})` : ''}`;
      const stats: IncidentStat[] = [
        { id: 'errors', icon: 'errors', label: 'Occurrences', value: fmtCompact(occurrences), tone: 'danger' },
        { id: 'rate', icon: 'rate', label: 'Error rate', value: '—' },
        { id: 'requests', icon: 'requests', label: 'Affected requests', value: '—' },
        { id: 'pops', icon: 'pops', label: 'Affected POPs', value: '—' },
      ];
      incidents.push({
        id: 'imp-' + slugify(key) + '-' + gi,
        projectId,
        projectName: base?.name ?? 'Unmapped',
        projectColor: base?.color ?? '#8A8F98',
        projectIcon: base?.icon ?? 'layers',
        workerName: scriptName,
        resourceName,
        resourceTypeLabel: 'Worker',
        kind: 'exception',
        severity: 'error',
        status: 'open',
        title,
        summary,
        startedAt,
        lastSeenAt,
        resolvedAt: null,
        occurrences,
        exceptionGroups: [],
        timeline: null,
        log,
        checks: [
          'Compare the latest deployment for changes',
          'Inspect the error trend by route and POP once logs are connected',
          'Confirm the failing payload or input is handled safely',
        ],
        stats,
        stateLabel: 'Unresolved',
        windowLabel: null,
        errorRateDelta: null,
        affectedRoute: null,
        meterId: null,
        sourceNote: 'Derived from snapshot errors. Provider status, timeline and affected traffic are not included in snapshot imports.',
        derived: true,
        breadcrumb: [base?.name ?? 'Unmapped', 'Workers', resourceName],
        searchText: [title, summary, base?.name, scriptName, 'exception', 'unresolved'].filter(Boolean).join(' ').toLowerCase(),
      });
    }
  }

  // Sort: open errors first, then open warnings, then resolved; newest first within groups.
  incidents.sort((a, b) => {
    const rank = (i: IncidentView) => (i.status === 'open' ? (i.severity === 'error' ? 0 : 1) : 2);
    const r = rank(a) - rank(b);
    if (r !== 0) return r;
    return Date.parse(b.startedAt) - Date.parse(a.startedAt);
  });

  /* ------------------------- project health & counts ----------------------- */
  for (const project of projects) {
    if (project.id === 'unmapped') {
      project.health = 'unknown';
      project.healthLabel = 'Unmapped';
      project.healthReason = 'Not matched to a known project.';
      continue;
    }
    const openForProject = incidents.filter((i) => i.status === 'open' && (i.projectId === project.id || (i.projectId === null && project.workers.some((w) => w.name === i.workerName))));
    project.openIncidents = openForProject.length;
    const openError = openForProject.find((i) => i.severity === 'error');
    const openWarning = openForProject.find((i) => i.severity === 'warning');
    if (openError) {
      project.health = 'degraded';
      project.healthLabel = 'Degraded';
      project.healthReason = `${openError.title} is open`;
    } else if (openWarning) {
      project.health = 'warning';
      project.healthLabel = 'Warning';
      project.healthReason = `${openWarning.title} needs attention`;
    } else if (project.requests === 0 && project.errors === 0) {
      project.health = 'unknown';
      project.healthLabel = 'No activity';
      project.healthReason = 'No Worker requests in the selected range.';
    } else if (project.errorRatePct >= 2) {
      project.health = 'degraded';
      project.healthLabel = 'Degraded';
      project.healthReason = `Error rate ${fmtPercent1(project.errorRatePct)} in range`;
    } else if (project.errorRatePct >= 0.5) {
      project.health = 'warning';
      project.healthLabel = 'Warning';
      project.healthReason = `Error rate ${fmtPercent1(project.errorRatePct)} in range`;
    } else {
      project.health = 'healthy';
      project.healthLabel = 'Healthy';
      project.healthReason = project.errors === 0 ? 'No errors in range' : `Error rate ${fmtPercent1(project.errorRatePct)} in range`;
    }
  }

  /* -------------------------------- meters --------------------------------- */
  const meters = buildMeters(snapshot, meta, source, windowDays, endDate, now);
  const latestMeters = endDate === windowEndDate ? meters : buildMeters(snapshot, meta, source, windowDays, windowEndDate, now);

  /* -------------------------------- alerts --------------------------------- */
  const alerts: AlertView[] = [];
  const alertByKey = new Map<string, AlertView>();
  const pushAlert = (alert: AlertView) => {
    const existing = alertByKey.get(alert.key);
    if (existing) {
      existing.count += 1;
      const rank: Record<AlertView['severity'], number> = { info: 0, warning: 1, error: 2 };
      if (rank[alert.severity] > rank[existing.severity]) {
        existing.severity = alert.severity;
        existing.title = alert.title;
        existing.subtitle = alert.subtitle;
        existing.icon = alert.icon;
        existing.kind = alert.kind;
      }
      return;
    }
    alertByKey.set(alert.key, alert);
    alerts.push(alert);
  };

  for (const inc of incidents) {
    if (inc.status !== 'open') continue;
    if (inc.kind === 'usage') {
      const meterId = inc.meterId ?? 'kv-writes';
      const meter = latestMeters.find((m) => m.id === meterId);
      pushAlert({
        id: 'alert-' + inc.id,
        key: 'usage:' + meterId,
        kind: 'usage',
        severity: 'warning',
        icon: 'gauge',
        title: inc.title,
        subtitle: meter?.percent != null && meter.limit != null
          ? `${inc.projectName} · ${fmtCompact(meter.used ?? 0)} of ${fmtCompact(meter.limit)} ${meter.unit} (${fmtPercent(meter.percent)})`
          : inc.summary,
        href: `#/incidents?id=${inc.id}`,
        count: 1,
      });
      continue;
    }
    pushAlert({
      id: 'alert-' + inc.id,
      key: `incident:${inc.projectId ?? 'unmapped'}:${inc.kind}`,
      kind: 'incident',
      severity: inc.severity === 'error' ? 'error' : 'warning',
      icon: 'incident',
      title: `${inc.projectName} exception`,
      subtitle:
        inc.severity === 'error'
          ? `${fmtCompact(inc.occurrences)} ${pluralize(inc.occurrences, 'error')}${inc.affectedRoute ? ' on ' + inc.affectedRoute : ''}`
          : inc.title,
      href: `#/incidents?id=${inc.id}`,
      count: 1,
    });
  }

  // Usage-threshold alerts not already covered by an incident.
  for (const m of latestMeters) {
    if (m.state === 'critical' && m.percent == null) {
      pushAlert({
        id: 'alert-usage-' + m.id,
        key: 'usage:' + m.id,
        kind: 'usage',
        severity: 'error',
        icon: 'gauge',
        title: m.id === 'builds' ? 'Build minutes limit reached' : `${m.product} needs attention`,
        subtitle: 'Reported by the snapshot — exact minutes are not included',
        href: `#/usage?meter=${m.id}`,
        count: 1,
      });
      continue;
    }
    if (m.percent == null) continue;
    if (m.percent < 80) continue;
    if (alertByKey.has('usage:' + m.id)) continue;
    pushAlert({
      id: 'alert-usage-' + m.id,
      key: 'usage:' + m.id,
      kind: 'usage',
      severity: m.percent >= 100 ? 'error' : 'warning',
      icon: 'gauge',
      title: `${m.product} at ${fmtPercent(m.percent)}`,
      subtitle: `${fmtCompact(m.used ?? 0)} of ${fmtCompact(m.limit ?? 0)} ${m.unit} used this cycle`,
      href: `#/usage?meter=${m.id}`,
      count: 1,
    });
  }

  // Snapshot staleness alert.
  if (source.stale) {
    pushAlert({
      id: 'alert-stale',
      key: 'freshness:stale',
      kind: 'freshness',
      severity: 'warning',
      icon: 'clock',
      title: 'Snapshot is stale',
      subtitle: source.staleReason ?? 'The observation window ended more than 7 days ago.',
      href: '#/connections',
      count: 1,
    });
  }

  // Permission gap (billing is always missing: no billing source exists).
  const billingGap = source.gaps.find((g) => g.id === 'billing');
  if (billingGap) {
    pushAlert({
      id: 'alert-permission-billing',
      key: 'permission:billing',
      kind: 'permission',
      severity: 'info',
      icon: 'key',
      title: billingGap.title,
      subtitle: 'Plan and billing details are unavailable from this source',
      href: '#/connections?section=coverage',
      count: 1,
    });
  }

  const severityRank: Record<AlertView['severity'], number> = { error: 0, warning: 1, info: 2 };
  alerts.sort((a, b) => severityRank[a.severity] - severityRank[b.severity]);

  const activeWorkersOnRangeEnd = workerNames.filter((n) => workerMap.get(n)!.requests[rangeEndIdx] > 0).length;
  const windowEndWorkerErrors: Record<string, number> = {};
  for (const [name, entry] of workerMap) windowEndWorkerErrors[name] = entry.errors[windowDays.length - 1] ?? 0;

  return {
    window: { startIso: snapshot.start, endIso: snapshot.end, days: windowDays, startDate: windowStartDate, endDate: windowEndDate },
    range: {
      startDate: rangeDays[0] ?? windowStartDate,
      endDate: rangeDays.at(-1) ?? windowEndDate,
      days: rangeDays,
      label: fmtRangeLabel(rangeDays[0] ?? windowStartDate, rangeDays.at(-1) ?? windowEndDate),
      isFullWindow: rangeDays[0] === windowStartDate && rangeDays.at(-1) === windowEndDate,
    },
    totals: {
      requests: totalsRequests,
      errors: totalsErrors,
      errorRatePct: totalsRequests > 0 ? (totalsErrors / totalsRequests) * 100 : 0,
      workersCount: workerNames.length,
      activeWorkers: activeWorkersOnRangeEnd,
      kvOps,
      kvByAction,
      rangeRequestsDaily,
      rangeErrorsDaily,
      fullRequestsDaily,
      fullErrorsDaily,
      workerDaysWithRows,
      partialWorkerCoverage: windowDays.length > 0 && workerDaysWithRows < windowDays.length,
      windowEndWorkerErrors,
    },
    projects,
    resources,
    resourceById,
    bindings: meta ? meta.bindings : [],
    deployments: meta ? meta.deployments : [],
    topology,
    alerts,
    incidents,
    meters,
    latestMeters,
    externalProviders: OPTIONAL_PROVIDERS,
    meta,
    source,
    derivedAt: now.toISOString(),
  };
}

/* -------------------------------------------------------------------------- */
/*  Meter derivation                                                          */
/* -------------------------------------------------------------------------- */

export function meterStateForPercent(percent: number, used: number): MeterState {
  if (used === 0) return 'verified-zero';
  if (percent >= 100) return 'critical';
  if (percent >= 80) return 'warning';
  return 'ok';
}

export function meterStateLabel(state: MeterState, fallback: string): string {
  switch (state) {
    case 'ok':
      return 'Healthy';
    case 'warning':
      return 'Warning';
    case 'critical':
      return 'At limit';
    case 'verified-zero':
      return 'Verified zero';
    case 'missing':
      return fallback;
    case 'partial':
      return 'Partial data';
    case 'disabled':
      return 'Not connected';
    default:
      return fallback;
  }
}

function buildMeters(
  snapshot: PulseSnapshot,
  meta: WorkspaceMeta | null,
  source: SourceInfo,
  windowDays: string[],
  cycleDate: string,
  now: Date,
): MeterView[] {
  void now;
  const isDemo = source.mode === 'demo' && meta !== null;
  const cycleIdx = Math.max(0, windowDays.indexOf(cycleDate));

  // Worker and KV daily aggregates over the full window.
  const workerDaily = windowDays.map(() => 0);
  const workerDaysWithRows = new Set<number>();
  for (const row of snapshot.w) {
    const idx = windowDays.indexOf(row.dimensions.date);
    if (idx === -1) continue;
    workerDaily[idx] += row.sum.requests;
    workerDaysWithRows.add(idx);
  }
  const kvActions: Record<string, { daily: number[]; rows: number[] }> = {};
  const ensure = (action: string) => {
    if (!kvActions[action]) kvActions[action] = { daily: windowDays.map(() => 0), rows: windowDays.map(() => 0) };
    return kvActions[action];
  };
  for (const row of snapshot.k) {
    const idx = windowDays.indexOf(row.dimensions.date);
    if (idx === -1) continue;
    const a = ensure(row.dimensions.actionType.trim().toLowerCase());
    a.daily[idx] += row.sum.requests;
    a.rows[idx] += 1;
  }

  const partial = workerDaysWithRows.size > 0 && workerDaysWithRows.size < windowDays.length;
  const resetDaily = nextUtcMidnightAfter(cycleDate);
  const resetDailyLabel = `${fmtIstDayMonth(resetDaily)}, ${fmtIstTime(resetDaily)} IST`;
  const resetMonthly = isDemo ? meta!.limits.buildMinutesResetAt : nextMonthStartAfter(cycleDate);
  const resetMonthlyLabel = `${fmtIstDayMonth(resetMonthly)}, ${fmtIstTime(resetMonthly)} IST`;
  const modeWord = isDemo ? 'Demo snapshot' : 'Snapshot import';
  const meters: MeterView[] = [];

  /* ----------------------------- Workers requests -------------------------- */
  {
    const trend = windowDays.map((date, i) => ({ date, value: workerDaily[i] }));
    const windowTotal = sum(workerDaily);
    if (isDemo) {
      const limit = meta!.limits.workersRequestsDaily;
      const used = workerDaily[cycleIdx] ?? 0;
      const percent = (used / limit) * 100;
      const state = meterStateForPercent(percent, used);
      meters.push({
        id: 'workers-requests',
        product: 'Workers requests',
        icon: 'requests',
        used,
        limit,
        remaining: Math.max(0, limit - used),
        percent,
        unit: 'requests',
        unitPlural: 'requests',
        periodKind: 'daily',
        periodLabel: 'Daily · resets 00:00 UTC',
        resetAt: resetDaily,
        resetLabel: resetDailyLabel,
        source: 'Demo snapshot w rows · workersInvocationsAdaptive shape',
        state,
        stateLabel: meterStateLabel(state, 'Healthy'),
        note: 'Daily cycle anchored to the last day of the selected range.',
        trend,
        trendAvailable: true,
        trendTotal: windowTotal,
        cycleDate,
        primary: true,
        stale: source.stale,
      });
    } else {
      const state: MeterState = snapshot.w.length === 0 ? 'missing' : partial ? 'partial' : windowTotal === 0 ? 'verified-zero' : 'missing';
      const stateLabel =
        snapshot.w.length === 0
          ? 'Not in snapshot'
          : partial
            ? `Partial · ${workerDaysWithRows.size} of ${windowDays.length} days`
            : windowTotal === 0
              ? 'Verified zero'
              : 'Limit unavailable';
      meters.push({
        id: 'workers-requests',
        product: 'Workers requests',
        icon: 'requests',
        used: snapshot.w.length === 0 ? null : windowTotal,
        limit: null,
        remaining: null,
        percent: null,
        unit: 'requests',
        unitPlural: 'requests',
        periodKind: 'window',
        periodLabel: `Snapshot window · ${windowDays.length} UTC days`,
        resetAt: null,
        resetLabel: 'Not provided',
        source: `${modeWord} w rows · sum.requests`,
        state,
        stateLabel,
        note: partial ? 'Some days in the window have no Worker rows, so this total is partial.' : 'Plan limits are not included in snapshot files.',
        trend,
        trendAvailable: snapshot.w.length > 0,
        trendTotal: snapshot.w.length === 0 ? null : windowTotal,
        cycleDate: null,
        primary: true,
        stale: source.stale,
      });
    }
  }

  /* -------------------------------- KV actions ----------------------------- */
  const kvDefs: { action: string; id: string; product: string; limitKey: keyof WorkspaceMeta['limits'] | null }[] = [
    { action: 'read', id: 'kv-reads', product: 'KV reads', limitKey: 'kvReadsDaily' },
    { action: 'write', id: 'kv-writes', product: 'KV writes', limitKey: 'kvWritesDaily' },
    { action: 'list', id: 'kv-lists', product: 'KV lists', limitKey: 'kvListsDaily' },
    { action: 'delete', id: 'kv-deletes', product: 'KV deletes', limitKey: 'kvDeletesDaily' },
  ];
  for (const def of kvDefs) {
    const entry = kvActions[def.action];
    const daily = entry?.daily ?? windowDays.map(() => 0);
    const rowsInWindow = entry ? sum(entry.rows) : 0;
    const trend = windowDays.map((date, i) => ({ date, value: daily[i] }));
    const windowTotal = sum(daily);
    if (isDemo) {
      const limit = Number(meta!.limits[def.limitKey!]);
      const used = daily[cycleIdx] ?? 0;
      const percent = (used / limit) * 100;
      const state = meterStateForPercent(percent, used);
      meters.push({
        id: def.id,
        product: def.product,
        icon: 'kv',
        used,
        limit,
        remaining: Math.max(0, limit - used),
        percent,
        unit: 'operations',
        unitPlural: 'operations',
        periodKind: 'daily',
        periodLabel: 'Daily · resets 00:00 UTC',
        resetAt: resetDaily,
        resetLabel: resetDailyLabel,
        source: 'Demo snapshot k rows · kvOperationsAdaptiveGroups shape',
        state,
        stateLabel: meterStateLabel(state, 'Healthy'),
        note: def.action === 'delete' && windowTotal === 0 ? 'Delete rows are present for every day and all equal 0 — verified zero, not missing data.' : 'Account-level KV operations by action type. Namespace attribution is limited to demo fixture activity.',
        trend,
        trendAvailable: true,
        trendTotal: windowTotal,
        cycleDate,
        primary: def.action === 'write',
        stale: source.stale,
      });
    } else if (rowsInWindow > 0) {
      const state: MeterState = windowTotal === 0 ? 'verified-zero' : 'missing';
      meters.push({
        id: def.id,
        product: def.product,
        icon: 'kv',
        used: windowTotal,
        limit: null,
        remaining: null,
        percent: null,
        unit: 'operations',
        unitPlural: 'operations',
        periodKind: 'window',
        periodLabel: `Snapshot window · ${windowDays.length} UTC days`,
        resetAt: null,
        resetLabel: 'Not provided',
        source: `${modeWord} k rows · actionType "${def.action}"`,
        state,
        stateLabel: windowTotal === 0 ? 'Verified zero' : 'Limit unavailable',
        note: windowTotal === 0 ? 'Rows exist for this action and all equal 0 — verified zero.' : 'Plan limits are not included in snapshot files.',
        trend,
        trendAvailable: true,
        trendTotal: windowTotal,
        cycleDate: null,
        primary: def.action === 'write',
        stale: source.stale,
      });
    } else {
      meters.push({
        id: def.id,
        product: def.product,
        icon: 'kv',
        used: null,
        limit: null,
        remaining: null,
        percent: null,
        unit: 'operations',
        unitPlural: 'operations',
        periodKind: 'window',
        periodLabel: 'Snapshot window',
        resetAt: null,
        resetLabel: 'Not provided',
        source: `${modeWord} k rows · actionType "${def.action}"`,
        state: 'missing',
        stateLabel: 'Not in snapshot',
        note: `No "${def.action}" rows were found in this snapshot.`,
        trend,
        trendAvailable: false,
        trendTotal: null,
        cycleDate: null,
        primary: def.action === 'write',
        stale: source.stale,
      });
    }
  }

  /* ------------------------------- D1 storage ------------------------------ */
  if (isDemo) {
    const limit = meta!.limits.d1TotalBytes;
    const usedBytes = sum(meta!.d1.map((d) => d.sizeBytes ?? 0));
    const limitGb = limit / 1024 ** 3;
    const usedGb = usedBytes / 1024 ** 3;
    const percent = (usedGb / limitGb) * 100;
    const state = meterStateForPercent(percent, usedGb);
    meters.push({
      id: 'd1-storage',
      product: 'D1 storage',
      icon: 'storage',
      used: usedGb,
      limit: limitGb,
      remaining: Math.max(0, limitGb - usedGb),
      percent,
      unit: 'GB',
      unitPlural: 'GB',
      periodKind: 'total',
      periodLabel: 'Total stored',
      resetAt: null,
      resetLabel: 'No scheduled reset',
      source: 'Demo fixture · sum of D1 database sizes',
      state,
      stateLabel: meterStateLabel(state, 'Healthy'),
      note: 'Point-in-time total across the five demo databases. No daily history exists for storage.',
      trend: [],
      trendAvailable: false,
      trendTotal: usedGb,
      cycleDate: null,
      primary: true,
      stale: source.stale,
    });
  } else {
    meters.push({
      id: 'd1-storage',
      product: 'D1 storage',
      icon: 'storage',
      used: null,
      limit: null,
      remaining: null,
      percent: null,
      unit: 'GB',
      unitPlural: 'GB',
      periodKind: 'total',
      periodLabel: 'Storage total',
      resetAt: null,
      resetLabel: 'Not provided',
      source: 'Not available in snapshot files',
      state: 'missing',
      stateLabel: 'Not in snapshot',
      note: 'D1 database sizes require a D1 read adapter or the demo fixture.',
      trend: [],
      trendAvailable: false,
      trendTotal: null,
      cycleDate: null,
      primary: true,
      stale: source.stale,
    });
  }

  /* ------------------------------ Workers AI ------------------------------- */
  if (isDemo) {
    const limit = meta!.limits.aiNeuronsDaily;
    const daily = windowDays.map((_, i) => meta!.aiNeuronsDaily[i] ?? 0);
    const used = daily[cycleIdx] ?? 0;
    const percent = (used / limit) * 100;
    const state = meterStateForPercent(percent, used);
    meters.push({
      id: 'workers-ai',
      product: 'Workers AI',
      icon: 'ai',
      used,
      limit,
      remaining: Math.max(0, limit - used),
      percent,
      unit: 'Neurons',
      unitPlural: 'Neurons',
      periodKind: 'daily',
      periodLabel: 'Daily · resets 00:00 UTC',
      resetAt: resetDaily,
      resetLabel: resetDailyLabel,
      source: 'Demo fixture · Neural network usage',
      state,
      stateLabel: meterStateLabel(state, 'Healthy'),        note: 'Tracked separately from Worker requests.',
        trend: windowDays.map((date, i) => ({ date, value: daily[i] })),
        trendAvailable: true,
        trendTotal: sum(daily),
        cycleDate,
        primary: true,
        stale: source.stale,
      });
    } else {
      meters.push({
        id: 'workers-ai',
        product: 'Workers AI',
        icon: 'ai',
        used: null,
        limit: null,
        remaining: null,
        percent: null,
        unit: 'Neurons',
        unitPlural: 'Neurons',
        periodKind: 'daily',
        periodLabel: 'Daily · resets 00:00 UTC',
        resetAt: null,
        resetLabel: 'Not provided',
        source: 'Not available in snapshot files',
        state: 'missing',
        stateLabel: 'Not in snapshot',
        note: 'Workers AI usage requires a live account adapter.',
        trend: [],
        trendAvailable: false,
        trendTotal: null,
        cycleDate: null,
        primary: true,
        stale: source.stale,
      });
    }

    /* ------------------------------- Builds -------------------------------- */
    if (isDemo) {
      const limit = meta!.limits.buildsMonthlyMinutes;
      const used = meta!.limits.buildMinutesUsed;
      const percent = (used / limit) * 100;
      const state = meterStateForPercent(percent, used);
      const daily = windowDays.map((_, i) => meta!.buildMinutesTrend[i] ?? 0);
      meters.push({
        id: 'builds',
        product: 'Builds',
        icon: 'builds',
        used,
        limit,
        remaining: Math.max(0, limit - used),
        percent,
        unit: 'build minutes',
        unitPlural: 'build minutes',
        periodKind: 'monthly',
        periodLabel: 'Monthly · 1st 00:00 UTC',
        resetAt: resetMonthly,
        resetLabel: resetMonthlyLabel,
        source: 'Demo fixture · Workers Builds minutes',
        state,
        stateLabel: meterStateLabel(state, 'Healthy'),
        note: 'Monthly allowance. Snapshot exports only carry the limit-reached flag, not exact minutes.',
        trend: windowDays.map((date, i) => ({ date, value: daily[i] })),
        trendAvailable: true,
        trendTotal: sum(daily),
        cycleDate,
        primary: false,
        stale: source.stale,
      });
    } else {
      const reached = snapshot.build.has_reached_build_minutes_limit;
      let resetAt: string | null = null;
      if (typeof snapshot.build.build_minutes_refresh_on === 'string') {
        const raw = snapshot.build.build_minutes_refresh_on;
        const parsed = Date.parse(/^\d{4}-\d{2}-\d{2}$/.test(raw) ? raw + 'T00:00:00.000Z' : raw);
        if (!Number.isNaN(parsed)) resetAt = new Date(parsed).toISOString();
      }
      const resetLabel = resetAt ? `${fmtIstDayMonth(resetAt)}, ${fmtIstTime(resetAt)} IST` : 'Not provided';
      meters.push({
        id: 'builds',
        product: 'Builds',
        icon: 'builds',
        used: null,
        limit: null,
        remaining: null,
        percent: null,
        unit: 'build minutes',
        unitPlural: 'build minutes',
        periodKind: 'status',
        periodLabel: 'Status flag only',
        resetAt,
        resetLabel,
        source: 'Snapshot · build.has_reached_build_minutes_limit',
        state: reached ? 'critical' : resetAt ? 'ok' : 'partial',
        stateLabel: reached
          ? 'Build minutes limit reached'
          : resetAt
            ? 'Limit not reached'
            : 'Limit not reached · refresh date not provided',
        note: reached
          ? 'The snapshot reports that the build minutes limit has been reached. Exact minutes are not included.'
          : 'The snapshot reports the limit has not been reached. Exact minutes are not included in snapshot files.',
        trend: [],
        trendAvailable: false,
        trendTotal: null,
        cycleDate: null,
        primary: false,
        stale: source.stale,
      });
    }

    return meters;
  }

  /** Group daily/monthly meters by their reset timestamp for the reset schedule card. */
  export function groupResets(meters: MeterView[]): { resetAt: string; meters: MeterView[] }[] {
    const map = new Map<string, MeterView[]>();
    for (const m of meters) {
      if (!m.resetAt) continue;
      const list = map.get(m.resetAt) ?? [];
      list.push(m);
      map.set(m.resetAt, list);
    }
    return [...map.entries()]
      .sort((a, b) => Date.parse(a[0]) - Date.parse(b[0]))
      .map(([resetAt, list]) => ({ resetAt, meters: list }));
  }

  export function formatResetSummary(resetAt: string | null): string {
    if (!resetAt) return 'No scheduled reset';
    return `${fmtIstDate(resetAt)} · ${fmtIstTime(resetAt)} IST`;
  }
