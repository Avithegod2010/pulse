import type { CoverageItem, DataMode, PermissionGap, PulseSnapshot, SourceInfo } from './types';
import { addDays, utcDateOf } from './format';
import { DEMO_LAST_SYNC, DEMO_META } from './demo';

/** A snapshot window is considered stale when it ended more than 7 days ago. */
export const STALE_AFTER_DAYS = 7;

export function isSnapshotStale(snapshot: PulseSnapshot, now: Date): { stale: boolean; reason: string | null } {
  const end = Date.parse(snapshot.end);
  const threshold = end + STALE_AFTER_DAYS * 86400000;
  if (now.getTime() > threshold) {
    return {
      stale: true,
      reason: `The observation window ended more than ${STALE_AFTER_DAYS} days ago (window end ${utcDateOf(snapshot.end)} UTC).`,
    };
  }
  return { stale: false, reason: null };
}

export interface DescribeSourceParams {
  mode: Exclude<DataMode, 'live'>;
  snapshot: PulseSnapshot;
  fileName?: string | null;
  importedAt?: string | null;
  now?: Date;
}

export function describeSource(params: DescribeSourceParams): SourceInfo {
  const { mode, snapshot } = params;
  const now = params.now ?? new Date();
  const windowStart = snapshot.start;
  const windowEnd = snapshot.end;

  if (mode === 'demo') {
    const coverage: CoverageItem[] = [
      { id: 'workers', label: 'Workers requests & errors', state: 'covered', detail: 'Synthetic snapshot w rows (workersInvocationsAdaptive shape).' },
      { id: 'kv', label: 'KV reads, writes, lists & deletes', state: 'covered', detail: 'Synthetic snapshot k rows (kvOperationsAdaptiveGroups shape).' },
      { id: 'builds', label: 'Build minutes limit status', state: 'covered', detail: 'Synthetic build.has_reached_build_minutes_limit flag.' },
      { id: 'meta', label: 'Deployments, bindings, topology & incidents', state: 'simulated', detail: 'Demo fixture metadata, generated alongside the snapshot.' },
      { id: 'storage', label: 'D1 storage, Workers AI & build minutes', state: 'simulated', detail: 'Demo fixture values compared with documented Free plan limits.' },
      { id: 'billing', label: 'Plan, subscription & billing', state: 'missing', detail: 'No billing source is connected; plan limits here are assumptions.' },
    ];
    return {
      mode: 'demo',
      label: 'Demo data',
      description: 'Synthetic seven-day example. No live Cloudflare account is connected.',
      fileName: null,
      importedAt: null,
      lastSyncAt: DEMO_LAST_SYNC,
      windowStart,
      windowEnd,
      stale: false,
      staleReason: null,
      metaIncluded: true,
      coverage,
      gaps: [
        {
          id: 'billing',
          title: 'Missing billing permission',
          detail: 'Plan, subscription and billing details are not read from any provider. Demo limits are assumptions based on documented Free plan allowances.',
          severity: 'warning',
        },
      ],
      planLabel: DEMO_META.limits.planName,
    };
  }

  /* ------------------------- imported manual snapshot ---------------------- */
  const days = new Set<string>();
  let outOfWindow = 0;
  const startDate = utcDateOf(snapshot.start);
  const endDate = utcDateOf(snapshot.end);
  for (const r of snapshot.w) {
    const d = r.dimensions.date;
    if (d >= startDate && d <= endDate) days.add(d);
    else outOfWindow++;
  }
  let expectedDays = 0;
  for (let d = startDate; d <= endDate && expectedDays < 400; d = addDays(d, 1)) expectedDays++;
  const missingDays = Math.max(0, expectedDays - days.size);
  const workersState: CoverageItem['state'] =
    snapshot.w.length === 0 ? 'missing' : missingDays > 0 ? 'partial' : 'covered';
  let kvRowsInWindow = 0;
  for (const r of snapshot.k) {
    const d = r.dimensions.date;
    if (d >= startDate && d <= endDate) kvRowsInWindow++;
  }
  const staleInfo = isSnapshotStale(snapshot, now);
  const coverage: CoverageItem[] = [
    {
      id: 'workers',
      label: 'Workers requests & errors',
      state: workersState,
      detail:
        snapshot.w.length === 0
          ? 'No Worker rows in this snapshot.'
          : missingDays > 0
            ? `${snapshot.w.length} rows covering ${days.size} of ${expectedDays} days in the window.`
            : `${snapshot.w.length} Worker rows across ${expectedDays} day(s).`,
    },
    {
      id: 'kv',
      label: 'KV operations',
      state: kvRowsInWindow > 0 ? 'covered' : 'missing',
      detail: kvRowsInWindow > 0 ? `${kvRowsInWindow} KV rows (account-level by action type).` : 'No KV rows in this snapshot.',
    },
    {
      id: 'builds',
      label: 'Build minutes limit status',
      state: 'covered',
      detail: snapshot.build.has_reached_build_minutes_limit
        ? 'Snapshot reports the build minutes limit has been reached.'
        : 'Snapshot reports the build minutes limit has not been reached. Exact minutes are not included.',
    },
    {
      id: 'errors',
      label: 'Error entries',
      state: 'covered',
      detail: snapshot.errors.length === 0 ? 'Verified zero: errors array is present and empty.' : `${snapshot.errors.length} error entry(ies) included.`,
    },
    { id: 'limits', label: 'Plan limits & remaining amounts', state: 'missing', detail: 'Limits, remaining amounts and reset times are not part of a snapshot.' },
    { id: 'meta', label: 'Deployments, bindings, topology & logs', state: 'missing', detail: 'Not included in snapshot imports.' },
    { id: 'billing', label: 'Plan, subscription & billing', state: 'missing', detail: 'No billing source is connected.' },
  ];

  const gaps: PermissionGap[] = [
    {
      id: 'billing',
      title: 'Missing billing permission',
      detail: 'Plan, subscription and billing details require a verified billing source. No charges, invoices or plan changes are shown.',
      severity: 'warning',
    },
    {
      id: 'limits',
      title: 'Plan limits not included',
      detail: 'Usage is shown as totals for the observation window without limits, remaining amounts or reset times.',
      severity: 'info',
    },
    {
      id: 'meta',
      title: 'No deployment, topology or log metadata',
      detail: 'This snapshot only carries aggregate rows, so deployments, bindings, hostnames and log excerpts are unavailable.',
      severity: 'info',
    },
  ];
  if (staleInfo.stale) {
    gaps.unshift({ id: 'stale', title: 'Snapshot is stale', detail: staleInfo.reason ?? 'The snapshot window is old.', severity: 'warning' });
  }
  if (outOfWindow > 0) {
    gaps.push({
      id: 'out-of-window',
      title: 'Rows outside the window were excluded',
      detail: `${outOfWindow} Worker row(s) fall outside ${startDate} – ${endDate} (UTC). They stay in exports but do not affect metrics.`,
      severity: 'info',
    });
  }

  return {
    mode: 'snapshot',
    label: 'Imported snapshot',
    description: 'A local snapshot file saved in this browser only. It is restored on reload and replaced by the demo when you reset.',
    fileName: params.fileName ?? null,
    importedAt: params.importedAt ?? now.toISOString(),
    lastSyncAt: params.importedAt ?? now.toISOString(),
    windowStart,
    windowEnd,
    stale: staleInfo.stale,
    staleReason: staleInfo.reason,
    metaIncluded: false,
    coverage,
    gaps,
    planLabel: null,
  };
}


/** Source descriptor for a live snapshot fetched through the server-side adapter. */
export function describeLiveSource(snapshot: PulseSnapshot, fetchedAt: string, now: Date, metaIncluded: boolean): SourceInfo {
  const liveStaleMs = 2 * 60 * 60 * 1000;
  const stale = now.getTime() - Date.parse(fetchedAt) > liveStaleMs;
  const coverage: CoverageItem[] = [
    { id: 'workers', label: 'Workers requests & errors', state: 'covered', detail: 'Read from the server-side Cloudflare adapter.' },
    { id: 'kv', label: 'KV operations', state: 'covered', detail: 'Account-level KV operations by action type.' },
    { id: 'builds', label: 'Build minutes limit status', state: 'covered', detail: 'Limit-reached flag only; exact minutes are not read.' },
    { id: 'meta', label: 'Deployments, bindings & topology', state: metaIncluded ? 'covered' : 'missing', detail: metaIncluded ? 'Provided by the adapter.' : 'Not returned by the adapter.' },
    { id: 'storage', label: 'D1 storage & Workers AI', state: 'missing', detail: 'Require dedicated read scopes in the adapter.' },
    { id: 'billing', label: 'Plan, subscription & billing', state: 'missing', detail: 'Billing needs its own verified source and scope.' },
  ];
  return {
    mode: 'live',
    label: 'Live · Cloudflare',
    description: 'Read-only data fetched by the authenticated server-side Worker adapter.',
    fileName: null,
    importedAt: null,
    lastSyncAt: fetchedAt,
    windowStart: snapshot.start,
    windowEnd: snapshot.end,
    stale,
    staleReason: stale ? 'The last successful live sync was more than 2 hours ago.' : null,
    metaIncluded,
    coverage,
    gaps: [
      { id: 'billing', title: 'Missing billing permission', detail: 'Plan and billing details need a verified billing source and scope.', severity: 'warning' },
    ],
    planLabel: null,
  };
}
