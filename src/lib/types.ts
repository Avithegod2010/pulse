/* -------------------------------------------------------------------------- */
/*  Pulse snapshot wire format (compatible with existing Pulse JSON exports)  */
/* -------------------------------------------------------------------------- */

export interface WorkerRow {
  dimensions: { date: string; scriptName: string; [k: string]: unknown };
  sum: { requests: number; errors: number; [k: string]: unknown };
  [k: string]: unknown;
}

export interface KvRow {
  dimensions: { date: string; actionType: string; [k: string]: unknown };
  sum: { requests: number; [k: string]: unknown };
  [k: string]: unknown;
}

export interface BuildInfo {
  has_reached_build_minutes_limit: boolean;
  build_minutes_refresh_on?: string;
  [k: string]: unknown;
}

export type SnapshotErrorEntry = Record<string, unknown>;

/** Existing Pulse JSON shape: {start,end,scripts,build,w,k,errors}. */
export interface PulseSnapshot {
  start: string;
  end: string;
  scripts: string[];
  build: BuildInfo;
  w: WorkerRow[];
  k: KvRow[];
  errors: SnapshotErrorEntry[];
  [k: string]: unknown;
}

export interface SnapshotIssue {
  path: string;
  message: string;
}

export interface SnapshotParseResult {
  ok: boolean;
  snapshot?: PulseSnapshot;
  errors: SnapshotIssue[];
  warnings: string[];
  stats?: {
    workerRows: number;
    kvRows: number;
    errorEntries: number;
    outOfWindowWorkerRows: number;
    outOfWindowKvRows: number;
    duplicateWorkerRows: number;
  };
}

/* -------------------------------------------------------------------------- */
/*  Domain types                                                              */
/* -------------------------------------------------------------------------- */

export type ThemeId = 'dark' | 'light' | 'ocean' | 'forest' | 'ember' | 'plum' | 'sand' | 'paper';
export type ThemePref = ThemeId | 'system' | `custom:${string}`;
export type ResolvedTheme = 'dark' | 'light';
export type DataMode = 'demo' | 'snapshot' | 'live';
export type ResourceType = 'worker' | 'kv' | 'd1';
export type ResourceEnv = 'production' | 'preview' | 'unknown';
export type Health = 'healthy' | 'warning' | 'degraded' | 'unknown';
export type ProjectIcon = 'code' | 'eye' | 'flag' | 'network' | 'layers';

export interface ProjectMeta {
  id: string;
  name: string;
  tagline: string;
  description: string;
  icon: ProjectIcon;
  color: string;
  prefixes: string[];
}

export interface WorkerDef {
  name: string;
  projectId: string | null;
  env: ResourceEnv;
  description: string;
  hostnames: string[];
  triggers: string[];
  runtime: string | null;
}

export interface KvDef {
  name: string;
  projectId: string | null;
  env: ResourceEnv;
  description: string;
}

export interface D1Def {
  name: string;
  projectId: string | null;
  env: ResourceEnv;
  description: string;
  sizeBytes: number | null;
}

export type BindingType = 'service' | 'kv' | 'd1' | 'assets' | 'cron';

export interface BindingDef {
  id: string;
  projectId: string;
  workerName: string;
  env: ResourceEnv;
  bindingName: string;
  type: BindingType;
  targetName: string;
  targetId: string | null;
  verified: boolean;
}

export interface DeploymentDef {
  id: string;
  projectId: string;
  workerName: string;
  env: ResourceEnv;
  version: string;
  message: string;
  deployedAt: string;
  status: 'success' | 'failed';
  durationSec: number | null;
  triggeredBy: string;
  source: string;
}

export interface TimelineDef {
  kind: 'minute' | 'daily';
  unit: string;
  label: string;
  sublabel: string;
  points: { t: string; count: number }[];
}

export interface IncidentDef {
  id: string;
  projectId: string | null;
  workerName: string | null;
  resourceName: string | null;
  kind: 'exception' | 'timeout' | 'usage';
  severity: 'error' | 'warning';
  status: 'open' | 'resolved';
  title: string;
  summary: string;
  startedAt: string;
  lastSeenAt: string;
  resolvedAt: string | null;
  occurrences: number;
  affectedRequests: number | null;
  baselineRatePct: number | null;
  affectedPops: number | null;
  affectedRoute: string | null;
  exceptionGroups: { message: string; count: number; lastSeenAt: string }[];
  timeline: TimelineDef | null;
  log: { title: string; lines: string[] } | null;
  checks: string[];
  meterId?: string;
  sourceNote?: string;
}

export type TopologyNodeKind = 'visitors' | 'worker' | 'kv' | 'd1' | 'assets' | 'cron';

export interface TopologyNodeDef {
  id: string;
  kind: TopologyNodeKind;
  refName?: string;
  label: string;
  sublabel: string;
  env?: ResourceEnv;
  workerName?: string | null;
}

export interface TopologyEdgeDef {
  id: string;
  from: string;
  to: string;
  label: string;
  inferred?: boolean;
}

export interface TopologyDef {
  columns: TopologyNodeDef[][];
  edges: TopologyEdgeDef[];
}

export interface WorkspaceMeta {
  workspaceName: string;
  subtitle: string;
  ownerName: string;
  ownerInitials: string;
  lastSyncAt: string;
  projects: ProjectMeta[];
  workers: WorkerDef[];
  kv: KvDef[];
  d1: D1Def[];
  bindings: BindingDef[];
  deployments: DeploymentDef[];
  incidents: IncidentDef[];
  topology: Record<string, TopologyDef>;
  kvActivity: Record<string, number[]>;
  limits: {
    planName: string;
    workersRequestsDaily: number;
    kvReadsDaily: number;
    kvWritesDaily: number;
    kvListsDaily: number;
    kvDeletesDaily: number;
    d1TotalBytes: number;
    aiNeuronsDaily: number;
    buildsMonthlyMinutes: number;
    buildMinutesUsed: number;
    buildMinutesResetAt: string;
  };
  aiNeuronsDaily: number[];
  buildMinutesTrend: number[];
  demoResourceHours: number;
}

/* -------------------------------------------------------------------------- */
/*  Source / coverage                                                         */
/* -------------------------------------------------------------------------- */

export type CoverageState = 'covered' | 'simulated' | 'missing' | 'partial';

export interface CoverageItem {
  id: string;
  label: string;
  state: CoverageState;
  detail: string;
}

export interface PermissionGap {
  id: string;
  title: string;
  detail: string;
  severity: 'warning' | 'info';
}

export interface SourceInfo {
  mode: DataMode;
  label: string;
  description: string;
  fileName: string | null;
  importedAt: string | null;
  lastSyncAt: string | null;
  windowStart: string;
  windowEnd: string;
  stale: boolean;
  staleReason: string | null;
  metaIncluded: boolean;
  coverage: CoverageItem[];
  gaps: PermissionGap[];
  planLabel: string | null;
}
