import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import type {
  DataMode,
  PulseSnapshot,
  ResolvedTheme,
  ResourceType,
  SourceInfo,
  ThemeId,
  ThemePref,
  WorkspaceMeta,
} from '../lib/types';
import { DEFAULT_THEME, getThemeDef, resolveThemeId } from '../lib/themes';
import {
  MAX_CUSTOM_THEMES,
  CUSTOM_NAME_MAX,
  applyCustomPaletteToRoot,
  buildCustomPalette,
  customThemeId,
  newCustomThemeId,
  sanitizeCustomThemes,
  type CustomThemeDef,
  type CustomThemeDraft,
} from '../lib/customThemes';
import { DEFAULT_ALERT_PREFS, sanitizeAlertPrefs, type AlertPrefs } from '../lib/alerts';
import { DEMO_META, buildDemoSnapshot } from '../lib/demo';
import { deriveWorkspace, type RangeSelection, type WorkspaceModel } from '../lib/derive';
import { describeSource } from '../lib/sources';
import { MAX_SNAPSHOT_BYTES, serializeSnapshot, snapshotFileName } from '../lib/snapshot';
import { loadManualSnapshot } from '../lib/providers/manualSnapshotAdapter';
import {
  MAX_SAVED_SNAPSHOTS,
  STORAGE_KEYS,
  clearPulseLocal,
  decodePersistedSnapshot,
  decodeSnapshotLibrary,
  encodeSnapshotLibrary,
  isRangeSelection,
  isStringArray,
  isStringRecord,
  isThemePref,
  readJSON,
  removeKey,
  writeJSON,
  type SnapshotRecord,
} from '../lib/storage';
import { downloadTextFile } from '../hooks/download';
import {
  DEFAULT_FEEDBACK,
  getFeedbackPrefs,
  setFeedbackPrefs,
  triggerFeedback,
  type FeedbackPrefs,
} from '../lib/feedback';
import { useMediaQuery } from '../hooks/useMediaQuery';
import type { IncidentFilter } from '../router';
import { enumerateDays, utcDateOf } from '../lib/format';

/* -------------------------------------------------------------------------- */
/*  Types                                                                     */
/* -------------------------------------------------------------------------- */

export interface ResourceFiltersState {
  q: string;
  type: 'all' | ResourceType;
  env: 'all' | 'production' | 'preview';
  sort: 'project' | 'activity' | 'name';
  favoritesOnly: boolean;
  collapsed: string[];
}

export interface IncidentFilterState {
  filter: IncidentFilter;
  project: string; // 'all' | projectId
  q: string;
}

export interface SavedView {
  id: string;
  name: string;
  filters: Pick<ResourceFiltersState, 'q' | 'type' | 'env' | 'sort' | 'favoritesOnly'>;
  createdAt: string;
}

export interface ImportErrorState {
  fileName: string;
  message: string;
  details: string[];
}

export interface Toast {
  id: number;
  message: string;
  tone: 'success' | 'info' | 'error' | 'warning';
}

interface DatasetState {
  snapshot: PulseSnapshot;
  meta: WorkspaceMeta | null;
  source: SourceInfo;
}

interface AppContextValue {
  /* theme */
  themePref: ThemePref;
  /** Concrete preset id in use (System resolves to 'dark' or 'light'). */
  themeId: ThemeId;
  resolvedTheme: ResolvedTheme;
  setThemePref: (pref: ThemePref) => void;
  toggleTheme: () => void;
  customThemes: CustomThemeDef[];
  saveCustomTheme: (draft: CustomThemeDraft, editId?: string | null) => CustomThemeDef;
  deleteCustomTheme: (id: string) => void;
  /* sidebar */
  sidebarCollapsed: boolean;
  toggleSidebar: () => void;
  /* layout */
  isMobile: boolean;
  isTablet: boolean;
  /* data */
  snapshot: PulseSnapshot;
  meta: WorkspaceMeta | null;
  source: SourceInfo;
  dataMode: DataMode;
  model: WorkspaceModel;
  range: RangeSelection;
  setRange: (range: RangeSelection) => void;
  resetRange: () => void;
  importError: ImportErrorState | null;
  dismissImportError: () => void;
  importSnapshotFile: (file: File) => Promise<boolean>;
  importSnapshotText: (text: string, fileName?: string | null, name?: string | null) => boolean;
  exportSnapshot: () => void;
  resetToDemo: () => void;
  snapshots: SnapshotRecord[];
  activeSnapshotId: string | null;
  activateSnapshot: (id: string) => void;
  renameSnapshot: (id: string, name: string) => void;
  deleteSnapshot: (id: string) => void;
  /* local user data */
  notes: Record<string, string>;
  setNote: (id: string, text: string) => void;
  favorites: string[];
  toggleFavorite: (id: string) => void;
  acks: Record<string, { at: string }>;
  toggleAck: (incidentId: string) => void;
  checks: Record<string, boolean[]>;
  getChecks: (incidentId: string, total: number) => boolean[];
  toggleCheck: (incidentId: string, index: number, total: number) => void;
  savedViews: SavedView[];
  saveView: (name: string, filters: SavedView['filters']) => void;
  deleteView: (id: string) => void;
  resourceFilters: ResourceFiltersState;
  setResourceFilters: (patch: Partial<ResourceFiltersState>) => void;
  incidentFilters: IncidentFilterState;
  setIncidentFilters: (patch: Partial<IncidentFilterState>) => void;
  selectedMeter: string;
  setSelectedMeter: (id: string) => void;
  clearLocalUserData: () => void;
  /* feedback & onboarding */
  feedback: FeedbackPrefs;
  setFeedback: (patch: Partial<FeedbackPrefs>) => void;
  tourOpen: boolean;
  openTour: () => void;
  closeTour: () => void;
  reduceMotion: boolean;
  setReduceMotion: (on: boolean) => void;
  alertPrefs: AlertPrefs;
  setAlertPrefs: (patch: Partial<AlertPrefs>) => void;
  /* ui */
  paletteOpen: boolean;
  setPaletteOpen: (open: boolean) => void;
  notificationsOpen: boolean;
  setNotificationsOpen: (open: boolean) => void;
  moreOpen: boolean;
  setMoreOpen: (open: boolean) => void;
  toasts: Toast[];
  pushToast: (message: string, tone?: Toast['tone']) => void;
  dismissToast: (id: number) => void;
}

const AppContext = createContext<AppContextValue | null>(null);

export const DEFAULT_RESOURCE_FILTERS: ResourceFiltersState = {
  q: '',
  type: 'all',
  env: 'all',
  sort: 'project',
  favoritesOnly: false,
  collapsed: [],
};

export const DEFAULT_INCIDENT_FILTERS: IncidentFilterState = { filter: 'all', project: 'all', q: '' };

function fullRange(snapshot: PulseSnapshot): RangeSelection {
  const days = enumerateDays(snapshot.start, snapshot.end);
  return { startDate: days[0] ?? utcDateOf(snapshot.start), endDate: days.at(-1) ?? utcDateOf(snapshot.end) };
}

function demoDataset(): DatasetState {
  const snapshot = buildDemoSnapshot();
  return { snapshot, meta: DEMO_META, source: describeSource({ mode: 'demo', snapshot }) };
}

const SESSION_ONLY_NOTE =
  'A local snapshot kept in memory for this tab only because browser storage is unavailable or full. Reloading clears it.';

function datasetFromRecord(record: SnapshotRecord): DatasetState | null {
  const result = loadManualSnapshot(record.snapshot, { fileName: record.fileName, importedAt: record.importedAt });
  if (!result.ok || !result.payload) return null;
  return { snapshot: result.payload.snapshot, meta: result.payload.meta, source: result.payload.source };
}

interface RestoredLibrary {
  dataset: DatasetState;
  items: SnapshotRecord[];
  activeId: string | null;
}

function snapshotNameFrom(fileName: string | null | undefined, fallback = 'Imported snapshot'): string {
  const base = (fileName ?? '').replace(/\.json$/i, '').trim();
  return (base || fallback).slice(0, 40);
}

/** Restore the snapshot library (v2), migrating a legacy single snapshot if needed. */
function restoreLibrary(): RestoredLibrary {
  const rawLib = readJSON<unknown>(STORAGE_KEYS.snapshots, null);
  if (rawLib !== null) {
    const lib = decodeSnapshotLibrary(rawLib);
    if (lib) {
      const active = lib.activeId ? lib.items.find((x) => x.id === lib.activeId) ?? null : null;
      if (active) {
        const ds = datasetFromRecord(active);
        if (ds) return { dataset: ds, items: lib.items, activeId: active.id };
      }
      return { dataset: demoDataset(), items: lib.items, activeId: null };
    }
    removeKey(STORAGE_KEYS.snapshots);
  }

  // Legacy single-snapshot record (pulse.v1.snapshot) -> one-item library.
  const legacyRaw = readJSON<unknown>(STORAGE_KEYS.snapshot, null);
  if (legacyRaw !== null) {
    const decoded = decodePersistedSnapshot(legacyRaw);
    if (decoded) {
      const id = 'snap-' + Date.now().toString(36);
      const item: SnapshotRecord = {
        id,
        name: snapshotNameFrom(decoded.fileName),
        fileName: decoded.fileName,
        importedAt: decoded.importedAt,
        snapshot: decoded.snapshot,
      };
      const ds = datasetFromRecord(item);
      if (ds) {
        const library = encodeSnapshotLibrary(id, [item]);
        if (
          writeJSON(STORAGE_KEYS.snapshots, library) &&
          JSON.stringify(readJSON<unknown>(STORAGE_KEYS.snapshots, null)) === JSON.stringify(library)
        ) {
          removeKey(STORAGE_KEYS.snapshot);
        }
        return { dataset: ds, items: [item], activeId: id };
      }
    }
    removeKey(STORAGE_KEYS.snapshot);
  }
  return { dataset: demoDataset(), items: [], activeId: null };
}

function uniqueSnapshotName(base: string, items: SnapshotRecord[]): string {
  const clean = base.trim().slice(0, 40) || 'Imported snapshot';
  if (!items.some((x) => x.name === clean)) return clean;
  for (let i = 2; i < 100; i++) {
    const suffix = ' (' + i + ')';
    const candidate = clean.slice(0, 40 - suffix.length) + suffix;
    if (!items.some((x) => x.name === candidate)) return candidate;
  }
  return clean.slice(0, 34) + ' ' + Date.now().toString(36).slice(-4);
}

function sanitizeResourceFilters(raw: unknown): ResourceFiltersState {
  if (typeof raw !== 'object' || raw === null) return DEFAULT_RESOURCE_FILTERS;
  const r = raw as Record<string, unknown>;
  return {
    q: typeof r.q === 'string' ? r.q : '',
    type: r.type === 'worker' || r.type === 'kv' || r.type === 'd1' ? r.type : 'all',
    env: r.env === 'production' || r.env === 'preview' ? r.env : 'all',
    sort: r.sort === 'activity' || r.sort === 'name' ? r.sort : 'project',
    favoritesOnly: r.favoritesOnly === true,
    collapsed: isStringArray(r.collapsed) ? r.collapsed : [],
  };
}

function sanitizeIncidentFilters(raw: unknown): IncidentFilterState {
  if (typeof raw !== 'object' || raw === null) return DEFAULT_INCIDENT_FILTERS;
  const r = raw as Record<string, unknown>;
  return {
    filter: r.filter === 'open' || r.filter === 'resolved' ? r.filter : 'all',
    project: typeof r.project === 'string' ? r.project : 'all',
    q: typeof r.q === 'string' ? r.q : '',
  };
}

function sanitizeSavedViews(raw: unknown): SavedView[] {
  if (!Array.isArray(raw)) return [];
  const out: SavedView[] = [];
  for (const item of raw) {
    if (typeof item !== 'object' || item === null) continue;
    const v = item as Record<string, unknown>;
    if (typeof v.id !== 'string' || typeof v.name !== 'string' || typeof v.filters !== 'object' || v.filters === null) continue;
    const f = sanitizeResourceFilters(v.filters);
    out.push({
      id: v.id,
      name: v.name,
      filters: { q: f.q, type: f.type, env: f.env, sort: f.sort, favoritesOnly: f.favoritesOnly },
      createdAt: typeof v.createdAt === 'string' ? v.createdAt : new Date().toISOString(),
    });
  }
  return out;
}

function sanitizeAcks(raw: unknown): Record<string, { at: string }> {
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) return {};
  const out: Record<string, { at: string }> = {};
  for (const [k, v] of Object.entries(raw as Record<string, unknown>)) {
    if (typeof v === 'object' && v !== null && typeof (v as { at?: unknown }).at === 'string') {
      out[k] = { at: (v as { at: string }).at };
    }
  }
  return out;
}

function sanitizeChecks(raw: unknown): Record<string, boolean[]> {
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) return {};
  const out: Record<string, boolean[]> = {};
  for (const [k, v] of Object.entries(raw as Record<string, unknown>)) {
    if (Array.isArray(v)) out[k] = v.map((x) => x === true);
  }
  return out;
}

/* -------------------------------------------------------------------------- */

export function AppProvider({ children }: { children: ReactNode }) {
  /* ------------------------------- theme ---------------------------------- */
  const [customThemes, setCustomThemes] = useState<CustomThemeDef[]>(() => sanitizeCustomThemes(readJSON<unknown>(STORAGE_KEYS.customThemes, [])));
  const [themePref, setThemePrefState] = useState<ThemePref>(() => {
    const stored = readJSON<ThemePref | null>(STORAGE_KEYS.theme, null, (v): v is ThemePref => isThemePref(v));
    if (stored) {
      const cid = customThemeId(stored);
      if (cid && !customThemes.some((t) => t.id === cid)) return DEFAULT_THEME;
      return stored;
    }
    return DEFAULT_THEME;
  });
  const systemDark = useMediaQuery('(prefers-color-scheme: dark)');
  const activeCustomId = customThemeId(themePref);
  const activeCustom = activeCustomId ? customThemes.find((t) => t.id === activeCustomId) ?? null : null;
  const themeId: ThemeId = activeCustom ? (activeCustom.mode === 'dark' ? 'dark' : 'light') : customThemeId(themePref) ? DEFAULT_THEME : resolveThemeId(themePref, systemDark);
  const resolvedTheme: ResolvedTheme = activeCustom ? activeCustom.mode : getThemeDef(themeId).mode;
  const customPalette = useMemo(() => (activeCustom ? buildCustomPalette(activeCustom) : null), [activeCustom]);

  /* --------------------------- feedback & tour ----------------------------- */
  const [feedback, setFeedbackState] = useState<FeedbackPrefs>(() => getFeedbackPrefs());
  const setFeedback = useCallback((patch: Partial<FeedbackPrefs>) => {
    setFeedbackState(setFeedbackPrefs(patch));
  }, []);
  const [tourOpen, setTourOpen] = useState<boolean>(
    () => readJSON<boolean>(STORAGE_KEYS.onboarded, false, (v): v is boolean => typeof v === 'boolean') !== true,
  );
  const openTour = useCallback(() => setTourOpen(true), []);
  const closeTour = useCallback(() => {
    setTourOpen(false);
    writeJSON(STORAGE_KEYS.onboarded, true);
  }, []);

  const [reduceMotion, setReduceMotionState] = useState<boolean>(() =>
    readJSON<boolean>(STORAGE_KEYS.reduceMotion, false, (v): v is boolean => typeof v === 'boolean'),
  );
  const setReduceMotion = useCallback((on: boolean) => {
    setReduceMotionState(on);
    writeJSON(STORAGE_KEYS.reduceMotion, on);
  }, []);

  const [alertPrefs, setAlertPrefsState] = useState<AlertPrefs>(() => sanitizeAlertPrefs(readJSON<unknown>(STORAGE_KEYS.alertPrefs, null)));
  const setAlertPrefs = useCallback((patch: Partial<AlertPrefs>) => {
    setAlertPrefsState((prev) => {
      const next = sanitizeAlertPrefs({ ...prev, ...patch });
      writeJSON(STORAGE_KEYS.alertPrefs, next);
      return next;
    });
  }, []);

  useEffect(() => {
    const root = document.documentElement;
    root.dataset.theme = resolvedTheme;
    root.dataset.themeId = activeCustom ? 'custom' : themeId;
    root.dataset.reduceMotion = reduceMotion ? 'true' : 'false';
    const meta = document.querySelector('meta[name="theme-color"]');
    if (meta) meta.setAttribute('content', customPalette ? customPalette.themeColor : getThemeDef(themeId).themeColor);
    applyCustomPaletteToRoot(customPalette);
  }, [resolvedTheme, themeId, activeCustom, customPalette, reduceMotion]);

  const setThemePref = useCallback((pref: ThemePref) => {
    setThemePrefState(pref);
    writeJSON(STORAGE_KEYS.theme, pref);
  }, []);
  const toggleTheme = useCallback(() => {
    // Quick toggle jumps between the two original Pulse identities.
    setThemePref(resolvedTheme === 'dark' ? 'light' : 'dark');
  }, [resolvedTheme, setThemePref]);

  const saveCustomTheme = useCallback(
    (draft: CustomThemeDraft, editId?: string | null): CustomThemeDef => {
      const now = new Date().toISOString();
      const clean: CustomThemeDraft = {
        name: draft.name.trim().slice(0, CUSTOM_NAME_MAX) || 'My theme',
        base: draft.base,
        mode: draft.mode,
        surface: draft.surface.toUpperCase(),
        accent: draft.accent.toUpperCase(),
      };
      const existing = editId ? customThemes.find((t) => t.id === editId) ?? null : null;
      const def: CustomThemeDef = existing
        ? { ...existing, ...clean, updatedAt: now }
        : { id: newCustomThemeId(), ...clean, createdAt: now, updatedAt: now };
      const next = existing ? customThemes.map((t) => (t.id === def.id ? def : t)) : [...customThemes, def].slice(-MAX_CUSTOM_THEMES);
      setCustomThemes(next);
      writeJSON(STORAGE_KEYS.customThemes, next);
      const pref: ThemePref = `custom:${def.id}`;
      setThemePrefState(pref);
      writeJSON(STORAGE_KEYS.theme, pref);
      return def;
    },
    [customThemes],
  );

  const deleteCustomTheme = useCallback(
    (id: string) => {
      const next = customThemes.filter((t) => t.id !== id);
      setCustomThemes(next);
      writeJSON(STORAGE_KEYS.customThemes, next);
      if (themePref === `custom:${id}`) {
        setThemePrefState(DEFAULT_THEME);
        writeJSON(STORAGE_KEYS.theme, DEFAULT_THEME);
      }
    },
    [customThemes, themePref],
  );

  /* ------------------------------ layout ---------------------------------- */
  const isMobile = useMediaQuery('(max-width: 767px)');
  const isTablet = useMediaQuery('(min-width: 768px) and (max-width: 1199px)');

  const [sidebarStored, setSidebarStored] = useState<'collapsed' | 'expanded' | null>(() =>
    readJSON<'collapsed' | 'expanded' | null>(STORAGE_KEYS.sidebar, null, (v): v is 'collapsed' | 'expanded' => v === 'collapsed' || v === 'expanded'),
  );
  const sidebarCollapsed = sidebarStored === null ? resolvedTheme === 'dark' : sidebarStored === 'collapsed';
  const toggleSidebar = useCallback(() => {
    setSidebarStored((prev) => {
      const current = prev === null ? sidebarCollapsed : prev === 'collapsed';
      const next = current ? 'expanded' : 'collapsed';
      writeJSON(STORAGE_KEYS.sidebar, next);
      return next;
    });
  }, [sidebarCollapsed]);

  /* ------------------------------- dataset -------------------------------- */
  const initialLibRef = useRef<RestoredLibrary | null>(null);
  if (initialLibRef.current === null) initialLibRef.current = restoreLibrary();
  const initialLib = initialLibRef.current;
  const [dataset, setDataset] = useState<DatasetState>(initialLib.dataset);
  const [snapshots, setSnapshots] = useState<SnapshotRecord[]>(initialLib.items);
  const [activeSnapshotId, setActiveSnapshotId] = useState<string | null>(initialLib.activeId);
  const [importError, setImportError] = useState<ImportErrorState | null>(null);

  const [rangeStored, setRangeStored] = useState<RangeSelection>(() =>
    readJSON<RangeSelection>(STORAGE_KEYS.range, fullRange(initialLib.dataset.snapshot), isRangeSelection),
  );

  const setRange = useCallback((next: RangeSelection) => {
    setRangeStored(next);
    writeJSON(STORAGE_KEYS.range, next);
  }, []);
  const resetRange = useCallback(() => {
    setRange(fullRange(dataset.snapshot));
  }, [dataset.snapshot, setRange]);

  const model = useMemo(
    () =>
      deriveWorkspace({
        snapshot: dataset.snapshot,
        meta: dataset.meta,
        source: dataset.source,
        range: rangeStored,
      }),
    [dataset, rangeStored],
  );

  const dismissImportError = useCallback(() => setImportError(null), []);
  const toastSeq = useRef(0);

  const pushToast = useCallback((message: string, tone: Toast['tone'] = 'success') => {
    const id = ++toastSeq.current;
    setToasts((prev) => [...prev.slice(-3), { id, message, tone }]);
    if (tone === 'success') triggerFeedback('success');
    else if (tone === 'error') triggerFeedback('error');
    else if (tone === 'warning') triggerFeedback('warning');
    window.setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 4600);
  }, []);

  const applyFullRange = useCallback((snapshot: PulseSnapshot) => {
    const next = fullRange(snapshot);
    setRangeStored(next);
    writeJSON(STORAGE_KEYS.range, next);
  }, []);

  const persistLibrary = useCallback(
    (items: SnapshotRecord[], activeId: string | null): boolean =>
      writeJSON(STORAGE_KEYS.snapshots, encodeSnapshotLibrary(activeId, items)),
    [],
  );

  const commitSnapshot = useCallback(
    (raw: unknown, fileName: string | null, nameOverride: string | null): boolean => {
      const result = loadManualSnapshot(raw, { fileName });
      if (!result.ok || !result.payload) {
        setImportError({
          fileName: fileName ?? 'snapshot',
          message: result.error?.message ?? 'Import rejected. Your current data was not changed.',
          details: result.error?.details ?? [],
        });
        triggerFeedback('error');
        return false;
      }
      if (snapshots.length >= MAX_SAVED_SNAPSHOTS) {
        setImportError({
          fileName: fileName ?? 'snapshot',
          message: `Snapshot library is full (${MAX_SAVED_SNAPSHOTS} saved snapshots). Delete one in Settings before importing another.`,
          details: [],
        });
        triggerFeedback('error');
        return false;
      }
      const payload = result.payload;
      const importedAt = payload.source.importedAt ?? new Date().toISOString();
      const name = uniqueSnapshotName(nameOverride?.trim() || snapshotNameFrom(fileName), snapshots);
      const id = 'snap-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 5);
      const record: SnapshotRecord = { id, name, fileName: fileName ?? null, importedAt, snapshot: payload.snapshot };
      const items = [...snapshots, record].slice(-MAX_SAVED_SNAPSHOTS);
      const persisted = persistLibrary(items, id);
      removeKey(STORAGE_KEYS.snapshot);
      const source = persisted ? payload.source : { ...payload.source, description: SESSION_ONLY_NOTE };
      setSnapshots(items);
      setActiveSnapshotId(id);
      setDataset({ snapshot: payload.snapshot, meta: payload.meta, source });
      setImportError(null);
      applyFullRange(payload.snapshot);
      pushToast(
        persisted
          ? `Imported ${fileName ?? name} - saved in snapshot library (${items.length})`
          : `Imported ${fileName ?? name} - kept for this tab only (storage unavailable or full)`,
        persisted ? 'success' : 'warning',
      );
      return true;
    },
    [applyFullRange, persistLibrary, pushToast, snapshots],
  );

  const importSnapshotText = useCallback(
    (text: string, fileName: string | null = null, name: string | null = null): boolean => {
      const bytes = new Blob([text]).size;
      if (bytes > MAX_SNAPSHOT_BYTES) {
        setImportError({
          fileName: fileName ?? 'snapshot',
          message: 'Import rejected - the file is larger than 10 MB. Your current data was not changed.',
          details: [`${fileName ?? 'This file'} is ${(bytes / (1024 * 1024)).toFixed(1)} MB.`],
        });
        triggerFeedback('error');
        return false;
      }
      let raw: unknown;
      try {
        raw = JSON.parse(text);
      } catch (err) {
        setImportError({
          fileName: fileName ?? 'snapshot',
          message: 'Import rejected - the file is not valid JSON. Your current data was not changed.',
          details: [err instanceof Error ? err.message : String(err)],
        });
        triggerFeedback('error');
        return false;
      }
      return commitSnapshot(raw, fileName, name);
    },
    [commitSnapshot],
  );

  const importSnapshotFile = useCallback(
    async (file: File): Promise<boolean> => {
      if (file.size > MAX_SNAPSHOT_BYTES) {
        setImportError({
          fileName: file.name,
          message: 'Import rejected - the file is larger than 10 MB. Your current data was not changed.',
          details: [`${file.name} is ${(file.size / (1024 * 1024)).toFixed(1)} MB.`],
        });
        triggerFeedback('error');
        return false;
      }
      let text: string;
      try {
        text = await file.text();
      } catch (err) {
        setImportError({
          fileName: file.name,
          message: 'Import rejected - the file could not be read. Your current data was not changed.',
          details: [err instanceof Error ? err.message : String(err)],
        });
        triggerFeedback('error');
        return false;
      }
      return importSnapshotText(text, file.name, null);
    },
    [importSnapshotText],
  );

  const activateSnapshot = useCallback(
    (id: string) => {
      const record = snapshots.find((s) => s.id === id);
      if (!record) return;
      const ds = datasetFromRecord(record);
      if (!ds) {
        pushToast('That snapshot could not be loaded', 'error');
        return;
      }
      const persisted = persistLibrary(snapshots, id);
      setDataset(persisted ? ds : { ...ds, source: { ...ds.source, description: SESSION_ONLY_NOTE } });
      setActiveSnapshotId(id);
      setImportError(null);
      applyFullRange(ds.snapshot);
      pushToast(`Switched to ${record.name}`, 'success');
    },
    [applyFullRange, persistLibrary, pushToast, snapshots],
  );

  const renameSnapshot = useCallback(
    (id: string, name: string) => {
      const clean = name.trim().slice(0, 40);
      if (!clean || !snapshots.some((s) => s.id === id)) return;
      const next = snapshots.map((s) => (s.id === id ? { ...s, name: clean } : s));
      setSnapshots(next);
      persistLibrary(next, activeSnapshotId);
      pushToast('Snapshot renamed', 'success');
    },
    [activeSnapshotId, persistLibrary, pushToast, snapshots],
  );

  const deleteSnapshot = useCallback(
    (id: string) => {
      const target = snapshots.find((s) => s.id === id);
      if (!target) return;
      const next = snapshots.filter((s) => s.id !== id);
      setSnapshots(next);
      setImportError(null);
      if (activeSnapshotId === id) {
        const fallback = next.at(-1) ?? null;
        const ds = fallback ? datasetFromRecord(fallback) : null;
        if (fallback && ds) {
          const persisted = persistLibrary(next, fallback.id);
          setActiveSnapshotId(fallback.id);
          setDataset(persisted ? ds : { ...ds, source: { ...ds.source, description: SESSION_ONLY_NOTE } });
          applyFullRange(ds.snapshot);
          pushToast(`Deleted ${target.name} - switched to ${fallback.name}`, 'info');
          return;
        }
        const demo = demoDataset();
        persistLibrary(next, null);
        setActiveSnapshotId(null);
        setDataset(demo);
        applyFullRange(demo.snapshot);
        pushToast(`Deleted ${target.name} - back to demo data`, 'info');
        return;
      }
      persistLibrary(next, activeSnapshotId);
      pushToast(`Deleted ${target.name}`, 'info');
    },
    [activeSnapshotId, applyFullRange, persistLibrary, pushToast, snapshots],
  );

  const exportSnapshot = useCallback(() => {
    const text = serializeSnapshot(dataset.snapshot);
    const name = snapshotFileName(dataset.snapshot);
    downloadTextFile(name, text, 'application/json');
    pushToast(`Exported ${name} (valid Pulse snapshot JSON)`, 'success');
  }, [dataset.snapshot, pushToast]);

  const resetToDemo = useCallback(() => {
    const next = demoDataset();
    setDataset(next);
    setActiveSnapshotId(null);
    setImportError(null);
    applyFullRange(next.snapshot);
    persistLibrary(snapshots, null);
    pushToast('Switched to the built-in demo dataset - saved snapshots stay in your library', 'info');
  }, [applyFullRange, persistLibrary, pushToast, snapshots]);

  /* --------------------------- local user data ---------------------------- */
  const [notes, setNotes] = useState<Record<string, string>>(() =>
    readJSON<Record<string, string>>(STORAGE_KEYS.notes, {}, isStringRecord),
  );
  const setNote = useCallback((id: string, text: string) => {
    setNotes((prev) => {
      const next = { ...prev };
      if (text.trim() === '') delete next[id];
      else next[id] = text;
      writeJSON(STORAGE_KEYS.notes, next);
      return next;
    });
  }, []);

  const [favorites, setFavorites] = useState<string[]>(() => readJSON<string[]>(STORAGE_KEYS.favorites, [], isStringArray));
  const toggleFavorite = useCallback(
    (id: string) => {
      setFavorites((prev) => {
        const next = prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id];
        writeJSON(STORAGE_KEYS.favorites, next);
        pushToast(prev.includes(id) ? 'Removed from favorites' : 'Saved to favorites (local)', 'info');
        return next;
      });
    },
    [pushToast],
  );

  const [acks, setAcks] = useState<Record<string, { at: string }>>(() => sanitizeAcks(readJSON<unknown>(STORAGE_KEYS.ack, {})));
  const toggleAck = useCallback(
    (incidentId: string) => {
      setAcks((prev) => {
        const next = { ...prev };
        if (next[incidentId]) {
          delete next[incidentId];
          pushToast('Removed local acknowledgment', 'info');
        } else {
          next[incidentId] = { at: new Date().toISOString() };
          pushToast('Acknowledged locally on this device only', 'success');
        }
        writeJSON(STORAGE_KEYS.ack, next);
        return next;
      });
    },
    [pushToast],
  );

  const [checks, setChecks] = useState<Record<string, boolean[]>>(() => sanitizeChecks(readJSON<unknown>(STORAGE_KEYS.checks, {})));
  const getChecks = useCallback(
    (incidentId: string, total: number): boolean[] => {
      const stored = checks[incidentId] ?? [];
      return Array.from({ length: total }, (_, i) => stored[i] === true);
    },
    [checks],
  );
  const toggleCheck = useCallback((incidentId: string, index: number, total: number) => {
    setChecks((prev) => {
      const current = Array.from({ length: total }, (_, i) => prev[incidentId]?.[i] === true);
      current[index] = !current[index];
      const next = { ...prev, [incidentId]: current };
      writeJSON(STORAGE_KEYS.checks, next);
      return next;
    });
  }, []);

  const [savedViews, setSavedViews] = useState<SavedView[]>(() => sanitizeSavedViews(readJSON<unknown>(STORAGE_KEYS.savedViews, [])));
  const saveView = useCallback(
    (name: string, filters: SavedView['filters']) => {
      const view: SavedView = {
        id: 'view-' + Date.now().toString(36),
        name: name.trim().slice(0, 40) || 'Untitled view',
        filters,
        createdAt: new Date().toISOString(),
      };
      setSavedViews((prev) => {
        const next = [...prev, view];
        writeJSON(STORAGE_KEYS.savedViews, next);
        return next;
      });
      pushToast(`Saved view "${view.name}" locally`, 'success');
    },
    [pushToast],
  );
  const deleteView = useCallback(
    (id: string) => {
      setSavedViews((prev) => {
        const next = prev.filter((v) => v.id !== id);
        writeJSON(STORAGE_KEYS.savedViews, next);
        return next;
      });
      pushToast('Deleted saved view', 'info');
    },
    [pushToast],
  );

  const [resourceFilters, setResourceFiltersState] = useState<ResourceFiltersState>(() =>
    sanitizeResourceFilters(readJSON<unknown>(STORAGE_KEYS.resourceFilters, null)),
  );
  const setResourceFilters = useCallback((patch: Partial<ResourceFiltersState>) => {
    setResourceFiltersState((prev) => {
      const next = { ...prev, ...patch };
      writeJSON(STORAGE_KEYS.resourceFilters, next);
      return next;
    });
  }, []);

  const [incidentFilters, setIncidentFiltersState] = useState<IncidentFilterState>(() =>
    sanitizeIncidentFilters(readJSON<unknown>(STORAGE_KEYS.incidentFilters, null)),
  );
  const setIncidentFilters = useCallback((patch: Partial<IncidentFilterState>) => {
    setIncidentFiltersState((prev) => {
      const next = { ...prev, ...patch };
      writeJSON(STORAGE_KEYS.incidentFilters, next);
      return next;
    });
  }, []);

  const [selectedMeter, setSelectedMeterState] = useState<string>(() =>
    readJSON<string>(STORAGE_KEYS.usageMeter, 'workers-requests', (v): v is string => typeof v === 'string'),
  );
  const setSelectedMeter = useCallback((id: string) => {
    setSelectedMeterState(id);
    writeJSON(STORAGE_KEYS.usageMeter, id);
  }, []);

  const clearLocalUserData = useCallback(() => {
    clearPulseLocal();
    const next = demoDataset();
    setDataset(next);
    setImportError(null);
    const demoRange = fullRange(next.snapshot);
    setRangeStored(demoRange);
    setSnapshots([]);
    setActiveSnapshotId(null);
    setNotes({});
    setFavorites([]);
    setAcks({});
    setChecks({});
    setSavedViews([]);
    setResourceFiltersState(DEFAULT_RESOURCE_FILTERS);
    setIncidentFiltersState(DEFAULT_INCIDENT_FILTERS);
    setSelectedMeterState('workers-requests');
    setFeedbackState(setFeedbackPrefs({ ...DEFAULT_FEEDBACK }));
    removeKey(STORAGE_KEYS.feedback);
    setCustomThemes([]);
    setThemePrefState(DEFAULT_THEME);
    setAlertPrefsState({ ...DEFAULT_ALERT_PREFS });
    setReduceMotionState(false);
    pushToast('Cleared all local data, including snapshots, custom themes and preferences', 'info');
  }, [pushToast]);

  /* --------------------------------- ui ----------------------------------- */
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [notificationsOpen, setNotificationsOpen] = useState(false);
  const [moreOpen, setMoreOpen] = useState(false);
  const [toasts, setToasts] = useState<Toast[]>([]);
  const dismissToast = useCallback((id: number) => setToasts((prev) => prev.filter((t) => t.id !== id)), []);

  // Close transient overlays when the viewport switches to/from mobile.
  useEffect(() => {
    setMoreOpen(false);
    setNotificationsOpen(false);
  }, [isMobile]);

  const value: AppContextValue = {
    themePref,
    themeId,
    resolvedTheme,
    setThemePref,
    toggleTheme,
    customThemes,
    saveCustomTheme,
    deleteCustomTheme,
    sidebarCollapsed,
    toggleSidebar,
    isMobile,
    isTablet,
    snapshot: dataset.snapshot,
    meta: dataset.meta,
    source: dataset.source,
    dataMode: dataset.source.mode,
    model,
    range: { startDate: model.range.startDate, endDate: model.range.endDate },
    setRange,
    resetRange,
    importError,
    dismissImportError,
    importSnapshotFile,
    importSnapshotText,
    exportSnapshot,
    resetToDemo,
    snapshots,
    activeSnapshotId,
    activateSnapshot,
    renameSnapshot,
    deleteSnapshot,
    notes,
    setNote,
    favorites,
    toggleFavorite,
    acks,
    toggleAck,
    checks,
    getChecks,
    toggleCheck,
    savedViews,
    saveView,
    deleteView,
    resourceFilters,
    setResourceFilters,
    incidentFilters,
    setIncidentFilters,
    selectedMeter,
    setSelectedMeter,
    clearLocalUserData,
    feedback,
    setFeedback,
    tourOpen,
    openTour,
    closeTour,
    reduceMotion,
    setReduceMotion,
    alertPrefs,
    setAlertPrefs,
    paletteOpen,
    setPaletteOpen,
    notificationsOpen,
    setNotificationsOpen,
    moreOpen,
    setMoreOpen,
    toasts,
    pushToast,
    dismissToast,
  };

  return <AppContext.Provider value={value}>{children}</AppContext.Provider>;
}

export function useApp(): AppContextValue {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error('useApp must be used inside AppProvider');
  return ctx;
}
