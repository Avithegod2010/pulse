import type {
  BindingDef,
  DeploymentDef,
  IncidentDef,
  KvRow,
  ProjectMeta,
  PulseSnapshot,
  TimelineDef,
  TopologyDef,
  WorkerRow,
  WorkspaceMeta,
} from './types';
import { PROJECT_CATALOG } from './projects';
import { fmtIstDayMonth, fmtIstTime, fmtIstWeekdayLong } from './format';

/* -------------------------------------------------------------------------- */
/*  Demo window — one deterministic synthetic seven-day example (UTC days)    */
/* -------------------------------------------------------------------------- */

export const DEMO_WINDOW = {
  start: '2026-12-07T00:00:00.000Z',
  end: '2026-12-13T23:59:59.999Z',
} as const;

export const DEMO_DAYS = [
  '2026-12-07',
  '2026-12-08',
  '2026-12-09',
  '2026-12-10',
  '2026-12-11',
  '2026-12-12',
  '2026-12-13',
];

/** Last successful demo sync: Dec 14, 2026, 09:05 IST (03:35 UTC). */
export const DEMO_LAST_SYNC = '2026-12-14T03:35:00.000Z';

export const DEMO_SYNC_LABEL = 'Demo snapshot · synthetic window Dec 7 – 13, 2026 (UTC)';

const MB = 1024 * 1024;
const GB = 1024 * MB;

/* -------------------------------------------------------------------------- */
/*  Deterministic helpers                                                     */
/* -------------------------------------------------------------------------- */

/** Split an integer total across weights using the largest-remainder method. */
export function splitByWeights(total: number, weights: number[]): number[] {
  const sumW = weights.reduce((a, b) => a + b, 0);
  if (sumW <= 0 || weights.length === 0) return weights.map(() => 0);
  const raw = weights.map((w) => (total * w) / sumW);
  const out = raw.map((v) => Math.floor(v));
  let rem = total - out.reduce((a, b) => a + b, 0);
  const order = raw
    .map((v, i) => ({ i, frac: v - Math.floor(v) }))
    .sort((a, b) => b.frac - a.frac || a.i - b.i);
  let k = 0;
  while (rem > 0 && order.length > 0) {
    out[order[k % order.length].i] += 1;
    rem -= 1;
    k += 1;
  }
  return out;
}

/** Build a per-minute timeline whose bucket counts sum exactly to the total. */
export function buildTimeline(
  total: number,
  buckets: number,
  startIso: string,
  stepMinutes: number,
  pattern: number[],
): TimelineDef['points'] {
  const weights = Array.from({ length: buckets }, (_, i) => pattern[i % pattern.length] || 0.0001);
  const counts = splitByWeights(total, weights);
  const startMs = Date.parse(startIso);
  return counts.map((count, i) => ({
    t: new Date(startMs + i * stepMinutes * 60000).toISOString(),
    count,
  }));
}

/* -------------------------------------------------------------------------- */
/*  Snapshot rows                                                             */
/* -------------------------------------------------------------------------- */

interface ProjectPlan {
  id: string;
  daily: number[];
  workers: { name: string; weight: number; primary?: boolean }[];
}

const PROJECT_PLANS: ProjectPlan[] = [
  {
    id: 'portfolio',
    daily: [1250, 1500, 8600, 1820, 3960, 2260, 4400],
    workers: [
      { name: 'portfolio-web', weight: 0.38, primary: true },
      { name: 'portfolio-api', weight: 0.34 },
      { name: 'portfolio-og', weight: 0.2 },
      { name: 'portfolio-cron', weight: 0.08 },
    ],
  },
  {
    id: 'peek',
    daily: [1100, 1320, 12400, 1540, 4600, 1890, 5550],
    workers: [
      { name: 'peek-render', weight: 0.5, primary: true },
      { name: 'peek-api', weight: 0.36 },
      { name: 'peek-petal-preview', weight: 0.14 },
    ],
  },
  {
    id: 'flagmaster',
    daily: [1020, 1200, 11100, 1570, 5200, 2040, 3700],
    workers: [
      { name: 'flagmaster-web', weight: 0.36, primary: true },
      { name: 'flagmaster-edge', weight: 0.26 },
      { name: 'flagmaster-api', weight: 0.18 },
      { name: 'flagmaster-events', weight: 0.13 },
      { name: 'flagmaster-stream', weight: 0.07 },
    ],
  },
  {
    id: 'mcp-atlas',
    daily: [840, 1040, 5380, 1210, 3470, 1200, 2470],
    workers: [
      { name: 'mcp-atlas-web', weight: 0.58, primary: true },
      { name: 'mcp-atlas-api', weight: 0.27 },
      { name: 'mcp-atlas-indexer', weight: 0.15 },
    ],
  },
];

/** Errors attached to specific worker rows: Peek timeout (Dec 11) and Portfolio exception (Dec 13). */
const WORKER_ERRORS: Record<string, number[]> = {
  'peek-render': [0, 0, 0, 0, 68, 0, 0],
  'portfolio-web': [0, 0, 0, 0, 0, 0, 37],
};

export const DEMO_KV_DAILY = {
  read: [21400, 24800, 88400, 28900, 51200, 33400, 42300],
  write: [430, 510, 640, 560, 740, 610, 820],
  list: [310, 360, 720, 380, 590, 420, 640],
  delete: [0, 0, 0, 0, 0, 0, 0],
};

export const DEMO_AI_NEURONS_DAILY = [1840, 2110, 3620, 2280, 3180, 2410, 2740];
export const DEMO_BUILD_MINUTES_DAILY = [18, 24, 41, 12, 22, 9, 16];

function buildWorkerRows(): WorkerRow[] {
  const rows: WorkerRow[] = [];
  for (const plan of PROJECT_PLANS) {
    const lastDay = plan.daily.length - 1;
    plan.daily.forEach((dayTotal, dayIdx) => {
      const weights = plan.workers.map((w) => (dayIdx === lastDay ? (w.primary ? 1 : 0) : w.weight));
      const counts = splitByWeights(dayTotal, weights);
      plan.workers.forEach((w, wi) => {
        const errors = WORKER_ERRORS[w.name]?.[dayIdx] ?? 0;
        rows.push({
          dimensions: { date: DEMO_DAYS[dayIdx], scriptName: w.name },
          sum: { requests: counts[wi], errors },
        });
      });
    });
  }
  return rows;
}

function buildKvRows(): KvRow[] {
  const rows: KvRow[] = [];
  (['read', 'write', 'list', 'delete'] as const).forEach((action) => {
    DEMO_KV_DAILY[action].forEach((value, i) => {
      rows.push({
        dimensions: { date: DEMO_DAYS[i], actionType: action },
        sum: { requests: value },
      });
    });
  });
  return rows;
}

export const DEMO_SCRIPTS: string[] = PROJECT_PLANS.flatMap((p) => p.workers.map((w) => w.name));

export const DEMO_ERRORS: Record<string, unknown>[] = [
  {
    scriptName: 'portfolio-web',
    name: 'TypeError',
    message: "Cannot read properties of undefined (reading 'id')",
    count: 29,
    firstSeen: '2026-12-13T16:47:12.000Z',
    lastSeen: '2026-12-13T17:31:48.000Z',
  },
  {
    scriptName: 'portfolio-web',
    name: 'TypeError',
    message: "Cannot read properties of null (reading 'slug')",
    count: 5,
    firstSeen: '2026-12-13T16:49:03.000Z',
    lastSeen: '2026-12-13T17:12:26.000Z',
  },
  {
    scriptName: 'portfolio-web',
    name: 'Error',
    message: 'Share link payload missing required field',
    count: 3,
    firstSeen: '2026-12-13T16:52:40.000Z',
    lastSeen: '2026-12-13T17:04:18.000Z',
  },
  {
    scriptName: 'peek-render',
    name: 'Error',
    message: 'Upstream request timed out after 10000ms',
    count: 54,
    firstSeen: '2026-12-11T08:42:10.000Z',
    lastSeen: '2026-12-11T09:01:52.000Z',
  },
  {
    scriptName: 'peek-render',
    name: 'TimeoutError',
    message: 'Screenshot capture exceeded render budget',
    count: 14,
    firstSeen: '2026-12-11T08:47:30.000Z',
    lastSeen: '2026-12-11T09:03:05.000Z',
  },
];

let cachedSnapshot: PulseSnapshot | null = null;

/** Build (once) the synthetic demo snapshot in the Pulse wire format. */
export function buildDemoSnapshot(): PulseSnapshot {
  if (cachedSnapshot) return cachedSnapshot;
  cachedSnapshot = {
    start: DEMO_WINDOW.start,
    end: DEMO_WINDOW.end,
    scripts: [...DEMO_SCRIPTS],
    build: {
      has_reached_build_minutes_limit: false,
      build_minutes_refresh_on: '2027-01-01T00:00:00.000Z',
    },
    w: buildWorkerRows(),
    k: buildKvRows(),
    errors: DEMO_ERRORS.map((e) => ({ ...e })),
  };
  return cachedSnapshot;
}

/* -------------------------------------------------------------------------- */
/*  Demo workspace metadata (topology, deployments, incidents, assumptions)   */
/* -------------------------------------------------------------------------- */

const projects: ProjectMeta[] = PROJECT_CATALOG.map((p) => ({ ...p, prefixes: [...p.prefixes] }));

const workers: WorkspaceMeta['workers'] = [
  { name: 'portfolio-web', projectId: 'portfolio', env: 'production', description: 'Public site and edge router for the portfolio.', hostnames: ['portfolio.pulse-demo.example'], triggers: [], runtime: 'Cloudflare Workers runtime' },
  { name: 'portfolio-api', projectId: 'portfolio', env: 'production', description: 'Content API for posts, projects and contact submissions.', hostnames: ['api.portfolio.pulse-demo.example'], triggers: [], runtime: 'Cloudflare Workers runtime' },
  { name: 'portfolio-og', projectId: 'portfolio', env: 'production', description: 'Open Graph image generator called for share cards.', hostnames: [], triggers: [], runtime: 'Cloudflare Workers runtime' },
  { name: 'portfolio-cron', projectId: 'portfolio', env: 'production', description: 'Scheduled cache warmer and weekly digest job.', hostnames: [], triggers: ['cron 0 1 * * *'], runtime: 'Cloudflare Workers runtime' },
  { name: 'peek-render', projectId: 'peek', env: 'production', description: 'Edge renderer that captures page previews and screenshots.', hostnames: ['peek.pulse-demo.example'], triggers: [], runtime: 'Cloudflare Workers runtime' },
  { name: 'peek-api', projectId: 'peek', env: 'production', description: 'Preview API and storage gateway behind the renderer.', hostnames: ['api.peek.pulse-demo.example'], triggers: [], runtime: 'Cloudflare Workers runtime' },
  { name: 'peek-petal-preview', projectId: 'peek', env: 'preview', description: 'Preview worker for the Petal theme redesign.', hostnames: ['petal-preview.peek.pulse-demo.example'], triggers: [], runtime: 'Cloudflare Workers runtime' },
  { name: 'flagmaster-web', projectId: 'flagmaster', env: 'production', description: 'Dashboard for managing feature flags and environments.', hostnames: ['flags.pulse-demo.example'], triggers: [], runtime: 'Cloudflare Workers runtime' },
  { name: 'flagmaster-edge', projectId: 'flagmaster', env: 'production', description: 'Flag evaluation handler at the edge.', hostnames: ['eval.flags.pulse-demo.example'], triggers: [], runtime: 'Cloudflare Workers runtime' },
  { name: 'flagmaster-api', projectId: 'flagmaster', env: 'production', description: 'Flag management API and audit writer.', hostnames: [], triggers: [], runtime: 'Cloudflare Workers runtime' },
  { name: 'flagmaster-events', projectId: 'flagmaster', env: 'production', description: 'Publishes flag change events to connected clients.', hostnames: [], triggers: [], runtime: 'Cloudflare Workers runtime' },
  { name: 'flagmaster-stream', projectId: 'flagmaster', env: 'production', description: 'Consumes usage telemetry and rolls up evaluation counts.', hostnames: [], triggers: ['queue flagmaster-telemetry'], runtime: 'Cloudflare Workers runtime' },
  { name: 'mcp-atlas-web', projectId: 'mcp-atlas', env: 'production', description: 'Public directory of MCP servers and tools.', hostnames: ['atlas.pulse-demo.example'], triggers: [], runtime: 'Cloudflare Workers runtime' },
  { name: 'mcp-atlas-api', projectId: 'mcp-atlas', env: 'production', description: 'Registry search and metadata API.', hostnames: ['api.atlas.pulse-demo.example'], triggers: [], runtime: 'Cloudflare Workers runtime' },
  { name: 'mcp-atlas-indexer', projectId: 'mcp-atlas', env: 'production', description: 'Nightly indexer that refreshes the MCP registry.', hostnames: [], triggers: ['cron 15 2 * * *'], runtime: 'Cloudflare Workers runtime' },
];

const kv: WorkspaceMeta['kv'] = [
  { name: 'portfolio-kv', projectId: 'portfolio', env: 'production', description: 'Cached project metadata and page fragments.' },
  { name: 'portfolio-preview-kv', projectId: 'portfolio', env: 'preview', description: 'Preview cache for draft pages; no traffic in this window.' },
  { name: 'peek-petal-kv', projectId: 'peek', env: 'production', description: 'Rendered preview metadata for the Petal theme.' },
  { name: 'peek-cache', projectId: 'peek', env: 'production', description: 'Short-lived render output cache.' },
  { name: 'flagmaster-flags', projectId: 'flagmaster', env: 'production', description: 'Flag snapshots for edge evaluation.' },
  { name: 'mcp-atlas-registry', projectId: 'mcp-atlas', env: 'production', description: 'Registry index cache.' },
  { name: 'legacy-notes-cache', projectId: null, env: 'unknown', description: 'Unmapped namespace kept from an earlier experiment.' },
];

const d1: WorkspaceMeta['d1'] = [
  { name: 'portfolio-db', projectId: 'portfolio', env: 'production', description: 'Posts, projects and contact submissions.', sizeBytes: 420 * MB },
  { name: 'peek-analytics', projectId: 'peek', env: 'production', description: 'Preview renders and usage counters.', sizeBytes: 386 * MB },
  { name: 'flagmaster-audit', projectId: 'flagmaster', env: 'production', description: 'Audit log of flag changes.', sizeBytes: 148 * MB },
  { name: 'mcp-atlas-catalog', projectId: 'mcp-atlas', env: 'production', description: 'Indexed MCP servers and tools.', sizeBytes: 96 * MB },
  { name: 'scratch-import-test', projectId: null, env: 'unknown', description: 'Unmapped scratch database from an earlier import.', sizeBytes: 42 * MB },
];

interface BindingSeed {
  workerName: string;
  env: 'production' | 'preview';
  bindingName: string;
  type: BindingDef['type'];
  targetName: string;
  targetId: string | null;
}

function buildBindings(): BindingDef[] {
  const seeds: BindingSeed[] = [
    { workerName: 'portfolio-web', env: 'production', bindingName: 'API', type: 'service', targetName: 'portfolio-api', targetId: 'worker:portfolio-api' },
    { workerName: 'portfolio-web', env: 'production', bindingName: 'ASSETS', type: 'assets', targetName: 'Static assets', targetId: 'assets:portfolio' },
    { workerName: 'portfolio-api', env: 'production', bindingName: 'CACHE', type: 'kv', targetName: 'portfolio-kv', targetId: 'kv:portfolio-kv' },
    { workerName: 'portfolio-api', env: 'production', bindingName: 'DB', type: 'd1', targetName: 'portfolio-db', targetId: 'd1:portfolio-db' },
    { workerName: 'portfolio-og', env: 'production', bindingName: 'CACHE', type: 'kv', targetName: 'portfolio-kv', targetId: 'kv:portfolio-kv' },
    { workerName: 'portfolio-og', env: 'production', bindingName: 'TEMPLATES', type: 'assets', targetName: 'Static assets', targetId: 'assets:portfolio' },
    { workerName: 'portfolio-cron', env: 'production', bindingName: 'CACHE', type: 'kv', targetName: 'portfolio-kv', targetId: 'kv:portfolio-kv' },
    { workerName: 'portfolio-cron', env: 'production', bindingName: 'DB', type: 'd1', targetName: 'portfolio-db', targetId: 'd1:portfolio-db' },
    { workerName: 'portfolio-cron', env: 'production', bindingName: 'SCHEDULE', type: 'cron', targetName: '0 1 * * *', targetId: null },

    { workerName: 'peek-render', env: 'production', bindingName: 'API', type: 'service', targetName: 'peek-api', targetId: 'worker:peek-api' },
    { workerName: 'peek-render', env: 'production', bindingName: 'PETAL', type: 'kv', targetName: 'peek-petal-kv', targetId: 'kv:peek-petal-kv' },
    { workerName: 'peek-render', env: 'production', bindingName: 'ASSETS', type: 'assets', targetName: 'Static assets', targetId: 'assets:peek' },
    { workerName: 'peek-api', env: 'production', bindingName: 'CACHE', type: 'kv', targetName: 'peek-cache', targetId: 'kv:peek-cache' },
    { workerName: 'peek-api', env: 'production', bindingName: 'ANALYTICS', type: 'd1', targetName: 'peek-analytics', targetId: 'd1:peek-analytics' },
    { workerName: 'peek-petal-preview', env: 'preview', bindingName: 'PETAL', type: 'kv', targetName: 'peek-petal-kv', targetId: 'kv:peek-petal-kv' },

    { workerName: 'flagmaster-web', env: 'production', bindingName: 'EDGE', type: 'service', targetName: 'flagmaster-edge', targetId: 'worker:flagmaster-edge' },
    { workerName: 'flagmaster-web', env: 'production', bindingName: 'ADMIN_API', type: 'service', targetName: 'flagmaster-api', targetId: 'worker:flagmaster-api' },
    { workerName: 'flagmaster-web', env: 'production', bindingName: 'ASSETS', type: 'assets', targetName: 'Static assets', targetId: 'assets:flagmaster' },
    { workerName: 'flagmaster-edge', env: 'production', bindingName: 'FLAGS', type: 'kv', targetName: 'flagmaster-flags', targetId: 'kv:flagmaster-flags' },
    { workerName: 'flagmaster-edge', env: 'production', bindingName: 'AUDIT', type: 'd1', targetName: 'flagmaster-audit', targetId: 'd1:flagmaster-audit' },
    { workerName: 'flagmaster-api', env: 'production', bindingName: 'FLAGS', type: 'kv', targetName: 'flagmaster-flags', targetId: 'kv:flagmaster-flags' },
    { workerName: 'flagmaster-api', env: 'production', bindingName: 'AUDIT', type: 'd1', targetName: 'flagmaster-audit', targetId: 'd1:flagmaster-audit' },
    { workerName: 'flagmaster-events', env: 'production', bindingName: 'FLAGS', type: 'kv', targetName: 'flagmaster-flags', targetId: 'kv:flagmaster-flags' },
    { workerName: 'flagmaster-stream', env: 'production', bindingName: 'AUDIT', type: 'd1', targetName: 'flagmaster-audit', targetId: 'd1:flagmaster-audit' },

    { workerName: 'mcp-atlas-web', env: 'production', bindingName: 'SEARCH_API', type: 'service', targetName: 'mcp-atlas-api', targetId: 'worker:mcp-atlas-api' },
    { workerName: 'mcp-atlas-web', env: 'production', bindingName: 'ASSETS', type: 'assets', targetName: 'Static assets', targetId: 'assets:mcp-atlas' },
    { workerName: 'mcp-atlas-api', env: 'production', bindingName: 'CATALOG', type: 'd1', targetName: 'mcp-atlas-catalog', targetId: 'd1:mcp-atlas-catalog' },
    { workerName: 'mcp-atlas-api', env: 'production', bindingName: 'REGISTRY', type: 'kv', targetName: 'mcp-atlas-registry', targetId: 'kv:mcp-atlas-registry' },
    { workerName: 'mcp-atlas-indexer', env: 'production', bindingName: 'CATALOG', type: 'd1', targetName: 'mcp-atlas-catalog', targetId: 'd1:mcp-atlas-catalog' },
    { workerName: 'mcp-atlas-indexer', env: 'production', bindingName: 'REGISTRY', type: 'kv', targetName: 'mcp-atlas-registry', targetId: 'kv:mcp-atlas-registry' },
    { workerName: 'mcp-atlas-indexer', env: 'production', bindingName: 'SCHEDULE', type: 'cron', targetName: '15 2 * * *', targetId: null },
  ];
  const workerProject = new Map(workers.map((w) => [w.name, w.projectId]));
  return seeds.map((s, i) => ({
    id: `bind-${String(i + 1).padStart(2, '0')}`,
    projectId: workerProject.get(s.workerName) ?? 'unmapped',
    workerName: s.workerName,
    env: s.env,
    bindingName: s.bindingName,
    type: s.type,
    targetName: s.targetName,
    targetId: s.targetId,
    verified: true,
  }));
}

const deployments: DeploymentDef[] = [
  // Portfolio
  { id: 'dep-pf-1', projectId: 'portfolio', workerName: 'portfolio-web', env: 'production', version: '9f4e2d1', message: 'feat: add shareable project links', deployedAt: '2026-12-13T16:44:00.000Z', status: 'success', durationSec: 134, triggeredBy: 'Demo user', source: 'main @ 9f4e2d1' },
  { id: 'dep-pf-2', projectId: 'portfolio', workerName: 'portfolio-api', env: 'production', version: 'a7c8b90', message: 'fix: extend KV cache TTL for project pages', deployedAt: '2026-12-11T13:33:00.000Z', status: 'success', durationSec: 98, triggeredBy: 'Demo user', source: 'main @ a7c8b90' },
  { id: 'dep-pf-3', projectId: 'portfolio', workerName: 'portfolio-web', env: 'production', version: '3d1e6ab', message: 'feat: refresh home layout and project cards', deployedAt: '2026-12-10T06:12:00.000Z', status: 'success', durationSec: 121, triggeredBy: 'Demo user', source: 'main @ 3d1e6ab' },
  { id: 'dep-pf-4', projectId: 'portfolio', workerName: 'portfolio-og', env: 'production', version: 'c0b7f2e', message: 'chore: bump runtime and bindings', deployedAt: '2026-12-09T03:42:00.000Z', status: 'success', durationSec: 156, triggeredBy: 'Demo user', source: 'main @ c0b7f2e' },
  { id: 'dep-pf-5', projectId: 'portfolio', workerName: 'portfolio-web', env: 'production', version: '8e9d4aa', message: 'refactor: split share card into its own module', deployedAt: '2026-12-08T11:20:00.000Z', status: 'success', durationSec: 112, triggeredBy: 'Demo user', source: 'main @ 8e9d4aa' },
  { id: 'dep-pf-6', projectId: 'portfolio', workerName: 'portfolio-web', env: 'preview', version: '2f7ab41', message: 'feat: share cards behind preview flag', deployedAt: '2026-12-13T15:10:00.000Z', status: 'success', durationSec: 118, triggeredBy: 'Demo user', source: 'preview @ 2f7ab41' },
  { id: 'dep-pf-7', projectId: 'portfolio', workerName: 'portfolio-cron', env: 'preview', version: '5b1c9d0', message: 'experiment: edge digest cache', deployedAt: '2026-12-10T14:05:00.000Z', status: 'failed', durationSec: 64, triggeredBy: 'Demo user', source: 'experiment/digest-cache @ 5b1c9d0' },
  { id: 'dep-pf-8', projectId: 'portfolio', workerName: 'portfolio-web', env: 'production', version: '1f2e3d4', message: 'chore: weekly dependency refresh', deployedAt: '2026-12-04T08:30:00.000Z', status: 'success', durationSec: 102, triggeredBy: 'Demo user', source: 'main @ 1f2e3d4' },
  // Peek
  { id: 'dep-pk-1', projectId: 'peek', workerName: 'peek-render', env: 'production', version: 'b3c4d5e', message: 'fix: cache rendered snapshots for 10 minutes', deployedAt: '2026-12-11T09:12:00.000Z', status: 'success', durationSec: 141, triggeredBy: 'Demo user', source: 'main @ b3c4d5e' },
  { id: 'dep-pk-2', projectId: 'peek', workerName: 'peek-api', env: 'production', version: 'd41e7a9', message: 'feat: add petal theme presets', deployedAt: '2026-12-10T09:10:00.000Z', status: 'success', durationSec: 87, triggeredBy: 'Demo user', source: 'main @ d41e7a9' },
  { id: 'dep-pk-3', projectId: 'peek', workerName: 'peek-render', env: 'production', version: 'e8f2a10', message: 'perf: pool browser contexts', deployedAt: '2026-12-09T08:05:00.000Z', status: 'success', durationSec: 132, triggeredBy: 'Demo user', source: 'main @ e8f2a10' },
  { id: 'dep-pk-4', projectId: 'peek', workerName: 'peek-petal-preview', env: 'preview', version: '7a3b2c1', message: 'wip: petal preview worker', deployedAt: '2026-12-08T12:15:00.000Z', status: 'success', durationSec: 95, triggeredBy: 'Demo user', source: 'petal @ 7a3b2c1' },
  { id: 'dep-pk-5', projectId: 'peek', workerName: 'peek-api', env: 'production', version: '1c9d8e7', message: 'chore: upgrade render timeout guard', deployedAt: '2026-12-07T06:40:00.000Z', status: 'success', durationSec: 76, triggeredBy: 'Demo user', source: 'main @ 1c9d8e7' },
  { id: 'dep-pk-6', projectId: 'peek', workerName: 'peek-render', env: 'production', version: '9a8b7c6', message: 'fix: handle font loading failures', deployedAt: '2026-12-05T10:20:00.000Z', status: 'success', durationSec: 108, triggeredBy: 'Demo user', source: 'main @ 9a8b7c6' },
  // FlagMaster
  { id: 'dep-fm-1', projectId: 'flagmaster', workerName: 'flagmaster-web', env: 'production', version: '6a1f9c2', message: 'feat: add environment comparison view', deployedAt: '2026-12-12T16:47:00.000Z', status: 'success', durationSec: 104, triggeredBy: 'Demo user', source: 'main @ 6a1f9c2' },
  { id: 'dep-fm-2', projectId: 'flagmaster', workerName: 'flagmaster-edge', env: 'production', version: 'f0e1d2c', message: 'perf: reduce flag evaluation cold starts', deployedAt: '2026-12-10T10:25:00.000Z', status: 'success', durationSec: 93, triggeredBy: 'Demo user', source: 'main @ f0e1d2c' },
  { id: 'dep-fm-3', projectId: 'flagmaster', workerName: 'flagmaster-api', env: 'production', version: '4d5e6f7', message: 'fix: audit log pagination cursor', deployedAt: '2026-12-09T07:30:00.000Z', status: 'success', durationSec: 71, triggeredBy: 'Demo user', source: 'main @ 4d5e6f7' },
  { id: 'dep-fm-4', projectId: 'flagmaster', workerName: 'flagmaster-events', env: 'production', version: '9c8b7a6', message: 'feat: stream flag change events', deployedAt: '2026-12-08T14:05:00.000Z', status: 'success', durationSec: 88, triggeredBy: 'Demo user', source: 'main @ 9c8b7a6' },
  { id: 'dep-fm-5', projectId: 'flagmaster', workerName: 'flagmaster-web', env: 'production', version: '2b3c4d5', message: 'chore: refresh empty states', deployedAt: '2026-12-06T09:15:00.000Z', status: 'success', durationSec: 80, triggeredBy: 'Demo user', source: 'main @ 2b3c4d5' },
  // MCP Atlas
  { id: 'dep-ma-1', projectId: 'mcp-atlas', workerName: 'mcp-atlas-web', env: 'production', version: 'e5f6a7b', message: 'feat: server detail pages with install snippets', deployedAt: '2026-12-09T12:35:00.000Z', status: 'success', durationSec: 110, triggeredBy: 'Demo user', source: 'main @ e5f6a7b' },
  { id: 'dep-ma-2', projectId: 'mcp-atlas', workerName: 'mcp-atlas-api', env: 'production', version: 'c3d4e5f', message: 'feat: registry search endpoint', deployedAt: '2026-12-08T08:20:00.000Z', status: 'success', durationSec: 64, triggeredBy: 'Demo user', source: 'main @ c3d4e5f' },
  { id: 'dep-ma-3', projectId: 'mcp-atlas', workerName: 'mcp-atlas-indexer', env: 'production', version: 'a1b2c3d', message: 'fix: retry topic fetch on rate limit', deployedAt: '2026-12-07T04:10:00.000Z', status: 'success', durationSec: 58, triggeredBy: 'Demo user', source: 'main @ a1b2c3d' },
  { id: 'dep-ma-4', projectId: 'mcp-atlas', workerName: 'mcp-atlas-web', env: 'preview', version: '8d7c6b5', message: 'design: catalog card hover states', deployedAt: '2026-12-11T10:30:00.000Z', status: 'success', durationSec: 102, triggeredBy: 'Demo user', source: 'design/cards @ 8d7c6b5' },
  { id: 'dep-ma-5', projectId: 'mcp-atlas', workerName: 'mcp-atlas-web', env: 'production', version: '0f9e8d7', message: 'chore: dependency refresh', deployedAt: '2026-12-05T11:45:00.000Z', status: 'success', durationSec: 97, triggeredBy: 'Demo user', source: 'main @ 0f9e8d7' },
];

function node(
  id: string,
  kind: TopologyDef['columns'][number][number]['kind'],
  label: string,
  sublabel: string,
  extra: Partial<TopologyDef['columns'][number][number]> = {},
) {
  return { id, kind, label, sublabel, ...extra };
}

const topology: Record<string, TopologyDef> = {
  portfolio: {
    columns: [
      [node('visitors', 'visitors', 'Visitors', 'web · HTTPS')],
      [node('worker:portfolio-web', 'worker', 'Portfolio Web', 'Cloudflare Worker', { refName: 'portfolio-web', env: 'production' })],
      [
        node('worker:portfolio-api', 'worker', 'Portfolio API', 'Service binding · API', { refName: 'portfolio-api', env: 'production' }),
        node('assets:portfolio', 'assets', 'Static assets', 'Cloudflare Assets', { sublabel: 'Cloudflare Assets' }),
      ],
      [
        node('kv:portfolio-kv', 'kv', 'portfolio-kv', 'Cloudflare KV', { refName: 'portfolio-kv' }),
        node('d1:portfolio-db', 'd1', 'portfolio-db', 'Cloudflare D1', { refName: 'portfolio-db' }),
      ],
    ],
    edges: [
      { id: 'e-pf-1', from: 'visitors', to: 'worker:portfolio-web', label: 'HTTPS' },
      { id: 'e-pf-2', from: 'worker:portfolio-web', to: 'worker:portfolio-api', label: 'API' },
      { id: 'e-pf-3', from: 'worker:portfolio-web', to: 'assets:portfolio', label: 'ASSETS' },
      { id: 'e-pf-4', from: 'worker:portfolio-api', to: 'kv:portfolio-kv', label: 'CACHE' },
      { id: 'e-pf-5', from: 'worker:portfolio-api', to: 'd1:portfolio-db', label: 'DB' },
    ],
  },
  peek: {
    columns: [
      [node('visitors', 'visitors', 'Visitors', 'web · HTTPS')],
      [node('worker:peek-render', 'worker', 'Peek Render', 'Cloudflare Worker', { refName: 'peek-render', env: 'production' })],
      [
        node('worker:peek-api', 'worker', 'Peek API', 'Service binding · API', { refName: 'peek-api', env: 'production' }),
        node('kv:peek-petal-kv', 'kv', 'peek-petal-kv', 'Cloudflare KV', { refName: 'peek-petal-kv' }),
        node('assets:peek', 'assets', 'Static assets', 'Cloudflare Assets'),
      ],
      [
        node('d1:peek-analytics', 'd1', 'peek-analytics', 'Cloudflare D1', { refName: 'peek-analytics' }),
        node('kv:peek-cache', 'kv', 'peek-cache', 'Cloudflare KV', { refName: 'peek-cache' }),
      ],
    ],
    edges: [
      { id: 'e-pk-1', from: 'visitors', to: 'worker:peek-render', label: 'HTTPS' },
      { id: 'e-pk-2', from: 'worker:peek-render', to: 'worker:peek-api', label: 'API' },
      { id: 'e-pk-3', from: 'worker:peek-render', to: 'kv:peek-petal-kv', label: 'PETAL' },
      { id: 'e-pk-4', from: 'worker:peek-render', to: 'assets:peek', label: 'ASSETS' },
      { id: 'e-pk-5', from: 'worker:peek-api', to: 'd1:peek-analytics', label: 'ANALYTICS' },
      { id: 'e-pk-6', from: 'worker:peek-api', to: 'kv:peek-cache', label: 'CACHE' },
    ],
  },
  flagmaster: {
    columns: [
      [node('visitors', 'visitors', 'Visitors', 'web · HTTPS')],
      [node('worker:flagmaster-web', 'worker', 'FlagMaster Web', 'Cloudflare Worker', { refName: 'flagmaster-web', env: 'production' })],
      [
        node('worker:flagmaster-edge', 'worker', 'FlagMaster Edge', 'Service binding · EDGE', { refName: 'flagmaster-edge', env: 'production' }),
        node('assets:flagmaster', 'assets', 'Static assets', 'Cloudflare Assets'),
        node('worker:flagmaster-api', 'worker', 'FlagMaster API', 'Service binding · ADMIN_API', { refName: 'flagmaster-api', env: 'production' }),
      ],
      [
        node('kv:flagmaster-flags', 'kv', 'flagmaster-flags', 'Cloudflare KV', { refName: 'flagmaster-flags' }),
        node('d1:flagmaster-audit', 'd1', 'flagmaster-audit', 'Cloudflare D1', { refName: 'flagmaster-audit' }),
      ],
    ],
    edges: [
      { id: 'e-fm-1', from: 'visitors', to: 'worker:flagmaster-web', label: 'HTTPS' },
      { id: 'e-fm-2', from: 'worker:flagmaster-web', to: 'worker:flagmaster-edge', label: 'EDGE' },
      { id: 'e-fm-3', from: 'worker:flagmaster-web', to: 'assets:flagmaster', label: 'ASSETS' },
      { id: 'e-fm-4', from: 'worker:flagmaster-web', to: 'worker:flagmaster-api', label: 'ADMIN_API' },
      { id: 'e-fm-5', from: 'worker:flagmaster-edge', to: 'kv:flagmaster-flags', label: 'FLAGS' },
      { id: 'e-fm-6', from: 'worker:flagmaster-edge', to: 'd1:flagmaster-audit', label: 'AUDIT' },
    ],
  },
  'mcp-atlas': {
    columns: [
      [node('visitors', 'visitors', 'Visitors', 'web · HTTPS')],
      [node('worker:mcp-atlas-web', 'worker', 'MCP Atlas Web', 'Cloudflare Worker', { refName: 'mcp-atlas-web', env: 'production' })],
      [
        node('worker:mcp-atlas-api', 'worker', 'MCP Atlas API', 'Service binding · SEARCH_API', { refName: 'mcp-atlas-api', env: 'production' }),
        node('assets:mcp-atlas', 'assets', 'Static assets', 'Cloudflare Assets'),
      ],
      [
        node('d1:mcp-atlas-catalog', 'd1', 'mcp-atlas-catalog', 'Cloudflare D1', { refName: 'mcp-atlas-catalog' }),
        node('kv:mcp-atlas-registry', 'kv', 'mcp-atlas-registry', 'Cloudflare KV', { refName: 'mcp-atlas-registry' }),
      ],
    ],
    edges: [
      { id: 'e-ma-1', from: 'visitors', to: 'worker:mcp-atlas-web', label: 'HTTPS' },
      { id: 'e-ma-2', from: 'worker:mcp-atlas-web', to: 'worker:mcp-atlas-api', label: 'SEARCH_API' },
      { id: 'e-ma-3', from: 'worker:mcp-atlas-web', to: 'assets:mcp-atlas', label: 'ASSETS' },
      { id: 'e-ma-4', from: 'worker:mcp-atlas-api', to: 'd1:mcp-atlas-catalog', label: 'CATALOG' },
      { id: 'e-ma-5', from: 'worker:mcp-atlas-api', to: 'kv:mcp-atlas-registry', label: 'REGISTRY' },
    ],
  },
};

const kvActivity: Record<string, number[]> = {
  'portfolio-kv': [620, 740, 3180, 820, 1480, 960, 1860],
  'portfolio-preview-kv': [0, 0, 0, 0, 0, 0, 0],
  'peek-petal-kv': [410, 520, 2900, 660, 1340, 780, 1520],
  'peek-cache': [540, 610, 3680, 820, 1720, 1010, 2010],
  'flagmaster-flags': [320, 380, 2140, 460, 980, 520, 940],
  'mcp-atlas-registry': [180, 210, 710, 240, 520, 290, 610],
  'legacy-notes-cache': [0, 0, 0, 0, 0, 0, 0],
};

const portfolioTimelinePoints = buildTimeline(
  37,
  60,
  '2026-12-13T16:45:00.000Z',
  1,
  [0, 0, 1, 0, 0, 2, 0, 1, 0, 0, 3, 0, 0, 1, 0, 2, 0, 0, 1, 4, 0, 0, 2, 0, 1, 0, 0, 3, 0, 0, 1, 2, 0, 0, 1, 0, 3, 0, 0, 2, 0, 1, 0, 0, 2, 0, 1, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0, 0, 0],
);

const peekTimelinePoints = buildTimeline(
  68,
  45,
  '2026-12-11T08:40:00.000Z',
  1,
  [0, 1, 0, 2, 1, 0, 3, 0, 1, 0, 2, 4, 0, 1, 0, 3, 1, 0, 2, 5, 0, 1, 0, 2, 0, 3, 1, 0, 4, 0, 2, 1, 0, 3, 0, 1, 0, 2, 0, 1, 0, 2, 1, 0, 0],
);

const incidents: IncidentDef[] = [
  {
    id: 'inc-portfolio-exception',
    projectId: 'portfolio',
    workerName: 'portfolio-web',
    resourceName: 'portfolio-web',
    kind: 'exception',
    severity: 'error',
    status: 'open',
    title: 'Portfolio Worker exception',
    summary:
      'Unhandled exceptions in portfolio-web started minutes after the 22:14 IST deployment. Share-link requests are failing for a slice of traffic.',
    startedAt: '2026-12-13T16:45:00.000Z',
    lastSeenAt: '2026-12-13T17:35:00.000Z',
    resolvedAt: null,
    occurrences: 37,
    affectedRequests: 1320,
    baselineRatePct: 0.5,
    affectedPops: 4,
    affectedRoute: '/share/:id',
    exceptionGroups: [
      { message: "TypeError: Cannot read properties of undefined (reading 'id')", count: 29, lastSeenAt: '2026-12-13T17:31:48.000Z' },
      { message: "TypeError: Cannot read properties of null (reading 'slug')", count: 5, lastSeenAt: '2026-12-13T17:12:26.000Z' },
      { message: 'Error: Share link payload missing required field', count: 3, lastSeenAt: '2026-12-13T17:04:18.000Z' },
    ],
    timeline: {
      kind: 'minute',
      unit: 'errors',
      label: 'Exceptions per minute',
      sublabel: `${fmtIstWeekdayLong('2026-12-13T16:45:00.000Z')}, ${fmtIstDayMonth('2026-12-13T16:45:00.000Z')}, ${fmtIstTime('2026-12-13T16:45:00.000Z')} – ${fmtIstTime('2026-12-13T17:44:00.000Z')} IST`,
      points: portfolioTimelinePoints,
    },
    log: {
      title: 'Log excerpt (first error)',
      lines: [
        '2026-12-13T16:59:41.382Z ERROR [portfolio-web] Unhandled exception',
        'TypeError: Cannot read properties of undefined (reading \'id\')',
        '    at renderShareCard (src/handlers/share.ts:42:21)',
        '    at async handleRequest (src/index.ts:56:9)',
        '    at async fetch (src/router.ts:18:5)',
      ],
    },
    checks: [
      'Compare the 22:14 IST deployment (9f4e2d1) for changes',
      'Inspect error trend by POP and route',
      'Verify share-link payloads include the id field',
    ],
    sourceNote: 'Demo incident generated from the synthetic snapshot. Not a real Cloudflare incident.',
  },
  {
    id: 'inc-kv-writes',
    projectId: 'peek',
    workerName: null,
    resourceName: 'peek-cache',
    kind: 'usage',
    severity: 'warning',
    status: 'open',
    title: 'KV writes nearing daily limit',
    summary:
      'KV writes reached 82% of the Free plan daily allowance (820 of 1,000). Writes fail once the limit is hit and reset at 00:00 UTC (05:30 IST).',
    startedAt: '2026-12-13T17:55:00.000Z',
    lastSeenAt: '2026-12-13T18:29:00.000Z',
    resolvedAt: null,
    occurrences: 820,
    affectedRequests: null,
    baselineRatePct: null,
    affectedPops: null,
    affectedRoute: null,
    exceptionGroups: [],
    timeline: {
      kind: 'daily',
      unit: 'writes',
      label: 'KV writes per day',
      sublabel: 'UTC days · Dec 7 – 13, 2026. Daily limit is 1,000 writes.',
      points: DEMO_DAYS.map((d, i) => ({ t: d, count: DEMO_KV_DAILY.write[i] })),
    },
    log: null,
    checks: [
      'Review which workloads wrote to KV on Dec 13',
      'Confirm cache TTLs for peek-cache are intentional',
      'Re-check the KV writes meter after the 00:00 UTC reset',
    ],
    meterId: 'kv-writes',
    sourceNote: 'Demo usage warning computed from synthetic KV rows and assumed Free plan limits.',
  },
  {
    id: 'inc-peek-timeout',
    projectId: 'peek',
    workerName: 'peek-render',
    resourceName: 'peek-render',
    kind: 'timeout',
    severity: 'error',
    status: 'resolved',
    title: 'Peek render timeouts',
    summary:
      'Upstream capture requests timed out during the Dec 11 afternoon traffic spike. Resolved after raising the render budget and caching rendered snapshots.',
    startedAt: '2026-12-11T08:40:00.000Z',
    lastSeenAt: '2026-12-11T09:10:00.000Z',
    resolvedAt: '2026-12-11T09:12:00.000Z',
    occurrences: 68,
    affectedRequests: 2100,
    baselineRatePct: 0.3,
    affectedPops: 2,
    affectedRoute: '/render',
    exceptionGroups: [
      { message: 'Error: Upstream request timed out after 10000ms', count: 54, lastSeenAt: '2026-12-11T09:01:52.000Z' },
      { message: 'TimeoutError: Screenshot capture exceeded render budget', count: 14, lastSeenAt: '2026-12-11T09:03:05.000Z' },
    ],
    timeline: {
      kind: 'minute',
      unit: 'errors',
      label: 'Exceptions per minute',
      sublabel: `${fmtIstWeekdayLong('2026-12-11T08:40:00.000Z')}, ${fmtIstDayMonth('2026-12-11T08:40:00.000Z')}, ${fmtIstTime('2026-12-11T08:40:00.000Z')} – ${fmtIstTime('2026-12-11T09:24:00.000Z')} IST`,
      points: peekTimelinePoints,
    },
    log: {
      title: 'Log excerpt (first error)',
      lines: [
        '2026-12-11T08:42:10.114Z ERROR [peek-render] Upstream request timed out',
        'Error: Upstream request timed out after 10000ms',
        '    at capturePage (src/render/capture.ts:88:11)',
        '    at async renderHandler (src/index.ts:41:7)',
        '    at async fetch (src/router.ts:12:5)',
      ],
    },
    checks: [
      'Confirm cache-control headers are sent with rendered snapshots',
      'Review the 10 minute snapshot cache added in b3c4d5e',
      'Watch error rate on the next traffic spike',
    ],
    sourceNote: 'Demo incident generated from the synthetic snapshot. Not a real Cloudflare incident.',
  },
];

export const DEMO_META: WorkspaceMeta = {
  workspaceName: 'Pulse workspace',
  subtitle: 'Developer resource manager for Cloudflare',
  ownerName: 'Demo user',
  ownerInitials: 'DU',
  lastSyncAt: DEMO_LAST_SYNC,
  projects,
  workers,
  kv,
  d1,
  bindings: buildBindings(),
  deployments,
  incidents,
  topology,
  kvActivity,
  limits: {
    planName: 'Workers Free · documented limits, assumed for demo',
    workersRequestsDaily: 100000,
    kvReadsDaily: 100000,
    kvWritesDaily: 1000,
    kvListsDaily: 1000,
    kvDeletesDaily: 1000,
    d1TotalBytes: 5 * GB,
    aiNeuronsDaily: 10000,
    buildsMonthlyMinutes: 3000,
    buildMinutesUsed: 142,
    buildMinutesResetAt: '2027-01-01T00:00:00.000Z',
  },
  aiNeuronsDaily: DEMO_AI_NEURONS_DAILY,
  buildMinutesTrend: DEMO_BUILD_MINUTES_DAILY,
  demoResourceHours: 24,
};

