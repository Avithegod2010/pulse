import { useEffect, useMemo } from 'react';
import {
  ArrowDownUp,
  ArrowUp,
  Check,
  CheckCheck,
  ChevronRight,
  CircleCheck,
  CircleX,
  Clock,
  Copy,
  ExternalLink,
  Filter,
  Gauge,
  Info,
  Layers,
  ScrollText,
  Search,
  SearchX,
  TriangleAlert,
  X,
} from 'lucide-react';
import { useApp } from '../state/AppContext';
import { Modal } from '../components/ui/Modal';
import { ActionMenu, MenuSelect } from '../components/ui/Menu';
import { CodeBlock } from '../components/ui/CodeBlock';
import { Badge, Button, CopyButton, EmptyState, cx } from '../components/ui/Ui';
import { BarChart, TimelineChart, type BarDatum, type TimelineDatum } from '../components/charts/MiniCharts';
import { incidentHref, navigate, projectHref, usageHref, type IncidentFilter, type Route } from '../router';
import { fmtDay, fmtDayFull, fmtIstShort, fmtIstTime } from '../lib/format';
import type { IncidentStat, IncidentView } from '../lib/derive';
import { copyToClipboard } from '../hooks/download';

type IncidentsRoute = Extract<Route, { name: 'incidents' }>;

const FILTERS: { key: IncidentFilter; label: string }[] = [
  { key: 'all', label: 'All' },
  { key: 'open', label: 'Open' },
  { key: 'resolved', label: 'Resolved' },
];

function statusTone(inc: IncidentView): 'danger' | 'warning' | 'success' {
  if (inc.status === 'resolved') return 'success';
  return inc.severity === 'error' ? 'danger' : 'warning';
}

function StatusGlyph({ inc, size = 22 }: { inc: IncidentView; size?: number }) {
  if (inc.status === 'resolved') return <CircleCheck size={size} aria-hidden="true" />;
  if (inc.severity === 'error') return <CircleX size={size} aria-hidden="true" />;
  return <TriangleAlert size={size} aria-hidden="true" />;
}

function hrefFor(id: string | null, filter: IncidentFilter): string {
  const q = new URLSearchParams();
  if (filter !== 'all') q.set('filter', filter);
  if (id) q.set('id', id);
  const s = q.toString();
  return '#/incidents' + (s ? '?' + s : '');
}

function incTimeLabel(inc: IncidentView): string {
  if (inc.status === 'open') return fmtIstShort(inc.lastSeenAt);
  return fmtIstShort(inc.resolvedAt ?? inc.lastSeenAt);
}

export function IncidentsPage({ route }: { route: IncidentsRoute }) {
  const app = useApp();
  const { model, incidentFilters, setIncidentFilters, acks, toggleAck, getChecks, toggleCheck, isMobile, dataMode, pushToast } = app;
  const filter: IncidentFilter = route.filter;
  const q = incidentFilters.q;
  const projectFilter = incidentFilters.project;

  const counts = useMemo(() => {
    const open = model.incidents.filter((i) => i.status === 'open').length;
    return { all: model.incidents.length, open, resolved: model.incidents.length - open };
  }, [model.incidents]);

  const projectsWithIncidents = useMemo(() => {
    const ids = new Set<string>();
    for (const inc of model.incidents) if (inc.projectId) ids.add(inc.projectId);
    return model.projects.filter((p) => ids.has(p.id));
  }, [model.incidents, model.projects]);

  const list = useMemo(() => {
    const query = q.trim().toLowerCase();
    return model.incidents.filter((inc) => {
      if (filter === 'open' && inc.status !== 'open') return false;
      if (filter === 'resolved' && inc.status !== 'resolved') return false;
      if (projectFilter !== 'all' && (inc.projectId ?? 'unmapped') !== projectFilter) return false;
      if (query && !inc.searchText.includes(query) && !inc.title.toLowerCase().includes(query)) return false;
      return true;
    });
  }, [model.incidents, filter, projectFilter, q]);

  const routeIncident = route.id ? model.incidents.find((i) => i.id === route.id) ?? null : null;
  const selected: IncidentView | null = routeIncident ?? (isMobile ? null : list[0] ?? null);

  // If a deep link points at an incident hidden by the local search/project filter, reveal it.
  useEffect(() => {
    if (!routeIncident) return;
    const hiddenByProject = projectFilter !== 'all' && (routeIncident.projectId ?? 'unmapped') !== projectFilter;
    const hiddenByFilter = (filter === 'open' && routeIncident.status !== 'open') || (filter === 'resolved' && routeIncident.status !== 'resolved');
    const hiddenByQuery = Boolean(q.trim()) && !routeIncident.searchText.includes(q.trim().toLowerCase());
    if (hiddenByProject || hiddenByQuery) setIncidentFilters({ project: 'all', q: '' });
    if (hiddenByFilter) navigate(hrefFor(routeIncident.id, 'all'), { replace: true });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [routeIncident?.id]);

  const selectIncident = (id: string) => navigate(hrefFor(id, filter), { replace: true });
  const closeSheet = () => navigate(hrefFor(null, filter), { replace: true });
  const setFilter = (f: IncidentFilter) => navigate(hrefFor(null, f));

  const copy = async (text: string, toast: string) => {
    const ok = await copyToClipboard(text);
    pushToast(ok ? toast : 'Clipboard is unavailable in this browser', ok ? 'success' : 'error');
  };

  return (
    <div className="page inc-page">
      <div className="page-head">
        <div className="page-head-main">
          <h1 className="page-title">Incidents</h1>
          <p className="page-sub">Exceptions, warnings, and notable events across your resources.</p>
        </div>
        <div className="page-head-actions">
          <span className={cx('data-source-chip', dataMode === 'demo' ? 'is-demo' : 'is-snapshot')}>{model.source.label}</span>
        </div>
      </div>

      <div className="inc-layout">
        {/* ------------------------------- Inbox ----------------------------- */}
        <section className="inc-inbox" aria-label="Incident inbox">
          <div className="inc-toolbar">
            <div className="field inc-search">
              <span className="field-icon">
                <Search size={18} aria-hidden="true" />
              </span>
              <input
                className="input"
                type="search"
                placeholder="Search incidents…"
                aria-label="Search incidents"
                value={q}
                onChange={(e) => setIncidentFilters({ q: e.target.value })}
              />
              {q && (
                <button type="button" className="field-clear" aria-label="Clear incident search" onClick={() => setIncidentFilters({ q: '' })}>
                  <X size={16} aria-hidden="true" />
                </button>
              )}
            </div>
            <MenuSelect
              ariaLabel="Filter incidents by project"
              value={projectFilter}
              onChange={(v) => setIncidentFilters({ project: v })}
              leadingIcon={<Filter size={16} aria-hidden="true" />}
              align="right"
              options={[{ value: 'all', label: 'All projects' }, ...projectsWithIncidents.map((p) => ({ value: p.id, label: p.name }))]}
            />
          </div>

          <div className="inc-tabs" role="tablist" aria-label="Incident status filter">
            {FILTERS.map((f) => (
              <button
                key={f.key}
                type="button"
                role="tab"
                aria-selected={filter === f.key}
                className={cx('inc-tab', filter === f.key && 'is-active')}
                onClick={() => setFilter(f.key)}
              >
                {f.label} <span className="inc-tab-count">({counts[f.key]})</span>
              </button>
            ))}
          </div>

          <div className="inc-list">
            {list.length === 0 ? (
              <div className="card inc-list-empty">
                <EmptyState
                  icon={model.incidents.length === 0 ? <CircleCheck size={22} aria-hidden="true" /> : <SearchX size={22} aria-hidden="true" />}
                  title={
                    model.incidents.length === 0
                      ? 'No incidents in this dataset'
                      : q || projectFilter !== 'all'
                        ? 'No incidents match these filters'
                        : filter === 'open'
                          ? 'No open incidents'
                          : `No ${filter} incidents`
                  }
                  action={
                    model.incidents.length > 0 && (q || projectFilter !== 'all' || filter !== 'all') ? (
                      <Button
                        variant="secondary"
                        onClick={() => {
                          setIncidentFilters({ q: '', project: 'all' });
                          setFilter('all');
                        }}
                      >
                        Show all incidents
                      </Button>
                    ) : undefined
                  }
                >
                  {model.incidents.length === 0
                    ? dataMode === 'snapshot'
                      ? 'The snapshot’s errors array is present and empty — a verified zero, not missing data. Per-project error lists and logs need a live source.'
                      : 'Nothing was recorded for this workspace.'
                    : filter === 'open'
                      ? 'Every incident in this dataset has been resolved.'
                      : 'Try another status, project or search term.'}
                </EmptyState>
              </div>
            ) : (
              <ul className="inc-cards">
                {list.map((inc) => {
                  const isSel = selected?.id === inc.id;
                  const acked = Boolean(acks[inc.id]);
                  return (
                    <li key={inc.id}>
                      <button
                        type="button"
                        className={cx('inc-card', isSel && 'is-selected')}
                        aria-pressed={isSel}
                        onClick={() => selectIncident(inc.id)}
                      >
                        <span className="inc-card-top">
                          <span className={cx('inc-card-icon', `tone-${statusTone(inc)}`)}>
                            <StatusGlyph inc={inc} size={21} />
                          </span>
                          <span className="inc-card-main">
                            <span className="inc-card-title-row">
                              <span className="inc-card-title">{inc.title}</span>
                              <span className="inc-card-time">{incTimeLabel(inc)}</span>
                            </span>
                            <span className="inc-card-summary">{inc.summary}</span>
                            <span className="inc-card-chips">
                              <span className="inc-chip">
                                <span className="inc-chip-dot" style={{ background: inc.projectColor }} aria-hidden="true" />
                                {inc.projectName}
                              </span>
                              <span className="inc-chip">{inc.kind === 'usage' ? 'KV' : 'Worker'}</span>
                              <Badge tone={statusTone(inc)}>{inc.stateLabel}</Badge>
                              {acked && (
                                <Badge tone="neutral" icon={<CheckCheck size={12} aria-hidden="true" />}>
                                  Ack’d locally
                                </Badge>
                              )}
                            </span>
                          </span>
                        </span>
                      </button>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>
        </section>

        {/* ------------------------------- Detail ---------------------------- */}
        {!isMobile && (
          <div className="inc-detail-col">
            {selected ? (
              <IncidentDetail
                inc={selected}
                model={model}
                acked={Boolean(acks[selected.id])}
                onToggleAck={() => toggleAck(selected.id)}
                checks={getChecks(selected.id, selected.checks.length)}
                onToggleCheck={(i, total) => toggleCheck(selected.id, i, total)}
                onCopy={copy}
                dataMode={dataMode}
              />
            ) : (
              <div className="card inc-detail-empty">
                <EmptyState
                  icon={<ScrollText size={22} aria-hidden="true" />}
                  title={model.incidents.length === 0 ? 'No incident selected' : 'No incident matches the current view'}
                >
                  {model.incidents.length === 0
                    ? 'When an incident, warning or notable event exists in your data, its timeline, redacted log, checklist and local acknowledgment appear here.'
                    : 'Clear the search or switch filters to inspect an incident.'}
                </EmptyState>
              </div>
            )}
          </div>
        )}
      </div>

      {/* Mobile detail sheet */}
      {isMobile && (
        <Modal open={Boolean(routeIncident)} onClose={closeSheet} labelledBy="inc-sheet-title" variant="sheet" className="resource-sheet incident-sheet">
          {routeIncident && (
            <>
              <div className="sheet-grabber" aria-hidden="true" />
              <div className="resource-sheet-close">
                <button type="button" className="icon-btn" aria-label="Close incident details" onClick={closeSheet}>
                  <X size={18} aria-hidden="true" />
                </button>
              </div>
              <IncidentDetail
                inc={routeIncident}
                model={model}
                acked={Boolean(acks[routeIncident.id])}
                onToggleAck={() => toggleAck(routeIncident.id)}
                checks={getChecks(routeIncident.id, routeIncident.checks.length)}
                onToggleCheck={(i, total) => toggleCheck(routeIncident.id, i, total)}
                onCopy={copy}
                dataMode={dataMode}
                titleId="inc-sheet-title"
              />
            </>
          )}
        </Modal>
      )}
      {isMobile && <span className="sr-only">Select an incident to open its full details.</span>}
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/*  Incident detail                                                           */
/* -------------------------------------------------------------------------- */

function statIcon(stat: IncidentStat) {
  switch (stat.icon) {
    case 'rate':
      return <ArrowDownUp size={20} aria-hidden="true" />;
    case 'errors':
      return <CircleX size={20} aria-hidden="true" />;
    case 'requests':
      return <ArrowDownUp size={20} aria-hidden="true" />;
    case 'pops':
      return <Layers size={20} aria-hidden="true" />;
    case 'usage':
      return <Gauge size={20} aria-hidden="true" />;
    case 'percent':
      return <TriangleAlert size={20} aria-hidden="true" />;
    default:
      return <Clock size={20} aria-hidden="true" />;
  }
}

function IncidentDetail({
  inc,
  model,
  acked,
  onToggleAck,
  checks,
  onToggleCheck,
  onCopy,
  dataMode,
  titleId = 'inc-detail-title',
}: {
  inc: IncidentView;
  model: ReturnType<typeof useApp>['model'];
  acked: boolean;
  onToggleAck: () => void;
  checks: boolean[];
  onToggleCheck: (index: number, total: number) => void;
  onCopy: (text: string, toast: string) => void;
  dataMode: string;
  titleId?: string;
}) {
  const tone = statusTone(inc);
  const ackAt = null as string | null;
  void ackAt;

  const timeline = inc.timeline;
  const minuteData: TimelineDatum[] = useMemo(() => {
    if (!timeline || timeline.kind !== 'minute') return [];
    return timeline.points.map((p) => ({
      key: p.t,
      axisLabel: fmtIstTime(p.t),
      tooltipLabel: `${fmtIstTime(p.t)} IST`,
      value: p.count,
    }));
  }, [timeline]);
  const dailyData: BarDatum[] = useMemo(() => {
    if (!timeline || timeline.kind !== 'daily') return [];
    return timeline.points.map((p) => ({
      key: p.t,
      label: fmtDay(p.t),
      tooltipLabel: fmtDayFull(p.t),
      value: p.count,
    }));
  }, [timeline]);

  const timelineTitle = timeline ? (timeline.kind === 'daily' ? 'Usage trend' : 'Error timeline') : 'Timeline';
  const usageMeterHref = inc.meterId ? usageHref(inc.meterId) : null;

  const menuItems = [
    { label: 'Copy summary', icon: <Copy size={15} aria-hidden="true" />, onSelect: () => onCopy(`${inc.title} — ${inc.summary}`, 'Copied incident summary') },
    ...(inc.log ? [{ label: 'Copy sanitized log', icon: <Copy size={15} aria-hidden="true" />, onSelect: () => onCopy(inc.log!.sanitizedText, 'Sanitized log copied to clipboard') }] : []),
    { label: 'Copy link to incident', icon: <Copy size={15} aria-hidden="true" />, onSelect: () => onCopy(window.location.origin + window.location.pathname + incidentHref(inc.id), 'Copied incident link') },
  ];

  return (
    <article className="card inc-detail" aria-labelledby={titleId}>
      <header className="inc-detail-head">
        <span className={cx('inc-detail-badge', `tone-${tone}`)}>
          <StatusGlyph inc={inc} size={28} />
        </span>
        <div className="inc-detail-titles">
          <h2 id={titleId} className="inc-detail-title">
            {inc.title}
          </h2>
          <div className="inc-breadcrumbs">
            {inc.projectId ? (
              <a href={projectHref(inc.projectId)} className="inc-crumb-link">
                <span className="inc-crumb-dot" style={{ background: inc.projectColor }} aria-hidden="true" />
                {inc.projectName}
              </a>
            ) : (
              <span className="inc-crumb-link">
                <span className="inc-crumb-dot" aria-hidden="true" />
                {inc.projectName}
              </span>
            )}
            <ChevronRight size={14} aria-hidden="true" />
            <span>{inc.kind === 'usage' ? 'KV' : 'Workers'}</span>
            <ChevronRight size={14} aria-hidden="true" />
            <span className="mono inc-crumb-res">{inc.resourceName ?? 'unknown'}</span>
          </div>
        </div>
        <div className="inc-detail-head-actions">
          <Badge tone={tone}>{inc.stateLabel}</Badge>
          {acked && (
            <Badge tone="neutral" icon={<CheckCheck size={12} aria-hidden="true" />}>
              Ack’d locally
            </Badge>
          )}
          <ActionMenu items={menuItems} ariaLabel="Incident actions" tip="Incident actions" />
        </div>
      </header>

      <p className="inc-detail-summary">{inc.summary}</p>
      {inc.sourceNote && (
        <p className="inc-source-note">
          <Info size={14} aria-hidden="true" />
          <span>{inc.sourceNote}</span>
        </p>
      )}

      <div className="inc-stats" role="list" aria-label="Incident metrics">
        {inc.stats.map((stat) => (
          <div key={stat.id} className={cx('inc-stat', `stat-${stat.id}`, stat.tone && `stat-tone-${stat.tone}`)} role="listitem">
            <span className="inc-stat-icon" aria-hidden="true">
              {statIcon(stat)}
            </span>
            <span className="inc-stat-text">
              <span className="inc-stat-value-row">
                <span className="inc-stat-value">{stat.value}</span>
                {stat.id === 'rate' && inc.errorRateDelta && (
                  <span className="inc-stat-chip">
                    <ArrowUp size={12} aria-hidden="true" />
                    {inc.errorRateDelta.replace('↑ ', '').replace('↓ ', '')}
                  </span>
                )}
              </span>
              <span className="inc-stat-label">{stat.label}</span>
            </span>
          </div>
        ))}
      </div>

      {/* timeline */}
      <section className="inc-panel" aria-labelledby="inc-timeline-title">
        <div className="inc-panel-head">
          <h3 id="inc-timeline-title" className="inc-panel-title">
            {timelineTitle}
          </h3>
          {timeline && <p className="inc-panel-sub">{timeline.sublabel}</p>}
        </div>
        {timeline && timeline.kind === 'minute' && minuteData.length > 0 ? (
          <TimelineChart data={minuteData} height={176} ariaLabel={`${inc.title}: ${timeline.label}, ${inc.occurrences} ${timeline.unit}`} unit={timeline.unit} />
        ) : timeline && timeline.kind === 'daily' && dailyData.length > 0 ? (
          <BarChart data={dailyData} height={176} ariaLabel={`${inc.title}: ${timeline.label}`} unit={timeline.unit} tone={inc.severity === 'warning' ? 'warning' : 'accent'} />
        ) : (
          <div className="inc-unavailable">
            <ScrollText size={18} aria-hidden="true" />
            <div>
              <div className="inc-unavailable-title">Timeline unavailable</div>
              <p>Per-minute timelines aren’t included in snapshot imports. Error counts come from the snapshot’s errors array.</p>
            </div>
          </div>
        )}
      </section>

      {/* log */}
      {inc.log ? (
        <section className="inc-log" aria-labelledby="inc-log-title">
          <div className="inc-log-head">
            <h3 id="inc-log-title" className="inc-log-title">
              {inc.log.title}
            </h3>
            <div className="inc-log-actions">
              <CopyButton showLabel size="sm" label="Copy" text={inc.log.sanitizedText} toastMessage="Sanitized log copied to clipboard" />
            </div>
          </div>
          <CodeBlock lines={inc.log.lines} />
        </section>
      ) : (
        <div className="inc-unavailable inc-unavailable-log" role="note">
          <ScrollText size={18} aria-hidden="true" />
          <div>
            <div className="inc-unavailable-title">Log excerpt unavailable</div>
            <p>
              {inc.kind === 'usage'
                ? 'This is a usage-threshold warning, not an exception, so there is no error log attached. Check the meter trend above and the KV writes meter for detail.'
                : dataMode === 'snapshot'
                  ? 'Log lines aren’t included in snapshot imports. The snapshot’s errors array only carries counts and messages.'
                  : 'No log excerpt was captured for this incident.'}
            </p>
          </div>
        </div>
      )}

      {/* bottom: checks + actions */}
      <div className="inc-bottom">
        <section className="inc-checks" aria-labelledby="inc-checks-title">
          <h3 id="inc-checks-title" className="inc-panel-title">
            Next checks
          </h3>
          <ul className="check-list">
            {inc.checks.map((c, i) => (
              <li key={c}>
                <label className={cx('check-row', checks[i] && 'is-done')}>
                  <input type="checkbox" className="check-input" checked={Boolean(checks[i])} onChange={() => onToggleCheck(i, inc.checks.length)} />
                  <span className="check-box" aria-hidden="true">
                    {checks[i] && <Check size={13} />}
                  </span>
                  <span className="check-text">{c}</span>
                </label>
              </li>
            ))}
          </ul>
          <p className="inc-local-note">Checklist saved on this device only.</p>
        </section>
        <div className="inc-bottom-divider" aria-hidden="true" />
        <section className="inc-actions" aria-labelledby="inc-actions-title">
          <h3 id="inc-actions-title" className="inc-panel-title">
            Actions
          </h3>
          <div className="inc-action-buttons">
            {inc.projectId && !inc.derived && (
              <Button
                variant="secondary"
                icon={<ExternalLink size={16} aria-hidden="true" />}
                onClick={() => navigate(projectHref(inc.projectId!, { tab: 'logs' }))}
              >
                Open logs in project
              </Button>
            )}
            {usageMeterHref && (
              <Button variant="secondary" icon={<Gauge size={16} aria-hidden="true" />} onClick={() => navigate(usageMeterHref)}>
                Open KV writes meter
              </Button>
            )}
            {inc.projectId && inc.derived && (
              <Button variant="secondary" icon={<ExternalLink size={16} aria-hidden="true" />} onClick={() => navigate(projectHref(inc.projectId!))}>
                Open project
              </Button>
            )}
            <Button
              variant={acked ? 'accent-outline' : 'primary'}
              icon={acked ? <CheckCheck size={16} aria-hidden="true" /> : <Check size={16} aria-hidden="true" />}
              aria-pressed={acked}
              onClick={onToggleAck}
            >
              {acked ? 'Acknowledged locally' : 'Acknowledge locally'}
            </Button>
          </div>
          <p className="inc-local-note">
            {acked
              ? 'Acknowledged on this device. Provider status is unchanged — this never writes to Cloudflare.'
              : 'Local acknowledgment keeps track of what you’ve seen. It never changes provider status or notifies anyone.'}
          </p>
        </section>
      </div>

      {model.alerts.length === 0 && <span className="sr-only">No open alerts.</span>}
    </article>
  );
}

