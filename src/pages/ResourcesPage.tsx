import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Bookmark,
  BookmarkPlus,
  ChevronDown,
  ChevronRight,
  CircleCheck,
  CodeXml,
  Database,
  ExternalLink,
  Folder,
  Layers,
  Rocket,
  Search,
  SearchX,
  Server,
  SlidersHorizontal,
  Star,
  TriangleAlert,
  Trash2,
  X,
} from 'lucide-react';
import { useApp } from '../state/AppContext';
import { useDismiss } from '../hooks/useDismiss';
import { Modal } from '../components/ui/Modal';
import { MenuSelect } from '../components/ui/Menu';
import { ResourceGlyph } from '../components/icons/Glyphs';
import { Button, CopyButton, EmptyState, cx } from '../components/ui/Ui';
import { BarChart, Sparkline, type BarDatum } from '../components/charts/MiniCharts';
import { navigate, projectHref, type Route } from '../router';
import { envLabel, type ResourceRow } from '../lib/derive';
import {
  fmtCompact,
  fmtDay,
  fmtDayFull,
  fmtInt,
  fmtIstShort,
  fmtRangeLabel,
  pluralize,
} from '../lib/format';
import type { BindingDef, DataMode } from '../lib/types';
import type { ResourceFiltersState, SavedView } from '../state/AppContext';

type ResourceRoute = Extract<Route, { name: 'resources' }>;
type SortKey = ResourceFiltersState['sort'];

const TYPE_ORDER: Record<ResourceRow['type'], number> = { worker: 0, kv: 1, d1: 2 };
const TYPE_LABEL: Record<ResourceRow['type'], string> = { worker: 'Worker', kv: 'KV namespace', d1: 'D1 database' };

const SORT_OPTIONS: { value: SortKey; label: string }[] = [
  { value: 'project', label: 'Project order' },
  { value: 'activity', label: 'Most active' },
  { value: 'name', label: 'Name A–Z' },
];

function activityOf(r: ResourceRow): number {
  return r.activity.total ?? -1;
}

export function ResourcesPage({ route }: { route: ResourceRoute }) {
  const app = useApp();
  const { model, dataMode, resourceFilters: f, setResourceFilters, favorites, notes, savedViews, saveView, deleteView, isMobile, isTablet } = app;

  const groupFilter = route.group && ['portfolio', 'peek', 'flagmaster', 'mcp-atlas', 'unmapped'].includes(route.group) ? route.group : null;
  const useSheet = isMobile || isTablet;
  const [mobileFiltersOpen, setMobileFiltersOpen] = useState(false);
  const q = f.q.trim().toLowerCase();

  const projectName = (pid: string | null) => model.projects.find((p) => p.id === (pid ?? 'unmapped'))?.name ?? 'Unmapped';

  /* ------------------------------ filtering ------------------------------- */
  const baseFiltered = useMemo(() => {
    return model.resources.filter((r) => {
      if (groupFilter && (groupFilter === 'unmapped' ? r.projectId !== null : r.projectId !== groupFilter)) return false;
      if (f.env !== 'all' && r.env !== f.env) return false;
      if (f.favoritesOnly && !favorites.includes(r.id)) return false;
      if (q) {
        const hay = (r.name + ' ' + r.description + ' ' + projectName(r.projectId) + ' ' + r.type + ' ' + TYPE_LABEL[r.type]).toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [model.resources, groupFilter, f.env, f.favoritesOnly, favorites, q]);

  const typeCounts = useMemo(() => {
    const counts = { all: baseFiltered.length, worker: 0, kv: 0, d1: 0 };
    for (const r of baseFiltered) counts[r.type] += 1;
    return counts;
  }, [baseFiltered]);

  const filtered = useMemo(() => (f.type === 'all' ? baseFiltered : baseFiltered.filter((r) => r.type === f.type)), [baseFiltered, f.type]);

  /* ------------------------------- grouping ------------------------------- */
  const groups = useMemo(() => {
    const order = model.projects.map((p) => p.id);
    const map = new Map<string, ResourceRow[]>();
    for (const r of filtered) {
      const key = r.projectId ?? 'unmapped';
      if (!map.has(key)) map.set(key, []);
      map.get(key)!.push(r);
    }
    let keys = [...map.keys()];
    const rowSort = (a: ResourceRow, b: ResourceRow) => {
      if (f.sort === 'name') return a.name.localeCompare(b.name);
      if (f.sort === 'activity') return activityOf(b) - activityOf(a) || a.name.localeCompare(b.name);
      return TYPE_ORDER[a.type] - TYPE_ORDER[b.type] || a.name.localeCompare(b.name) || activityOf(b) - activityOf(a);
    };
    const totalOf = (key: string) => (map.get(key) ?? []).reduce((acc, r) => acc + Math.max(0, r.activity.total ?? 0), 0);
    if (f.sort === 'name') keys.sort((a, b) => projectName(a).localeCompare(projectName(b)));
    else if (f.sort === 'activity') keys.sort((a, b) => totalOf(b) - totalOf(a) || order.indexOf(a) - order.indexOf(b));
    else keys.sort((a, b) => order.indexOf(a) - order.indexOf(b));
    return keys.map((key) => ({
      key,
      name: projectName(key),
      color: model.projects.find((p) => p.id === key)?.color ?? '#8A8F98',
      total: totalOf(key),
      rows: [...(map.get(key) ?? [])].sort(rowSort),
    }));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [filtered, f.sort, model.projects]);

  /* ------------------------------- selection ------------------------------ */
  const selected = route.sel ? model.resourceById[route.sel] ?? null : null;
  const firstVisible = groups[0]?.rows[0] ?? null;
  const inspected = useSheet ? selected : selected ?? firstVisible;

  const hrefFor = (sel: string | null) => {
    const p = new URLSearchParams();
    if (sel) p.set('sel', sel);
    if (groupFilter) p.set('group', groupFilter);
    const s = p.toString();
    return '#/resources' + (s ? '?' + s : '');
  };
  const selectResource = (id: string) => navigate(hrefFor(id), { replace: true });

  // When deep-linked to a resource outside the viewport, bring its row into view.
  useEffect(() => {
    if (!route.sel || useSheet) return;
    const selector = '[data-res-id="' + route.sel.replace(/"/g, '\\"') + '"]';
    document.querySelector<HTMLElement>(selector)?.scrollIntoView({ block: 'nearest' });
  }, [route.sel, useSheet]);
  const clearSelection = () => navigate(groupFilter ? `#/resources?group=${groupFilter}` : '#/resources', { replace: true });

  const hasActiveFilters = Boolean(q || f.type !== 'all' || f.env !== 'all' || f.favoritesOnly || groupFilter);
  const clearFilters = () => {
    setResourceFilters({ q: '', type: 'all', env: 'all', favoritesOnly: false });
    if (groupFilter) navigate('#/resources', { replace: true });
  };

  const toggleGroup = (key: string) => {
    const collapsed = f.collapsed.includes(key) ? f.collapsed.filter((k) => k !== key) : [...f.collapsed, key];
    setResourceFilters({ collapsed });
  };

  const kvRowTotal = model.totals.kvOps;

  return (
    <div className="page res-page">
      <div className="page-head">
        <div className="page-head-main">
          <h1 className="page-title">Resources</h1>
          <p className="page-sub">Manage your Workers, KV namespaces, and D1 databases.</p>
        </div>
        <div className="page-head-actions">
          <span className={cx('data-source-chip', dataMode === 'demo' ? 'is-demo' : 'is-snapshot')}>
            {favorites.filter((id) => model.resourceById[id]).length} favorites · {Object.keys(notes).length} notes
          </span>
        </div>
      </div>

      {dataMode === 'snapshot' && (
        <div className="notice notice-info">
          <span className="notice-icon">
            <Layers size={16} aria-hidden="true" />
          </span>
          <span>
            <strong>Snapshot import:</strong> only Worker rows carry names. {kvRowTotal > 0 ? `${fmtInt(kvRowTotal)} KV operations in this range are account-level totals and can’t be split into namespaces, so KV namespaces and D1 databases aren’t listed.` : 'No KV namespaces are listed because KV rows in snapshots don’t include namespace names.'} Workers are grouped by name prefix; anything else stays under Unmapped.
          </span>
        </div>
      )}

      <div className={cx('res-layout', !inspected && 'no-inspector')}>
        <div className="res-left">
          {/* ------------------------------ Toolbar --------------------------- */}
          <div className="card res-toolbar">
            <div className="res-toolbar-row">
              <div className="field res-search">
                <span className="field-icon">
                  <Search size={18} aria-hidden="true" />
                </span>
                <input
                  className="input"
                  type="search"
                  placeholder="Search resources…"
                  aria-label="Search resources"
                  value={f.q}
                  onChange={(e) => setResourceFilters({ q: e.target.value })}
                />
                {f.q && (
                  <button type="button" className="field-clear" aria-label="Clear resource search" onClick={() => setResourceFilters({ q: '' })}>
                    <X size={16} aria-hidden="true" />
                  </button>
                )}
              </div>
              <div className="type-pills" role="group" aria-label="Filter by resource type">
                <button type="button" className={cx('type-pill', f.type === 'all' && 'is-active')} aria-pressed={f.type === 'all'} onClick={() => setResourceFilters({ type: 'all' })}>
                  All <span className="type-pill-count">{typeCounts.all}</span>
                </button>
                <button type="button" className={cx('type-pill', f.type === 'worker' && 'is-active')} aria-pressed={f.type === 'worker'} onClick={() => setResourceFilters({ type: 'worker' })}>
                  <CodeXml size={16} aria-hidden="true" /> Workers <span className="type-pill-count">{typeCounts.worker}</span>
                </button>
                <button type="button" className={cx('type-pill', f.type === 'kv' && 'is-active')} aria-pressed={f.type === 'kv'} onClick={() => setResourceFilters({ type: 'kv' })}>
                  <Layers size={16} aria-hidden="true" /> KV <span className="type-pill-count">{typeCounts.kv}</span>
                </button>
                <button type="button" className={cx('type-pill', f.type === 'd1' && 'is-active')} aria-pressed={f.type === 'd1'} onClick={() => setResourceFilters({ type: 'd1' })}>
                  <Database size={16} aria-hidden="true" /> D1 <span className="type-pill-count">{typeCounts.d1}</span>
                </button>
              </div>
              <button
                type="button"
                className={cx('res-filter-toggle', mobileFiltersOpen && 'is-open', (f.env !== 'all' || f.favoritesOnly) && 'has-active')}
                aria-expanded={mobileFiltersOpen}
                aria-controls="res-advanced-filters"
                onClick={() => setMobileFiltersOpen((v) => !v)}
              >
                <SlidersHorizontal size={16} aria-hidden="true" />
                Filters
                {(f.env !== 'all' || f.favoritesOnly) && <span className="res-filter-dot" aria-hidden="true" />}
              </button>
            </div>
            <div id="res-advanced-filters" className={cx('res-toolbar-row res-toolbar-row-2', mobileFiltersOpen && 'is-open')}>
              <MenuSelect
                ariaLabel="Filter by environment"
                value={f.env}
                onChange={(v) => setResourceFilters({ env: v })}
                leadingIcon={<Server size={16} aria-hidden="true" />}
                options={[
                  { value: 'all', label: 'All environments' },
                  { value: 'production', label: 'Production' },
                  { value: 'preview', label: 'Preview' },
                ]}
              />
              <MenuSelect ariaLabel="Sort resources" value={f.sort} onChange={(v) => setResourceFilters({ sort: v })} options={SORT_OPTIONS} />
              <button type="button" className={cx('pill-toggle', f.favoritesOnly && 'is-active')} aria-pressed={f.favoritesOnly} onClick={() => setResourceFilters({ favoritesOnly: !f.favoritesOnly })}>
                <Star size={15} aria-hidden="true" fill={f.favoritesOnly ? 'currentColor' : 'none'} />
                Favorites only
              </button>
              <span className="res-toolbar-spacer" />
              {groupFilter && (
                <button type="button" className="pill-toggle is-active" onClick={() => navigate('#/resources', { replace: true })} aria-label={`Remove project filter ${projectName(groupFilter)}`}>
                  <Folder size={15} aria-hidden="true" />
                  {projectName(groupFilter)}
                  <X size={14} aria-hidden="true" />
                </button>
              )}
              {hasActiveFilters && (
                <button type="button" className="link-btn res-clear-btn" onClick={clearFilters}>
                  Clear filters
                </button>
              )}
              <SavedViewsMenu savedViews={savedViews} saveView={saveView} deleteView={deleteView} current={{ q: f.q, type: f.type, env: f.env, sort: f.sort, favoritesOnly: f.favoritesOnly }} />
            </div>
          </div>

          {/* ------------------------------- List ----------------------------- */}
          <section className="card res-list-card" aria-label="Resources grouped by project">
            <div className="res-list-head" aria-hidden="true">
              <span>Resource</span>
              <span className="res-col-env">Environment</span>
              <span className="res-col-activity">7-day activity</span>
            </div>
            {groups.length === 0 ? (
              <EmptyState
                icon={<SearchX size={22} aria-hidden="true" />}
                title={model.resources.length === 0 ? 'No resources in this dataset' : 'No resources match these filters'}
                action={
                  hasActiveFilters ? (
                    <Button variant="secondary" onClick={clearFilters}>
                      Clear filters
                    </Button>
                  ) : undefined
                }
              >
                {model.resources.length === 0
                  ? 'This snapshot has no Worker rows, and snapshot imports do not list KV namespaces or D1 databases.'
                  : f.favoritesOnly && favorites.length === 0
                    ? 'You have no local favorites yet. Select a resource and choose Favorite to pin it here.'
                    : 'Try a different type, environment or search term.'}
              </EmptyState>
            ) : (
              <div className="res-groups">
                {groups.map((g) => {
                  const collapsed = f.collapsed.includes(g.key);
                  return (
                    <div key={g.key} className="res-group">
                      <button type="button" className="res-group-head" aria-expanded={!collapsed} onClick={() => toggleGroup(g.key)}>
                        <ChevronDown size={18} aria-hidden="true" className={cx('res-chev', collapsed && 'is-collapsed')} />
                        <Folder size={20} aria-hidden="true" className="res-folder" />
                        <span className="res-group-name">{g.name}</span>
                        <span className="res-group-count">{g.rows.length} {g.rows.length === 1 ? 'resource' : 'resources'}</span>
                        <span className="res-col-env res-group-dash" aria-hidden="true">—</span>
                        <span className="res-col-activity res-group-dash" aria-hidden="true">—</span>
                      </button>
                      {!collapsed && (
                        <ul className="res-rows">
                          {g.rows.map((r) => {
                            const isSel = inspected?.id === r.id;
                            return (
                              <li key={r.id}>
                                <button
                                  type="button"
                                  data-res-id={r.id}
                                  className={cx('res-row', isSel && 'is-selected')}
                                  aria-pressed={isSel}
                                  onClick={() => selectResource(r.id)}
                                >
                                  <span className={cx('res-tile', `res-tile-${r.type}`)} aria-hidden="true">
                                    <ResourceGlyph type={r.type} size={17} />
                                  </span>
                                  <span className="res-name-wrap">
                                    <span className="res-name">{r.name}</span>
                                    {favorites.includes(r.id) && <Star size={13} aria-label="Favorite" className="res-fav-mark" fill="currentColor" />}
                                    <span className="res-desc-inline">{r.description}</span>
                                  </span>
                                  <span className={cx('res-col-env res-env', `res-env-${r.env}`)}>
                                    <span className="state-dot" aria-hidden="true" />
                                    {envLabel(r.env)}
                                  </span>
                                  <span className="res-col-activity res-activity">
                                    {r.activity.state === 'missing' ? (
                                      <span className="res-activity-missing">Not tracked</span>
                                    ) : (
                                      <>
                                        <Sparkline values={r.activity.series} height={36} tone={r.activity.state === 'verified-zero' ? 'muted' : 'accent'} />
                                        <span className="res-activity-value">
                                          {r.activity.state === 'verified-zero' ? '0' : fmtCompact(r.activity.total ?? 0)}
                                        </span>
                                      </>
                                    )}
                                  </span>
                                </button>
                              </li>
                            );
                          })}
                        </ul>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
            {groups.length > 0 && (
              <div className="res-list-foot">
                <span>
                  Showing {filtered.length} of {model.resources.length} {pluralize(model.resources.length, 'resource')} · {fmtRangeLabel(model.range.startDate, model.range.endDate)} (UTC days)
                </span>
                <span className="res-list-foot-note">{dataMode === 'demo' ? 'Demo fixture metadata' : 'Derived from snapshot rows'}</span>
              </div>
            )}
          </section>
        </div>

        {/* ------------------------------ Inspector --------------------------- */}
        {inspected && !useSheet && (
          <aside className="res-inspector-wrap" aria-label="Resource inspector">
            <ResourceInspector resource={inspected} model={model} dataMode={dataMode} />
          </aside>
        )}
      </div>

      {useSheet && (
        <Modal open={Boolean(selected)} onClose={clearSelection} labelledBy="res-sheet-title" variant="sheet" className="resource-sheet">
          {selected && (
            <>
              <div className="sheet-grabber" aria-hidden="true" />
              <div className="resource-sheet-close">
                <button type="button" className="icon-btn" aria-label="Close resource details" onClick={clearSelection}>
                  <X size={18} aria-hidden="true" />
                </button>
              </div>
              <ResourceInspector resource={selected} model={model} dataMode={dataMode} titleId="res-sheet-title" />
            </>
          )}
        </Modal>
      )}
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/*  Saved views popover                                                       */
/* -------------------------------------------------------------------------- */

function viewSummary(v: SavedView['filters']): string {
  const parts: string[] = [];
  if (v.q) parts.push(`"${v.q}"`);
  if (v.type !== 'all') parts.push(TYPE_LABEL[v.type]);
  if (v.env !== 'all') parts.push(envLabel(v.env));
  if (v.favoritesOnly) parts.push('Favorites');
  if (v.sort !== 'project') parts.push(SORT_OPTIONS.find((s) => s.value === v.sort)?.label ?? v.sort);
  return parts.length > 0 ? parts.join(' · ') : 'All resources';
}

function SavedViewsMenu({
  savedViews,
  saveView,
  deleteView,
  current,
}: {
  savedViews: SavedView[];
  saveView: (name: string, filters: SavedView['filters']) => void;
  deleteView: (id: string) => void;
  current: SavedView['filters'];
}) {
  const { setResourceFilters, isMobile } = useApp();
  const [open, setOpen] = useState(false);
  const [name, setName] = useState('');
  const ref = useRef<HTMLDivElement>(null);
  useDismiss(ref, open, () => setOpen(false));
  return (
    <div className="menu-anchor saved-views-anchor" ref={ref}>
      <button type="button" className={cx('menu-select-btn saved-views-btn', open && 'is-open')} aria-haspopup="dialog" aria-expanded={open} onClick={() => setOpen((v) => !v)}>
        <span className="menu-leading">
          <Bookmark size={16} aria-hidden="true" />
        </span>
        <span className="menu-value">{isMobile ? 'Views' : 'Saved views'}</span>
        {savedViews.length > 0 && <span className="type-pill-count">{savedViews.length}</span>}
        <ChevronDown size={16} aria-hidden="true" className="menu-chev" />
      </button>
      {open && (
        <div className="popover saved-views-pop" role="dialog" aria-label="Saved views">
          <div className="popover-title">Saved views</div>
          <p className="popover-sub">Stored locally in this browser.</p>
          {savedViews.length === 0 ? (
            <p className="saved-empty">No saved views yet. Set filters, then save them here for one-click access.</p>
          ) : (
            <ul className="saved-list">
              {savedViews.map((v) => (
                <li key={v.id} className="saved-item">
                  <button
                    type="button"
                    className="saved-apply"
                    onClick={() => {
                      setResourceFilters({ ...v.filters });
                      setOpen(false);
                    }}
                  >
                    <span className="saved-name">{v.name}</span>
                    <span className="saved-sub">{viewSummary(v.filters)}</span>
                  </button>
                  <button type="button" className="icon-btn saved-del" aria-label={`Delete saved view ${v.name}`} onClick={() => deleteView(v.id)}>
                    <Trash2 size={15} aria-hidden="true" />
                  </button>
                </li>
              ))}
            </ul>
          )}
          <div className="popover-sep" />
          <form
            className="saved-form"
            onSubmit={(e) => {
              e.preventDefault();
              if (!name.trim()) return;
              saveView(name, current);
              setName('');
              setOpen(false);
            }}
          >
            <label className="saved-form-label" htmlFor="saved-view-name">
              Save current filters
            </label>
            <div className="saved-form-row">
              <input id="saved-view-name" className="input saved-input" type="text" placeholder="e.g. Preview resources" value={name} onChange={(e) => setName(e.target.value)} maxLength={40} />
              <Button type="submit" variant="primary" size="sm" icon={<BookmarkPlus size={15} aria-hidden="true" />} disabled={!name.trim()}>
                Save
              </Button>
            </div>
            <p className="saved-current">{viewSummary(current)}</p>
          </form>
        </div>
      )}
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/*  Resource inspector                                                        */
/* -------------------------------------------------------------------------- */

function ResourceInspector({
  resource: r,
  model,
  dataMode,
  titleId,
}: {
  resource: ResourceRow;
  model: ReturnType<typeof useApp>['model'];
  dataMode: DataMode;
  titleId?: string;
}) {
  const { favorites, toggleFavorite, notes, setNote, isMobile } = useApp();
  const noteRef = useRef<HTMLTextAreaElement>(null);
  const fav = favorites.includes(r.id);
  const project = model.projects.find((p) => p.id === (r.projectId ?? 'unmapped'));
  const mapped = r.projectId !== null;
  const workerBindings: BindingDef[] = r.type === 'worker' ? model.bindings.filter((b) => b.workerName === r.name) : [];
  const dependents: BindingDef[] = model.bindings.filter((b) => b.targetId === r.id);
  const deps = r.type === 'worker' ? workerBindings : dependents;
  const metDeps = deps.filter((b) => b.verified).length;

  const lastDeploy = r.type === 'worker' ? [...model.deployments].filter((d) => d.workerName === r.name).sort((a, b) => Date.parse(b.deployedAt) - Date.parse(a.deployedAt))[0] ?? null : null;

  const rangeLabel = model.range.label;
  const unit = r.activity.unit;

  const chartData: BarDatum[] = model.range.days.map((d, i) => ({
    key: d,
    label: fmtDay(d),
    tooltipLabel: fmtDayFull(d),
    value: r.activity.series[i] ?? 0,
  }));

  const focusNote = () => {
    noteRef.current?.focus();
    noteRef.current?.scrollIntoView({ block: 'center', behavior: 'smooth' });
  };

  const primaryAction = () => {
    if (mapped && r.type === 'worker') {
      return (
        <Button
          variant="primary"
          icon={<Rocket size={16} aria-hidden="true" />}
          onClick={() => navigate(projectHref(r.projectId!, { tab: 'deployments', env: r.env === 'preview' ? 'preview' : 'production' }))}
        >
          View deployments
        </Button>
      );
    }
    if (mapped) {
      return (
        <Button variant="primary" icon={<ExternalLink size={16} aria-hidden="true" />} onClick={() => navigate(projectHref(r.projectId!, { tab: 'bindings', env: r.env === 'preview' ? 'preview' : 'production' }))}>
          Open project
        </Button>
      );
    }
    return (
      <Button variant="primary" icon={<Star size={16} aria-hidden="true" />} onClick={focusNote}>
        Add note
      </Button>
    );
  };

  const totalLabel =
    r.activity.state === 'missing'
      ? 'Not tracked'
      : r.activity.state === 'verified-zero'
        ? `Verified zero · 0 ${unit}`
        : `${fmtInt(r.activity.total ?? 0)} ${unit}`;

  return (
    <div className="res-inspector card">
      <div className="res-insp-head">
        <span className={cx('res-insp-tile', `res-tile-${r.type}`)} aria-hidden="true">
          <ResourceGlyph type={r.type} size={26} />
        </span>
        <div className="res-insp-titles">
          <h2 id={titleId} className="res-insp-name">
            {r.name}
          </h2>
          <p className="res-insp-type">
            {TYPE_LABEL[r.type]}
            {r.env !== 'unknown' ? ` · ${envLabel(r.env)}` : mapped ? '' : ' · Unmapped'}
          </p>
        </div>
        <div className="res-insp-top-actions">
          <CopyButton text={r.name} label={`Copy name ${r.name}`} tip="Copy name" />
        </div>
      </div>

      <div className="res-insp-actions">
        <button type="button" className={cx('btn btn-secondary', fav && 'is-fav')} aria-pressed={fav} onClick={() => toggleFavorite(r.id)}>
          <span className="btn-icon">
            <Star size={16} aria-hidden="true" fill={fav ? 'currentColor' : 'none'} />
          </span>
          <span className="btn-label">{fav ? 'Favorited' : 'Favorite'}</span>
        </button>
        {primaryAction()}
      </div>

      <section className="res-insp-section" aria-labelledby="res-activity-title">
        <div className="res-insp-section-head">
          <h3 id="res-activity-title" className="res-insp-h3">
            Activity <span className="res-insp-h3-sub">(last 7 days)</span>
          </h3>
          <span className={cx('res-insp-total', r.activity.state !== 'ok' && 'is-muted')}>{totalLabel}</span>
        </div>
        {r.activity.state === 'missing' ? (
          <div className="res-activity-empty">
            <p>
              {r.type === 'd1' ? 'Daily activity isn’t tracked for D1 databases in this source.' : 'No activity series is available for this resource.'}
              {r.sizeBytes != null ? ` Stored size: ${Math.round(r.sizeBytes / 1024 / 1024)} MB.` : ''}
            </p>
          </div>
        ) : r.activity.state === 'verified-zero' ? (
          <div className="res-activity-zero">
            <p>
              <strong>0 {unit} in {rangeLabel}.</strong>{' '}
              {dataMode === 'demo' ? 'Activity rows exist and are all zero — a verified zero, not missing data.' : 'Worker rows exist and are all zero — a verified zero, not missing data.'}
            </p>
          </div>
        ) : (
          <BarChart data={chartData} height={178} ariaLabel={`${r.name} daily ${unit} from ${rangeLabel}`} unit={unit} />
        )}
        <p className="res-insp-source">
          {r.activity.state === 'missing'
            ? 'Source: not included'
            : dataMode === 'demo'
              ? r.type === 'worker'
                ? 'Source: demo snapshot w rows · UTC days'
                : 'Source: demo fixture activity · UTC days'
              : 'Source: snapshot w rows · UTC days'}
        </p>
      </section>

      <dl className="res-meta">
        {r.type === 'worker' && (
          <div className="res-meta-row">
            <dt>Last deployment</dt>
            <dd>
              {lastDeploy ? (
                <a className="link-inline" href={projectHref(r.projectId ?? 'unmapped', { tab: 'deployments', env: lastDeploy.env === 'preview' ? 'preview' : 'production' })}>
                  {fmtIstShort(lastDeploy.deployedAt)} IST
                </a>
              ) : (
                <span className="muted">{dataMode === 'snapshot' ? 'Not in snapshot' : 'No deployment recorded'}</span>
              )}
            </dd>
          </div>
        )}
        <div className="res-meta-row">
          <dt>Last observed activity</dt>
          <dd>{r.lastActiveDate ? `${fmtDayFull(r.lastActiveDate)} (UTC)` : r.activity.state === 'missing' ? <span className="muted">Not tracked</span> : 'None in selected range'}</dd>
        </div>
        <div className="res-meta-row">
          <dt>Known hostnames</dt>
          <dd>
            {r.hostnames.length > 0 ? (
              <ul className="res-host-list">
                {r.hostnames.map((h) => (
                  <li key={h} className="mono res-host">
                    {h}
                    <CopyButton text={`https://${h}`} label={`Copy URL for ${h}`} tip="Copy URL" size="sm" />
                  </li>
                ))}
              </ul>
            ) : (
              <span className="muted">{r.type === 'worker' ? (dataMode === 'snapshot' ? 'Not in snapshot' : 'None — internal or scheduled Worker') : 'None — internal binding'}</span>
            )}
          </dd>
        </div>
        {r.triggers.length > 0 && (
          <div className="res-meta-row">
            <dt>Trigger</dt>
            <dd>
              {r.triggers.map((t) => (
                <span key={t} className="version-chip">
                  {t}
                </span>
              ))}
            </dd>
          </div>
        )}
        {r.sizeBytes != null && (
          <div className="res-meta-row">
            <dt>Stored size</dt>
            <dd>{Math.round(r.sizeBytes / 1024 / 1024)} MB</dd>
          </div>
        )}
      </dl>

      <section className="res-insp-section" aria-labelledby="res-deps-title">
        <div className="res-insp-section-head">
          <h3 id="res-deps-title" className="res-insp-h3">
            {r.type === 'worker' ? 'Dependencies' : 'Bound Workers'}
          </h3>
          <span className={cx('res-insp-total', deps.length === 0 && 'is-muted')}>
            {deps.length > 0 ? `${metDeps} of ${deps.length} met` : 'None found'}
          </span>
        </div>
        {deps.length === 0 ? (
          <>
            <p className="res-insp-muted">
              {r.type === 'worker'
                ? dataMode === 'snapshot'
                  ? 'Bindings aren’t included in snapshot imports.'
                  : 'No bindings were found for this Worker in the current source.'
                : dataMode === 'snapshot'
                  ? 'Dependency metadata isn’t included in snapshot imports.'
                  : 'No Workers in the current source bind to this resource.'}
            </p>
            {r.activity.state === 'verified-zero' && (
              <div className="notice notice-warning retire-note">
                <span className="notice-icon">
                  <TriangleAlert size={16} aria-hidden="true" />
                </span>
                <span>
                  <strong>Zero returned activity does not prove this resource is safe to retire.</strong> Preview deployments, scheduled jobs or bindings outside this window can still use it. Verify in the Cloudflare dashboard before deleting anything.
                </span>
              </div>
            )}
          </>
        ) : (
          <ul className="dep-list">
            {deps.map((b) => (
              <li key={b.id} className="dep-item">
                <CircleCheck size={16} aria-hidden="true" className="dep-ok" />
                {r.type === 'worker' ? (
                  <span className="dep-target">
                    <span className="dep-name mono">{b.bindingName}</span>
                    <span className="dep-arrow" aria-hidden="true">→</span>{' '}
                    {b.targetId && model.resourceById[b.targetId] ? (
                      <a className="link-inline mono" href={`#/resources?sel=${encodeURIComponent(b.targetId)}`}>
                        {b.targetName}
                      </a>
                    ) : (
                      <span className="mono">{b.targetName}</span>
                    )}
                    <span className="dep-kind"> ({b.type === 'service' ? 'Worker' : b.type === 'kv' ? 'KV' : b.type === 'd1' ? 'D1' : b.type === 'assets' ? 'Assets' : 'Cron'})</span>
                  </span>
                ) : (
                  <span className="dep-target">
                    <a className="link-inline mono" href={projectHref(b.projectId, { env: b.env === 'preview' ? 'preview' : 'production' })}>
                      {b.workerName}
                    </a>
                    <span className="dep-kind"> · binding {b.bindingName}</span>
                  </span>
                )}
              </li>
            ))}
          </ul>
        )}
      </section>

      <div className="res-linked">
        <span className="res-linked-label">
          <Folder size={17} aria-hidden="true" />
          Linked project
        </span>
        {mapped && project ? (
          <a className="res-linked-link" href={projectHref(project.id)}>
            <span className="res-linked-dot" style={{ background: project.color }} aria-hidden="true" />
            {project.name}
            <ChevronRight size={16} aria-hidden="true" />
          </a>
        ) : (
          <span className="res-linked-unmapped">
            Unmapped — preserved
            <a className="link-inline" href="#/resources?group=unmapped" onClick={(e) => { e.preventDefault(); navigate('#/resources?group=unmapped'); }}>
              {' '}view group
            </a>
          </span>
        )}
      </div>

      <section className="res-notes" aria-labelledby="res-notes-title">
        <div className="res-insp-section-head">
          <h3 id="res-notes-title" className="res-insp-h3">
            Local note
          </h3>
          {notes[r.id] && <span className="res-insp-total is-muted">saved on this device</span>}
        </div>
        <textarea
          ref={noteRef}
          className="textarea res-note-input"
          aria-label={`Local note for ${r.name}`}
          placeholder="Add a private note about this resource…"
          value={notes[r.id] ?? ''}
          onChange={(e) => setNote(r.id, e.target.value)}
          rows={isMobile ? 3 : 3}
        />
        <p className="res-note-help">Saved locally in this browser only. Notes are never exported, sent or shared.</p>
      </section>
    </div>
  );
}
