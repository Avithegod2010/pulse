import type { PulseSnapshot, ThemePref } from './types';
import type { RangeSelection } from './derive';
import { parseSnapshot } from './snapshot';

/* Local persistence helpers. UI preferences, user-authored local data and the
   most recently imported snapshot are stored in this browser only. Nothing is
   uploaded, and no Cloudflare or provider credentials are ever stored here. */

export const STORAGE_KEYS = {
  theme: 'pulse.v1.theme',
  snapshot: 'pulse.v1.snapshot',
  sidebar: 'pulse.v1.sidebar',
  notes: 'pulse.v1.notes',
  favorites: 'pulse.v1.favorites',
  ack: 'pulse.v1.incidentAcks',
  checks: 'pulse.v1.incidentChecks',
  resourceFilters: 'pulse.v1.filters.resources',
  incidentFilters: 'pulse.v1.filters.incidents',
  projectFilters: 'pulse.v1.filters.projects',
  savedViews: 'pulse.v1.savedViews',
  range: 'pulse.v1.range',
  usageMeter: 'pulse.v1.usageMeter',
  feedback: 'pulse.v1.feedback',
  onboarded: 'pulse.v1.onboarded',
} as const;

function getStore(): Storage | null {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return null;
    return window.localStorage;
  } catch {
    return null;
  }
}

export function readJSON<T>(key: string, fallback: T, validate?: (value: unknown) => value is T): T {
  const store = getStore();
  if (!store) return fallback;
  try {
    const raw = store.getItem(key);
    if (raw == null) return fallback;
    const parsed: unknown = JSON.parse(raw);
    if (validate && !validate(parsed)) return fallback;
    return parsed as T;
  } catch {
    return fallback;
  }
}

/** Persist a JSON value. Returns false when storage is unavailable, blocked or full. */
export function writeJSON(key: string, value: unknown): boolean {
  const store = getStore();
  if (!store) return false;
  try {
    store.setItem(key, JSON.stringify(value));
    return true;
  } catch {
    /* storage may be unavailable or full — local persistence is best-effort */
    return false;
  }
}

export function removeKey(key: string): void {
  const store = getStore();
  if (!store) return;
  try {
    store.removeItem(key);
  } catch {
    /* ignore */
  }
}

/** Remove every Pulse local key (used by explicit "reset local data" actions). */
export function clearPulseLocal(): string[] {
  const store = getStore();
  if (!store) return [];
  const removed: string[] = [];
  for (let i = store.length - 1; i >= 0; i--) {
    const key = store.key(i);
    if (key && key.startsWith('pulse.v1.')) {
      store.removeItem(key);
      removed.push(key);
    }
  }
  return removed;
}

/* ------------------------------ validators ------------------------------- */

export function isThemePref(v: unknown): v is ThemePref {
  return (
    v === 'dark' ||
    v === 'light' ||
    v === 'system' ||
    v === 'ocean' ||
    v === 'forest' ||
    v === 'ember' ||
    v === 'plum' ||
    v === 'sand' ||
    v === 'paper'
  );
}

export function isStringRecord(v: unknown): v is Record<string, string> {
  return typeof v === 'object' && v !== null && !Array.isArray(v) && Object.values(v).every((x) => typeof x === 'string');
}

export function isStringArray(v: unknown): v is string[] {
  return Array.isArray(v) && v.every((x) => typeof x === 'string');
}

export function isBooleanArray(v: unknown): v is boolean[] {
  return Array.isArray(v) && v.every((x) => typeof x === 'boolean');
}

export function isRangeSelection(v: unknown): v is RangeSelection {
  if (typeof v !== 'object' || v === null) return false;
  const r = v as Record<string, unknown>;
  return typeof r.startDate === 'string' && typeof r.endDate === 'string';
}

/* ------------------------- persisted snapshot record ---------------------- */

export const PERSISTED_SNAPSHOT_VERSION = 1 as const;

export interface PersistedSnapshotRecord {
  v: typeof PERSISTED_SNAPSHOT_VERSION;
  fileName: string | null;
  importedAt: string;
  snapshot: PulseSnapshot;
}

export interface DecodedPersistedSnapshot {
  fileName: string | null;
  importedAt: string;
  snapshot: PulseSnapshot;
}

/** Wrap a validated snapshot for browser storage. */
export function encodePersistedSnapshot(
  snapshot: PulseSnapshot,
  fileName: string | null,
  importedAt: string,
): PersistedSnapshotRecord {
  return {
    v: PERSISTED_SNAPSHOT_VERSION,
    fileName: fileName && fileName.trim() ? fileName.trim().slice(0, 200) : null,
    importedAt,
    snapshot,
  };
}

/**
 * Validate a stored snapshot envelope. Returns null for anything malformed or
 * from an incompatible version so a corrupt entry can never break startup —
 * the caller falls back to the built-in demo dataset.
 */
export function decodePersistedSnapshot(raw: unknown): DecodedPersistedSnapshot | null {
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) return null;
  const r = raw as Record<string, unknown>;
  if (r.v !== PERSISTED_SNAPSHOT_VERSION) return null;
  if (typeof r.importedAt !== 'string' || Number.isNaN(Date.parse(r.importedAt))) return null;
  const parsed = parseSnapshot(r.snapshot);
  if (!parsed.ok || !parsed.snapshot) return null;
  const fileName = typeof r.fileName === 'string' && r.fileName.trim().length > 0 ? r.fileName.trim().slice(0, 200) : null;
  return { fileName, importedAt: r.importedAt, snapshot: parsed.snapshot };
}
