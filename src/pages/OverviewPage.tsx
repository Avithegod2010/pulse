import { useEffect, useMemo, useState } from 'react';
import {
  ArrowDownUp,
  ArrowRight,
  CalendarClock,
  GitCompareArrows,
  CheckCircle2,
  ChevronRight,
  CircleCheck,
  CircleX,
  Download,
  KeyRound,
  Layers,
  Rocket,
  ShieldAlert,
  TriangleAlert,
  X,
} from 'lucide-react';
import { useApp } from '../state/AppContext';
import { RangeMenu } from '../components/RangeMenu';
import { AreaChart, type AreaChartPoint } from '../components/charts/AreaChart';
import { Donut, Sparkline } from '../components/charts/MiniCharts';
import { MeterGlyph } from '../components/ui/MeterGlyph';
import { ActionMenu } from '../components/ui/Menu';
import { ProjectGlyph } from '../components/icons/Glyphs';
import { HealthPill, MeterBar, cx, meterTone } from '../components/ui/Ui';
import { navigate, projectHref, usageHref } from '../router';
import {
  fmtCompact,
  fmtDayFull,
  fmtGB,
  fmtInt,
  fmtIstShort,
  fmtIstTime,
  fmtIstWeekdayLong,
  fmtPercent,
  fmtPercent1,
  pluralize,
  utcDateOf,
} from '../lib/format';
import type { AlertView, MeterView, ProjectView } from '../lib/derive';
import { deriveWorkspace, type RangeSelection } from '../lib/derive';
import { copyToClipboard } from '../hooks/download';
import { ReportMenu } from '../components/ReportMenu';

const SHORT_MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
function shortDayLabel(d: string): string {
  const [, m, day] = d.split('-');
  return `${SHORT_MONTHS[Number(m) - 1]} ${Number(day)}`;
}

function defaultCompareRanges(windowDays: string[], range: RangeSelection): { a: RangeSelection; b: RangeSelection } {
  const pick = (list: string[]) => {
    const mid = Math.floor(list.length / 2);
    return {
      a: { startDate: list[0], endDate: list[mid - 1] },
      b: { startDate: list[mid], endDate: list[list.length - 1] },
    };
  };
  const inRange = windowDays.filter((d) => d >= range.startDate && d <= range.endDate);
  if (inRange.length >= 4) return pick(inRange);
  if (windowDays.length >= 4) return pick(windowDays);
  return { a: { startDate: range.startDate, endDate: range.endDate }, b: { startDate: range.startDate, endDate: range.endDate } };
}

function normalizeRange(r: RangeSelection): RangeSelection {
  return r.startDate <= r.endDate ? r : { startDate: r.endDate, endDate: r.startDate };
}

export function OverviewPage() {
  const app = useApp();
  const { model, resolvedTheme, isMobile, range, exportSnapshot, dataMode, pushToast, snapshot, meta, source } = app;
  const darkDesktop = resolvedTheme === 'dark' && !isMobile;

  const rangeDays = model.range.days;
  const [selectedDay, setSelectedDay] = useState<string | null>(null);
  const [compareOpen, setCompareOpen] = useState(false);
  const [compareA, setCompareA] = useState<RangeSelection>({ startDate: range.startDate, endDate: range.endDate });
  const [compareB, setCompareB] = useState<RangeSelection>({ startDate: range.startDate, endDate: range.endDate });

  useEffect(() => {
    setSelectedDay(null);
  }, [model.range.startDate, model.range.endDate, snapshot.start, snapshot.end]);

  const toggleCompare = () => {
    if (!compareOpen) {
      const defaults = defaultCompareRanges(model.window.days, range);
      setCompareA(defaults.a);
      setCompareB(defaults.b);
    }
    setCompareOpen((v) => !v);
  };

  const compare = useMemo(() => {
    if (!compareOpen) return null;
    const a = deriveWorkspace({ snapshot, meta, source, range: normalizeRange(compareA) });
    const b = deriveWorkspace({ snapshot, meta, source, range: normalizeRange(compareB) });
    return { a, b };
  }, [compareOpen, snapshot, meta, source, compareA, compareB]);
  const productionDeploys = useMemo(
    () =>
      model.deployments
        .filter((d) => d.env === 'production' && d.status === 'success')
        .sort((a, b) => Date.parse(a.deployedAt) - Date.parse(b.deployedAt)),
    [model.deployments],
  );

  const chartPoints: AreaChartPoint[] = useMemo(
    () =>
      rangeDays.map((day, i) => {
        const deploysToday = productionDeploys.filter((d) => utcDateOf(d.deployedAt) === day);
        const latest = deploysToday.at(-1);
        const note = latest ? `Deployed ${fmtIstTime(latest.deployedAt)} IST` : null;
        return {
          key: day,
          label: day,
          value: model.totals.rangeRequestsDaily[i] ?? 0,
          errors: model.totals.rangeErrorsDaily[i] ?? 0,
          note,
        };
      }),
    [rangeDays, model.totals.rangeRequestsDaily, model.totals.rangeErrorsDaily, productionDeploys],
  );

  // Chart x labels follow the approved "Dec 7" style.
  const xLabels = rangeDays.map((d) => {
    const [, m, day] = d.split('-');
    const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
    return `${months[Number(m) - 1]} ${Number(day)}`;
  });
  const points = chartPoints.map((p, i) => ({ ...p, label: xLabels[i] }));

  const mappedProjects = model.projects.filter((p) => !p.unmapped);
  const unmappedProject = model.projects.find((p) => p.unmapped);
  const overviewProjects = mappedProjects.length > 0 ? mappedProjects : model.projects;

  const activeWorkers = model.totals.activeWorkers;
  const idleWorkers = Math.max(0, model.totals.workersCount - activeWorkers);
  const topAlert = model.alerts[0] ?? null;

  const quotaMeters = model.meters.filter((m) => m.primary);
  const rangeIdleNote = model.range.isFullWindow ? 'window' : 'selected range';

  const dayDetail = useMemo(() => {
    if (!selectedDay) return null;
    const idx = rangeDays.indexOf(selectedDay);
    if (idx < 0) return null;
    const requests = model.totals.rangeRequestsDaily[idx] ?? 0;
    const errors = model.totals.rangeErrorsDaily[idx] ?? 0;
    const projects = overviewProjects
      .map((p) => ({ id: p.id, name: p.name, color: p.color, requests: p.daily[idx] ?? 0, errors: p.dailyErrors[idx] ?? 0 }))
      .filter((p) => p.requests > 0 || p.errors > 0)
      .sort((a, b) => b.requests - a.requests);
    const deploy = productionDeploys.filter((d) => utcDateOf(d.deployedAt) === selectedDay).at(-1) ?? null;
    return {
      date: selectedDay,
      requests,
      errors,
      errorRatePct: requests > 0 ? (errors / requests) * 100 : 0,
      projects,
      deploy,
    };
  }, [selectedDay, rangeDays, model.totals.rangeRequestsDaily, model.totals.rangeErrorsDaily, overviewProjects, productionDeploys]);

  const comparePoints = (m: typeof model) =>
    m.range.days.map((d, i) => ({
      key: d,
      label: shortDayLabel(d),
      value: m.totals.rangeRequestsDaily[i] ?? 0,
      errors: m.totals.rangeErrorsDaily[i] ?? 0,
    }));

  const compareMetrics = compare
    ? [
        { key: 'requests', label: 'Requests', a: compare.a.totals.requests, b: compare.b.totals.requests, fmt: (v: number) => fmtInt(v), change: (a: number, b: number) => (a === 0 ? (b === 0 ? '0%' : 'new') : (b - a >= 0 ? '+' : '') + fmtPercent(((b - a) / a) * 100)), polarity: 'neutral' as const },
        { key: 'errors', label: 'Errors', a: compare.a.totals.errors, b: compare.b.totals.errors, fmt: (v: number) => fmtInt(v), change: (a: number, b: number) => (a === 0 ? (b === 0 ? '0%' : 'new') : (b - a >= 0 ? '+' : '') + fmtPercent(((b - a) / a) * 100)), polarity: 'bad-up' as const },
        { key: 'error-rate', label: 'Error rate', a: compare.a.totals.errorRatePct, b: compare.b.totals.errorRatePct, fmt: (v: number) => fmtPercent1(v), change: (a: number, b: number) => (b - a >= 0 ? '+' : '') + (Math.round((b - a) * 100) / 100).toFixed(2) + ' pp', polarity: 'bad-up' as const },
        { key: 'active', label: 'Active Workers (final day)', a: compare.a.totals.activeWorkers, b: compare.b.totals.activeWorkers, fmt: (v: number) => fmtInt(v), change: (a: number, b: number) => (b - a === 0 ? '0' : (b - a > 0 ? '+' : '') + fmtInt(b - a)), polarity: 'neutral' as const },
        { key: 'kv', label: 'KV operations', a: compare.a.totals.kvOps, b: compare.b.totals.kvOps, fmt: (v: number) => fmtInt(v), change: (a: number, b: number) => (a === 0 ? (b === 0 ? '0%' : 'new') : (b - a >= 0 ? '+' : '') + fmtPercent(((b - a) / a) * 100)), polarity: 'neutral' as const },
      ]
    : [];

  return (
    <div className="page ov-page" data-layout={darkDesktop ? 'dark' : 'light'}>
      <div className="page-head ov-head">
        <div className="ov-head-row">
          <h1 className="page-title">{darkDesktop ? 'Dashboard' : 'Overview'}</h1>
          <div className="ov-head-actions">
            <RangeMenu />
            <button
              type="button"
              className={cx('btn btn-secondary ov-icon-btn ov-compare-btn', compareOpen && 'is-active')}
              onClick={toggleCompare}
              aria-pressed={compareOpen}
              aria-label="Compare two date ranges"
              title="Compare two date ranges"
            >
              <span className="btn-icon">
                <GitCompareArrows size={17} aria-hidden="true" />
              </span>
              <span className="btn-label">Compare</span>
            </button>
            <ReportMenu projectId={null} buttonClassName="ov-report-btn" ariaLabel="Export workspace report" tip="Export workspace report (Markdown or CSV)" />
            {!isMobile && resolvedTheme === 'light' && (
              <button type="button" className="btn btn-secondary" onClick={exportSnapshot}>
                <span className="btn-icon">
                  <Download size={17} aria-hidden="true" />
                </span>
                <span className="btn-label">Export</span>
              </button>
            )}
          </div>
        </div>
        <p className="page-sub">Your Cloudflare resources at a glance.</p>
      </div>

      <p className="ov-source-line">
        <CalendarClock size={14} aria-hidden="true" />
        <span className="desktop-only">
          {model.source.label} · {fmtIstWeekdayLong(model.window.startIso)} {model.range.label} · {rangeDays.length} UTC {pluralize(rangeDays.length, 'day')}
          {model.source.lastSyncAt ? ` · last sync ${fmtIstShort(model.source.lastSyncAt)} IST` : ''}
        </span>
        <span className="mobile-only ov-source-mobile">
          {model.source.label} · {model.range.label}
          {model.source.lastSyncAt ? ` · synced ${fmtIstShort(model.source.lastSyncAt)} IST` : ''}
        </span>
        {(model.source.stale || dataMode === 'snapshot') && (
          <span className={cx('badge', model.source.stale ? 'badge-warning' : 'badge-info')}>{model.source.stale ? 'Stale' : 'Saved locally'}</span>
        )}
      </p>

      {compare && (
        <section className="card card-pad compare-card" aria-labelledby="compare-title">
          <div className="compare-head">
            <div>
              <h2 id="compare-title" className="section-title compare-title">
                <GitCompareArrows size={17} aria-hidden="true" />
                Compare periods
              </h2>
              <p className="section-sub">Two ranges from this snapshot side by side. The change column shows Period B relative to Period A.</p>
            </div>
            <button type="button" className="icon-btn" aria-label="Close comparison" onClick={() => setCompareOpen(false)}>
              <X size={18} aria-hidden="true" />
            </button>
          </div>
          <div className="compare-grid">
            {([
              { key: 'a' as const, label: 'Period A', value: compareA, set: setCompareA, m: compare.a },
              { key: 'b' as const, label: 'Period B', value: compareB, set: setCompareB, m: compare.b },
            ]).map((col) => (
              <div key={col.key} className={cx('compare-col', 'compare-col-' + col.key)}>
                <div className="compare-col-head">
                  <span className="compare-tag">{col.label}</span>
                  <span className="compare-range-label">{col.m.range.label} · {col.m.range.days.length} {pluralize(col.m.range.days.length, 'day')}</span>
                </div>
                <div className="compare-selects">
                  <label className="compare-select-label">
                    <span>From</span>
                    <select
                      className="compare-select"
                      aria-label={col.label + ' start date'}
                      value={normalizeRange(col.value).startDate}
                      onChange={(ev) => col.set({ startDate: ev.target.value, endDate: normalizeRange(col.value).endDate })}
                    >
                      {model.window.days.map((d) => (
                        <option key={d} value={d}>{fmtDayFull(d)}</option>
                      ))}
                    </select>
                  </label>
                  <label className="compare-select-label">
                    <span>To</span>
                    <select
                      className="compare-select"
                      aria-label={col.label + ' end date'}
                      value={normalizeRange(col.value).endDate}
                      onChange={(ev) => col.set({ startDate: normalizeRange(col.value).startDate, endDate: ev.target.value })}
                    >
                      {model.window.days.map((d) => (
                        <option key={d} value={d}>{fmtDayFull(d)}</option>
                      ))}
                    </select>
                  </label>
                </div>
                <div className="compare-stats">
                  <div><span>Requests</span><strong>{fmtInt(col.m.totals.requests)}</strong></div>
                  <div><span>Errors</span><strong className={cx(col.m.totals.errors > 0 && 'text-danger-strong')}>{fmtInt(col.m.totals.errors)}</strong></div>
                  <div><span>Error rate</span><strong>{fmtPercent1(col.m.totals.errorRatePct)}</strong></div>
                  <div><span>Active Workers</span><strong>{fmtInt(col.m.totals.activeWorkers)}</strong></div>
                  <div><span>KV operations</span><strong>{fmtInt(col.m.totals.kvOps)}</strong></div>
                </div>
                <AreaChart points={comparePoints(col.m)} height={132} compact defaultActive="none" ariaLabel={col.label + ' requests, ' + col.m.range.label} />
              </div>
            ))}
          </div>
          <div className="compare-delta-list" role="table" aria-label="Change from period A to period B">
            <div className="compare-delta-row compare-delta-head" role="row">
              <span role="columnheader">Metric</span>
              <span role="columnheader">Period A</span>
              <span role="columnheader">Period B</span>
              <span role="columnheader">Change (B vs A)</span>
            </div>
            {compareMetrics.map((metric) => {
              const diff = metric.b - metric.a;
              const dir = diff === 0 ? 'flat' : diff > 0 ? 'up' : 'down';
              const tone = dir === 'flat' ? 'flat' : metric.polarity === 'bad-up' ? (dir === 'up' ? 'bad' : 'good') : 'neutral';
              return (
                <div key={metric.key} className="compare-delta-row" role="row">
                  <span role="cell" className="compare-delta-label">{metric.label}</span>
                  <span role="cell">{metric.fmt(metric.a)}</span>
                  <span role="cell">{metric.fmt(metric.b)}</span>
                  <span role="cell" className={cx('compare-delta-change', 'is-' + tone)}>
                    {dir === 'up' ? '▲ ' : dir === 'down' ? '▼ ' : '• '}
                    {metric.change(metric.a, metric.b)}
                  </span>
                </div>
              );
            })}
          </div>
        </section>
      )}

      {/* ------------------------------ Dark desktop ------------------------- */}
      {darkDesktop && (
        <section className="ov-attention" aria-labelledby="attention-title">
          <h2 id="attention-title" className="ov-attention-title">
            <TriangleAlert size={22} aria-hidden="true" />
            Needs attention
          </h2>
          {model.alerts.length === 0 ? (
            <div className="attn-card attn-clear">
              <span className="attn-icon attn-icon-ok">
                <CircleCheck size={22} aria-hidden="true" />
              </span>
              <span className="attn-text">
                <span className="attn-title">All clear</span>
                <span className="attn-sub">No open incidents, usage warnings or freshness issues in this dataset.</span>
              </span>
            </div>
          ) : (
            <div className="attn-grid">
              {model.alerts.map((alert) => (
                <AlertCard key={alert.id} alert={alert} />
              ))}
            </div>
          )}
        </section>
      )}

      {/* --------------------------- Light / mobile stats -------------------- */}
      {!darkDesktop && (
        <section className="card stat-strip" aria-label="Workspace totals for the selected range">
          <StatCell icon={<ArrowDownUp size={24} aria-hidden="true" />} value={fmtInt(model.totals.requests)} label="Requests" title={`Total Worker requests in ${model.range.label}`} />
          <StatCell icon={<CircleX size={24} aria-hidden="true" />} tone="danger" value={fmtInt(model.totals.errors)} label="Errors" title={`Total Worker errors in ${model.range.label}`} />
          <StatCell icon={<Layers size={24} aria-hidden="true" />} value={fmtInt(model.totals.workersCount)} label="Workers" title="Workers in the current dataset" />
          <StatCell icon={<CircleCheck size={24} aria-hidden="true" />} tone="success" value={fmtInt(activeWorkers)} label="Active" title={`Workers with requests on ${model.range.endDate} (UTC)`} />
        </section>
      )}

      {/* --------------------- Mobile: needs attention ----------------------- */}
      {!darkDesktop && isMobile && (
        <section className="ov-m-attention" aria-labelledby="ov-m-attention-title">
          <div className="ov-m-attention-head">
            <h2 id="ov-m-attention-title" className="section-title">
              Needs attention
            </h2>
            <span className="ov-m-attention-count">{model.alerts.length ? `${model.alerts.length} open` : 'All clear'}</span>
          </div>
          {model.alerts.length === 0 ? (
            <div className="ov-m-clear">Nothing needs attention in this dataset.</div>
          ) : (
            <div className="ov-m-alert-list">
              {model.alerts.slice(0, 3).map((alert) => (
                <a key={alert.id} className={cx('ov-m-alert', `is-${alert.severity}`)} href={alert.href}>
                  <span className="ov-m-alert-dot" aria-hidden="true" />
                  <span className="ov-m-alert-text">
                    <span className="ov-m-alert-title">{alert.title}</span>
                    <span className="ov-m-alert-sub">{alert.subtitle}</span>
                  </span>
                  <ChevronRight size={17} aria-hidden="true" />
                </a>
              ))}
            </div>
          )}
        </section>
      )}

      {/* ------------------------- Chart + right column ---------------------- */}
      <div className="ov-top-grid">
        <section className="card card-pad ov-chart-card" aria-labelledby="ov-requests-title">
          <div className="ov-chart-head">
            <h2 id="ov-requests-title" className="section-title">
              Requests
            </h2>
            <span className="ov-chart-total desktop-only">
              {fmtInt(model.totals.requests)} total requests · {model.range.label}
            </span>
            <span className="ov-chart-total mobile-only">{model.range.label}</span>
          </div>
          <AreaChart
            points={points}
            height={isMobile ? 240 : darkDesktop ? 278 : 254}
            ariaLabel={`Requests per day, ${model.range.label}`}
            compact={isMobile}
            defaultActive={darkDesktop ? 'peak' : 'none'}
            selectedKey={selectedDay}
            onSelect={(key) => setSelectedDay((prev) => (prev === key ? null : key))}
          />
          <p className="ov-chart-hint">{isMobile ? 'Tap a point to pin that day' : 'Click a point to see that day’s projects and errors'}</p>
          {dayDetail && (
            <div className="ov-day-detail" role="region" aria-label={`Details for ${fmtDayFull(dayDetail.date)}`}>
              <div className="ov-day-head">
                <div>
                  <div className="ov-day-title">{fmtDayFull(dayDetail.date)}</div>
                  <div className="ov-day-sub">
                    {fmtInt(dayDetail.requests)} requests · {fmtInt(dayDetail.errors)} errors · {fmtPercent1(dayDetail.errorRatePct)} error rate
                  </div>
                </div>
                <button type="button" className="link-btn ov-day-clear" onClick={() => setSelectedDay(null)}>
                  Clear
                </button>
              </div>
              {dayDetail.projects.length > 0 ? (
                <div className="ov-day-projects">
                  {dayDetail.projects.slice(0, 5).map((p) => (
                    <div key={p.id} className="ov-day-project">
                      <span className="ov-day-dot" style={{ background: p.color }} aria-hidden="true" />
                      <span className="ov-day-name">{p.name}</span>
                      <span className="ov-day-num">{fmtCompact(p.requests)} req</span>
                      {p.errors > 0 && <span className="ov-day-err">{fmtInt(p.errors)} {pluralize(p.errors, 'error')}</span>}
                    </div>
                  ))}
                </div>
              ) : (
                <p className="ov-day-none">No project activity recorded for this day.</p>
              )}
              {dayDetail.deploy && (
                <p className="ov-day-deploy">
                  <Rocket size={14} aria-hidden="true" />
                  Deployed {dayDetail.deploy.workerName} · {dayDetail.deploy.version} at {fmtIstTime(dayDetail.deploy.deployedAt)} IST
                </p>
              )}
            </div>
          )}
        </section>

        {darkDesktop ? (
          <section className="card card-pad ov-quota" aria-labelledby="ov-quota-title">
            <div className="ov-quota-head">
              <h2 id="ov-quota-title" className="section-title">
                Quota
              </h2>
              <span className="ov-quota-period">Cycle · {fmtIstWeekdayLong(range.endDate + 'T12:00:00.000Z')} {xLabels[rangeDays.length - 1]}</span>
            </div>
            <div className="quota-list">
              {quotaMeters.map((m) => (
                <QuotaRow key={m.id} meter={m} />
              ))}
            </div>
            <a className="ov-quota-link" href={usageHref()}>
              View all meters & limits
              <ArrowRight size={15} aria-hidden="true" />
            </a>
          </section>
        ) : (
          <div className="ov-side-col" hidden={isMobile}>
            <section className="card card-pad ov-donut-card" aria-labelledby="ov-donut-title">
              <div className="ov-donut-wrap">
                <Donut active={activeWorkers} idle={idleWorkers} size={196} centerLabel="Workers" />
                <div className="ov-donut-legend">
                  <h2 id="ov-donut-title" className="sr-only">
                    Worker distribution
                  </h2>
                  <div className="legend-row">
                    <span className="legend-swatch legend-active" aria-hidden="true" />
                    <span className="legend-label">Active</span>
                    <span className="legend-value">{activeWorkers}</span>
                  </div>
                  <div className="legend-row">
                    <span className="legend-swatch legend-idle" aria-hidden="true" />
                    <span className="legend-label">Idle</span>
                    <span className="legend-value">{idleWorkers}</span>
                  </div>
                  <p className="legend-note">Active = handled requests on {xLabels[rangeDays.length - 1]} (UTC).</p>
                </div>
              </div>
            </section>
            {!isMobile && <AlertCallout alert={topAlert} />}
          </div>
        )}
      </div>

      {/* ------------------------------- Projects ---------------------------- */}
      {darkDesktop ? (
        <section className="ov-projects" aria-labelledby="ov-projects-title">
          <div className="ov-projects-head">
            <h2 id="ov-projects-title" className="section-title ov-projects-title">
              Projects
            </h2>
            <span className="ov-projects-sub">Activity, requests, and health for your projects.</span>
          </div>
          <div className="ov-project-grid">
            {overviewProjects.map((p) => (
              <ProjectCard key={p.id} project={p} />
            ))}
          </div>
          {unmappedProject && mappedProjects.length > 0 && (
            <p className="ov-unmapped-note">
              {unmappedProject.workersCount + unmappedProject.kv.length + unmappedProject.d1.length} unmapped{' '}
              {pluralize(unmappedProject.workersCount + unmappedProject.kv.length + unmappedProject.d1.length, 'resource')} preserved from the snapshot ·{' '}
              <a className="link-inline" href="#/resources?group=unmapped">
                review in Resources
              </a>
            </p>
          )}
        </section>
      ) : (
        <section className="card ov-projects-card" aria-labelledby="ov-projects-title">
          <div className="ov-projects-card-head">
            <h2 id="ov-projects-title" className="section-title">
              Projects
            </h2>
            <p className="section-sub">Your Cloudflare projects, workers, and activity.</p>
          </div>
          <div className="table-wrap">
            <table className="data-table ov-projects-table">
              <thead>
                <tr>
                  <th scope="col">Project</th>
                  <th scope="col" className="col-workers">Workers</th>
                  <th scope="col">Requests</th>
                  <th scope="col">Errors</th>
                  <th scope="col" className="col-deploy">Last deploy</th>
                  <th scope="col" className="col-actions">
                    <span className="sr-only">Actions</span>
                  </th>
                </tr>
              </thead>
              <tbody>
                {overviewProjects.map((p) => (
                  <tr key={p.id} className="clickable" onClick={() => navigate(projectHref(p.id))}>
                    <td>
                      <a href={projectHref(p.id)} className="project-cell-link stretched-link" onClick={(e) => e.stopPropagation()}>
                        <span className="proj-tile proj-tile-sm" style={{ background: p.color }} aria-hidden="true">
                          <ProjectGlyph icon={p.icon} size={16} />
                        </span>
                        <span className="project-cell-name">{p.name}</span>
                        <HealthPill health={p.health} label={p.healthLabel} className="project-cell-health" />
                      </a>
                    </td>
                    <td className="col-workers">{p.workersCount}</td>
                    <td>{fmtInt(p.requests)}</td>
                    <td className={cx(p.errors > 0 && 'text-danger-strong')}>{fmtInt(p.errors)}</td>
                    <td className="col-deploy">{p.lastDeploy ? fmtIstShort(p.lastDeploy.deployedAt) : <span className="muted">—</span>}</td>
                    <td className="col-actions">
                      <div onClick={(e) => e.stopPropagation()}>
                        <ActionMenu
                          ariaLabel={`Actions for ${p.name}`}
                          tip="Project actions"
                          buttonClassName="icon-btn row-menu-btn"
                          items={[
                            { label: 'Open project', onSelect: () => navigate(projectHref(p.id)) },
                            { label: 'View resources', onSelect: () => navigate('#/resources?group=' + p.id) },
                            {
                              label: 'Copy project name',
                              onSelect: async () => {
                                const ok = await copyToClipboard(p.name);
                                pushToast(ok ? `Copied "${p.name}"` : 'Clipboard is unavailable', ok ? 'success' : 'error');
                              },
                            },
                          ]}
                        />
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {unmappedProject && mappedProjects.length > 0 && (
            <p className="ov-unmapped-note ov-unmapped-inline">
              {unmappedProject.workersCount + unmappedProject.kv.length + unmappedProject.d1.length} unmapped{' '}
              {pluralize(unmappedProject.workersCount + unmappedProject.kv.length + unmappedProject.d1.length, 'resource')} ·{' '}
              <a className="link-inline" href="#/resources?group=unmapped">
                review in Resources
              </a>
            </p>
          )}
        </section>
      )}

      {/* Screen-reader hint for the range used by the active count */}
      <p className="sr-only">Active workers count workers with at least one request on the last day of the {rangeIdleNote}.</p>
    </div>
  );
}

/* -------------------------------------------------------------------------- */

function StatCell({ icon, value, label, tone = 'default', title }: { icon: React.ReactNode; value: string; label: string; tone?: 'default' | 'danger' | 'success'; title: string }) {
  return (
    <div className="stat-cell" title={title}>
      <span className={cx('stat-icon', tone !== 'default' && `stat-icon-${tone}`)} aria-hidden="true">
        {icon}
      </span>
      <span className="stat-text">
        <span className="stat-value">{value}</span>
        <span className="stat-label">{label}</span>
      </span>
    </div>
  );
}

function alertIcon(alert: AlertView) {
  if (alert.icon === 'gauge') return <MeterGlyph icon="kv" size={22} />;
  if (alert.icon === 'key') return <KeyRound size={22} aria-hidden="true" />;
  if (alert.icon === 'clock') return <CalendarClock size={22} aria-hidden="true" />;
  if (alert.icon === 'shield') return <ShieldAlert size={22} aria-hidden="true" />;
  return <Layers size={22} aria-hidden="true" />;
}

function AlertCard({ alert }: { alert: AlertView }) {
  return (
    <a className={cx('attn-card', `attn-${alert.severity}`)} href={alert.href}>
      <span className="attn-icon">{alertIcon(alert)}</span>
      <span className="attn-text">
        <span className="attn-title">
          {alert.title}
          {alert.count > 1 && <span className="attn-count">{alert.count} entries</span>}
        </span>
        <span className="attn-sub">{alert.subtitle}</span>
      </span>
      <ChevronRight size={18} aria-hidden="true" className="attn-chev" />
    </a>
  );
}

function AlertCallout({ alert }: { alert: AlertView | null }) {
  if (!alert) {
    return (
      <div className="ov-callout ov-callout-clear">
        <span className="ov-callout-icon ov-callout-icon-ok">
          <CheckCircle2 size={20} aria-hidden="true" />
        </span>
        <span className="ov-callout-text">
          <span className="ov-callout-title">All clear</span>
          <span className="ov-callout-sub">Nothing needs attention in this dataset.</span>
        </span>
      </div>
    );
  }
  return (
    <a className={cx('ov-callout', `ov-callout-${alert.severity}`)} href={alert.href}>
      <span className={cx('ov-callout-icon', alert.severity === 'error' ? 'ov-callout-icon-danger' : alert.severity === 'warning' ? 'ov-callout-icon-warn' : 'ov-callout-icon-info')}>
        <TriangleAlert size={19} aria-hidden="true" />
      </span>
      <span className="ov-callout-text">
        <span className="ov-callout-title">{alert.title}</span>
        <span className="ov-callout-sub">
          {alert.subtitle}
        </span>
      </span>
      <ChevronRight size={18} aria-hidden="true" className="ov-callout-chev" />
    </a>
  );
}

function QuotaRow({ meter }: { meter: MeterView }) {
  const tone = meterTone(meter.state);
  const barTone = tone === 'warn' ? 'warning' : tone === 'danger' ? 'danger' : tone === 'muted' ? 'muted' : 'accent';
  const format = (v: number) => (meter.unit === 'GB' ? fmtGB(v) : fmtCompact(v));
  const valueText = meter.used != null && meter.limit != null ? `${format(meter.used)} / ${format(meter.limit)}` : meter.used != null ? `${format(meter.used)} · no limit` : '— / —';
  return (
    <div className="quota-row">
      <span className="quota-icon" aria-hidden="true">
        <MeterGlyph icon={meter.icon} size={22} />
      </span>
      <div className="quota-body">
        <div className="quota-top">
          <span className="quota-label">{meter.product}</span>
          <span className="quota-value">{valueText}</span>
        </div>
        <div className="quota-bottom">
          <MeterBar percent={meter.percent} tone={barTone} segments={10} label={`${meter.product}: ${meter.percent != null ? fmtPercent(meter.percent) + ' used' : meter.stateLabel}`} />
          <span className={cx('quota-pct', `pct-${tone}`)}>{meter.percent != null ? fmtPercent(meter.percent) : meter.stateLabel}</span>
        </div>
      </div>
    </div>
  );
}

function ProjectCard({ project }: { project: ProjectView }) {
  return (
    <a className="card ov-project-card" href={projectHref(project.id)}>
      <div className="ov-project-top">
        <span className="proj-tile" style={{ background: project.color }} aria-hidden="true">
          <ProjectGlyph icon={project.icon} size={22} />
        </span>
        <span className="ov-project-title-wrap">
          <span className="ov-project-name">{project.name}</span>
          <HealthPill health={project.health} label={project.healthLabel} />
        </span>
        <ChevronRight size={19} aria-hidden="true" className="ov-project-chev" />
      </div>
      <div className="ov-project-bottom">
        <Sparkline values={project.daily} height={48} />
        <div className="ov-project-num">
          <span className="ov-project-req">{fmtCompact(project.requests)}</span>
          <span className="ov-project-req-label">requests</span>
        </div>
      </div>
    </a>
  );
}

