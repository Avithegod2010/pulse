import type {
  BuildInfo,
  KvRow,
  PulseSnapshot,
  SnapshotErrorEntry,
  SnapshotIssue,
  SnapshotParseResult,
  WorkerRow,
} from './types';
import { enumerateDays, utcDateOf } from './format';

const ISO_TS = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2}(\.\d{1,9})?)?(Z|[+-]\d{2}:?\d{2})$/;
const DATE_ONLY = /^\d{4}-\d{2}-\d{2}$/;
export const MAX_SNAPSHOT_BYTES = 10 * 1024 * 1024;

function isPlainObject(v: unknown): v is Record<string, unknown> {
  return typeof v === 'object' && v !== null && !Array.isArray(v);
}

function isIsoTimestamp(v: unknown): v is string {
  return typeof v === 'string' && ISO_TS.test(v) && !Number.isNaN(Date.parse(v));
}

export function isValidDateOnly(v: unknown): v is string {
  if (typeof v !== 'string' || !DATE_ONLY.test(v)) return false;
  const d = new Date(v + 'T00:00:00.000Z');
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === v;
}

function isNonNegNumber(v: unknown): v is number {
  return typeof v === 'number' && Number.isFinite(v) && v >= 0;
}

function isNonEmptyString(v: unknown): v is string {
  return typeof v === 'string' && v.trim().length > 0;
}

function clone<T>(value: T): T {
  return JSON.parse(JSON.stringify(value)) as T;
}

/**
 * Validate and normalise an unknown value into a Pulse snapshot.
 * Accepts {start,end,scripts,build,w,k,errors}; rejects invalid data with
 * human-readable, path-addressed issues. Never mutates the input.
 */
export function parseSnapshot(input: unknown): SnapshotParseResult {
  const errors: SnapshotIssue[] = [];
  const warnings: string[] = [];

  if (!isPlainObject(input)) {
    return {
      ok: false,
      errors: [{ path: 'root', message: 'Snapshot must be a JSON object with start, end, scripts, build, w, k and errors.' }],
      warnings,
    };
  }

  /* ------------------------------ start / end ----------------------------- */
  let start: string | null = null;
  let end: string | null = null;
  if (!isIsoTimestamp(input.start)) {
    errors.push({ path: 'start', message: 'start must be an ISO 8601 timestamp with timezone, e.g. 2026-12-07T00:00:00.000Z.' });
  } else {
    start = input.start;
  }
  if (!isIsoTimestamp(input.end)) {
    errors.push({ path: 'end', message: 'end must be an ISO 8601 timestamp with timezone, e.g. 2026-12-13T23:59:59.999Z.' });
  } else {
    end = input.end;
  }
  if (start && end && Date.parse(start) >= Date.parse(end)) {
    errors.push({ path: 'end', message: 'end must be later than start.' });
  }

  /* -------------------------------- scripts ------------------------------- */
  const scripts: string[] = [];
  if (!Array.isArray(input.scripts)) {
    errors.push({ path: 'scripts', message: 'scripts must be an array of Worker script names.' });
  } else {
    const seen = new Set<string>();
    input.scripts.forEach((s, i) => {
      if (!isNonEmptyString(s)) {
        errors.push({ path: `scripts[${i}]`, message: 'Each script name must be a non-empty string.' });
        return;
      }
      if (seen.has(s)) {
        errors.push({ path: `scripts[${i}]`, message: `Duplicate script name "${s}".` });
        return;
      }
      seen.add(s);
      scripts.push(s);
    });
  }

  /* --------------------------------- build -------------------------------- */
  let build: BuildInfo | null = null;
  if (!isPlainObject(input.build)) {
    errors.push({ path: 'build', message: 'build must be an object with has_reached_build_minutes_limit.' });
  } else {
    const b = input.build;
    if (typeof b.has_reached_build_minutes_limit !== 'boolean') {
      errors.push({ path: 'build.has_reached_build_minutes_limit', message: 'has_reached_build_minutes_limit must be true or false.' });
    }
    if (b.build_minutes_refresh_on !== undefined) {
      const r = b.build_minutes_refresh_on;
      const valid = isIsoTimestamp(r) || (typeof r === 'string' && isValidDateOnly(r));
      if (!valid) {
        errors.push({ path: 'build.build_minutes_refresh_on', message: 'build_minutes_refresh_on must be an ISO timestamp or YYYY-MM-DD date when present.' });
      }
    }
    if (typeof b.has_reached_build_minutes_limit === 'boolean') {
      build = { ...(clone(b) as Record<string, unknown>), has_reached_build_minutes_limit: b.has_reached_build_minutes_limit } as BuildInfo;
    }
  }

  /* ------------------------------ worker rows ----------------------------- */
  const workerRows: WorkerRow[] = [];
  if (!Array.isArray(input.w)) {
    errors.push({ path: 'w', message: 'w must be an array of Worker rows (dimensions.date, dimensions.scriptName, sum.requests, sum.errors).' });
  } else {
    input.w.forEach((row, i) => {
      const p = `w[${i}]`;
      if (!isPlainObject(row)) {
        errors.push({ path: p, message: 'Row must be an object.' });
        return;
      }
      const dims = row.dimensions;
      const sum = row.sum;
      let rowOk = true;
      if (!isPlainObject(dims)) {
        errors.push({ path: p + '.dimensions', message: 'dimensions must be an object with date and scriptName.' });
        rowOk = false;
      } else {
        if (!isValidDateOnly(dims.date)) {
          errors.push({ path: p + '.dimensions.date', message: 'date must be a UTC calendar date in YYYY-MM-DD format.' });
          rowOk = false;
        }
        if (!isNonEmptyString(dims.scriptName)) {
          errors.push({ path: p + '.dimensions.scriptName', message: 'scriptName must be a non-empty string.' });
          rowOk = false;
        }
      }
      if (!isPlainObject(sum)) {
        errors.push({ path: p + '.sum', message: 'sum must be an object with requests and errors.' });
        rowOk = false;
      } else {
        if (!isNonNegNumber(sum.requests)) {
          errors.push({ path: p + '.sum.requests', message: 'requests must be a finite number greater than or equal to 0.' });
          rowOk = false;
        }
        if (!isNonNegNumber(sum.errors)) {
          errors.push({ path: p + '.sum.errors', message: 'errors must be a finite number greater than or equal to 0.' });
          rowOk = false;
        }
      }
      if (rowOk) workerRows.push(clone(row) as WorkerRow);
    });
  }

  /* -------------------------------- KV rows ------------------------------- */
  const kvRows: KvRow[] = [];
  if (!Array.isArray(input.k)) {
    errors.push({ path: 'k', message: 'k must be an array of KV rows (dimensions.date, dimensions.actionType, sum.requests).' });
  } else {
    input.k.forEach((row, i) => {
      const p = `k[${i}]`;
      if (!isPlainObject(row)) {
        errors.push({ path: p, message: 'Row must be an object.' });
        return;
      }
      const dims = row.dimensions;
      const sum = row.sum;
      let rowOk = true;
      if (!isPlainObject(dims)) {
        errors.push({ path: p + '.dimensions', message: 'dimensions must be an object with date and actionType.' });
        rowOk = false;
      } else {
        if (!isValidDateOnly(dims.date)) {
          errors.push({ path: p + '.dimensions.date', message: 'date must be a UTC calendar date in YYYY-MM-DD format.' });
          rowOk = false;
        }
        if (!isNonEmptyString(dims.actionType)) {
          errors.push({ path: p + '.dimensions.actionType', message: 'actionType must be a non-empty string.' });
          rowOk = false;
        }
      }
      if (!isPlainObject(sum)) {
        errors.push({ path: p + '.sum', message: 'sum must be an object with requests.' });
        rowOk = false;
      } else if (!isNonNegNumber(sum.requests)) {
        errors.push({ path: p + '.sum.requests', message: 'requests must be a finite number greater than or equal to 0.' });
        rowOk = false;
      }
      if (rowOk) kvRows.push(clone(row) as KvRow);
    });
  }

  /* -------------------------------- errors -------------------------------- */
  const errorEntries: SnapshotErrorEntry[] = [];
  if (!Array.isArray(input.errors)) {
    errors.push({ path: 'errors', message: 'errors must be an array (it may be empty).' });
  } else {
    input.errors.forEach((entry, i) => {
      if (!isPlainObject(entry)) {
        errors.push({ path: `errors[${i}]`, message: 'Each error entry must be an object.' });
        return;
      }
      errorEntries.push(clone(entry) as SnapshotErrorEntry);
    });
  }

  if (errors.length > 0 || !start || !end || !build) {
    return { ok: false, errors, warnings };
  }

  /* ------------------------------ warnings -------------------------------- */
  const days = enumerateDays(start, end);
  const daySet = new Set(days);
  const startDate = utcDateOf(start);
  const endDate = utcDateOf(end);

  let outWorker = 0;
  for (const r of workerRows) if (!daySet.has(r.dimensions.date)) outWorker++;
  let outKv = 0;
  for (const r of kvRows) if (!daySet.has(r.dimensions.date)) outKv++;
  if (outWorker + outKv > 0) {
    warnings.push(
      `${outWorker} Worker row(s) and ${outKv} KV row(s) fall outside the observation window and are kept in exports but excluded from metrics.`,
    );
  }

  const dupKeys = new Set<string>();
  const seenKeys = new Set<string>();
  let duplicates = 0;
  for (const r of workerRows) {
    if (!daySet.has(r.dimensions.date)) continue;
    const key = r.dimensions.date + '|' + r.dimensions.scriptName;
    if (seenKeys.has(key)) {
      if (!dupKeys.has(key)) duplicates++;
      dupKeys.add(key);
    }
    seenKeys.add(key);
  }
  if (duplicates > 0) warnings.push(`${duplicates} duplicate Worker row key(s) were merged when computing metrics.`);

  const namesWithRows = new Set<string>();
  for (const r of workerRows) if (daySet.has(r.dimensions.date)) namesWithRows.add(r.dimensions.scriptName);
  const silentScripts = scripts.filter((s) => !namesWithRows.has(s));
  if (silentScripts.length > 0) {
    warnings.push(`${silentScripts.length} script(s) have no Worker rows in the window and are shown as verified zero.`);
  }
  const unlisted = [...namesWithRows].filter((s) => !scripts.includes(s));
  if (unlisted.length > 0) {
    warnings.push(`${unlisted.length} script name(s) appear in Worker rows but not in scripts; they are included as resources.`);
  }
  const daysWithRows = new Set<string>();
  for (const r of workerRows) if (daySet.has(r.dimensions.date)) daysWithRows.add(r.dimensions.date);
  const missingDays = days.filter((d) => !daysWithRows.has(d));
  if (missingDays.length > 0 && workerRows.length > 0) {
    warnings.push(`${missingDays.length} of ${days.length} day(s) have no Worker rows (${startDate} – ${endDate}); coverage is marked partial.`);
  }

  const extras: Record<string, unknown> = {};
  for (const key of Object.keys(input)) {
    if (!['start', 'end', 'scripts', 'build', 'w', 'k', 'errors'].includes(key)) extras[key] = clone(input[key]);
  }

  const snapshot: PulseSnapshot = {
    start,
    end,
    scripts,
    build,
    w: workerRows,
    k: kvRows,
    errors: errorEntries,
    ...extras,
  };

  return {
    ok: true,
    snapshot,
    errors: [],
    warnings,
    stats: {
      workerRows: workerRows.length,
      kvRows: kvRows.length,
      errorEntries: errorEntries.length,
      outOfWindowWorkerRows: outWorker,
      outOfWindowKvRows: outKv,
      duplicateWorkerRows: duplicates,
    },
  };
}

/** Canonical export used for download and round-trip re-import. */
export function serializeSnapshot(snapshot: PulseSnapshot): string {
  return JSON.stringify(snapshot, null, 2) + '\n';
}

export function snapshotFileName(snapshot: PulseSnapshot): string {
  return `pulse-snapshot-${utcDateOf(snapshot.end)}.json`;
}
