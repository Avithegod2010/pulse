import { useMemo } from 'react';
import {
  ArrowRight,
  CalendarDays,
  CircleAlert,
  CircleCheck,
  Clock,
  Cloud,
  Info,
  TriangleAlert,
  X,
} from 'lucide-react';
import { useApp } from '../state/AppContext';
import { Modal } from '../components/ui/Modal';
import { MeterGlyph } from '../components/ui/MeterGlyph';
import { MeterForecastCard } from '../components/MeterForecastCard';
import { ProviderGlyph } from '../components/icons/Glyphs';
import { Badge, MeterBar, cx, meterTone } from '../components/ui/Ui';
import { BarChart, type BarDatum } from '../components/charts/MiniCharts';
import { navigate, type Route } from '../router';
import { groupResets, type ExternalProviderView, type MeterView } from '../lib/derive';
import {
  fmtDay,
  fmtDayFull,
  fmtDayWeekday,
  fmtGB,
  fmtInt,
  fmtIstDayMonth,
  fmtIstTime,
  fmtPercent,
  pluralize,
} from '../lib/format';

type UsageRoute = Extract<Route, { name: 'usage' }>;

function formatUnitValue(meter: MeterView, value: number): string {
  if (meter.unit === 'GB') return fmtGB(value);
  if (meter.unit === 'build minutes') return fmtInt(value);
  return fmtInt(value);
}

function formatUsedLimit(meter: MeterView): string {
  if (meter.used == null && meter.limit == null) return '— / —';
  const used = meter.used != null ? formatUnitValue(meter, meter.used) : '—';
  const limit = meter.limit != null ? formatUnitValue(meter, meter.limit) : '—';
  return `${used} / ${limit}`;
}

function barTone(meter: MeterView): 'accent' | 'warning' | 'danger' | 'muted' {
  const tone = meterTone(meter.state);
  return tone === 'warn' ? 'warning' : tone === 'danger' ? 'danger' : tone === 'muted' ? 'muted' : 'accent';
}

function stateToneClass(meter: MeterView): 'ok' | 'warn' | 'danger' | 'muted' | 'zero' {
  return meterTone(meter.state);
}

export function UsagePage({ route }: { route: UsageRoute }) {
  const { model, source, dataMode, isMobile, selectedMeter, setSelectedMeter } = useApp();
  const meters = model.latestMeters;
  const cycleDay = model.window.endDate;

  const activeId = (() => {
    if (route.meter && meters.some((m) => m.id === route.meter)) return route.meter;
    if (meters.some((m) => m.id === selectedMeter)) return selectedMeter;
    return meters[0]?.id ?? 'workers-requests';
  })();
  const active = meters.find((m) => m.id === activeId) ?? meters[0];

  const select = (id: string) => {
    setSelectedMeter(id);
    navigate(`#/usage?meter=${encodeURIComponent(id)}`, { replace: true });
  };

  const resetGroups = useMemo(() => groupResets(meters), [meters]);
  const trendData: BarDatum[] = active
    ? active.trend.map((p) => ({ key: p.date, label: fmtDay(p.date), tooltipLabel: fmtDayFull(p.date), value: p.value }))
    : [];

  const warnings = meters.filter((m) => m.state === 'warning' || m.state === 'critical');
  const missingLimits = meters.filter((m) => m.state === 'missing' || m.state === 'partial').length;
  const planOk = Boolean(model.meta);
  const allWithin = warnings.length === 0 && missingLimits === 0;

  return (
    <div className="page usage-page">
      <div className="page-head">
        <div className="page-head-main">
          <h1 className="page-title">{isMobile ? 'Usage' : 'Usage & limits'}</h1>
          <p className="page-sub usage-sub">
            {isMobile ? 'Resource usage and limits.' : `Cloudflare resource allowances for ${model.meta?.workspaceName ?? 'Pulse workspace'}.`}
            <span className={cx('data-source-chip', dataMode === 'demo' ? 'is-demo' : 'is-snapshot')}>{source.label}</span>
          </p>
        </div>
        <div className="page-head-actions">
          <span className="cycle-chip has-tip" data-tip="Meter values are anchored to the latest day in the snapshot window" data-place="bottom-end">
            <CalendarDays size={17} aria-hidden="true" />
            {isMobile ? `Cycle · ${fmtDay(cycleDay)}` : `Latest cycle · ${fmtDay(cycleDay)} (UTC)`}
          </span>
        </div>
      </div>

      {dataMode === 'snapshot' && (
        <div className="notice notice-info">
          <span className="notice-icon">
            <Info size={16} aria-hidden="true" />
          </span>
          <span>
            <strong>Limits aren’t included in snapshot imports.</strong> Usage totals cover the {model.window.days.length} UTC days of the observation window; limits, remaining amounts and reset times show as unavailable instead of guessing.
          </span>
        </div>
      )}
      {source.stale && (
        <div className="notice notice-warning">
          <span className="notice-icon">
            <TriangleAlert size={16} aria-hidden="true" />
          </span>
          <span>
            <strong>Stale data.</strong> {source.staleReason}
          </span>
        </div>
      )}

      {/* ------------------------------ Desktop layout ---------------------- */}
      {!isMobile && (
        <div className="usage-grid">
          <section className="card usage-main" aria-labelledby="usage-cf-title">
            <div className="usage-provider-head">
              <span className="usage-cloud" aria-hidden="true">
                <Cloud size={26} fill="currentColor" strokeWidth={1.2} />
              </span>
              <div className="usage-provider-title">
                <h2 id="usage-cf-title" className="usage-provider-name">
                  Cloudflare
                </h2>
                <p className="usage-provider-sub">
                  {planOk ? model.meta!.limits.planName : 'Imported snapshot · usage totals without plan limits'}
                </p>
              </div>
              <span className={cx('usage-provider-state', allWithin ? 'is-ok' : warnings.length > 0 ? 'is-warn' : 'is-muted')}>
                <span className="state-dot" aria-hidden="true" />
                {warnings.length > 0
                  ? `${warnings.length} ${pluralize(warnings.length, 'meter')} need attention`
                  : missingLimits > 0
                    ? 'Limits not available'
                    : 'All meters within limits'}
              </span>
            </div>

            <div className="usage-table-head" aria-hidden="true">
              <span>Product</span>
              <span>Usage (this cycle)</span>
              <span>Used / Limit</span>
              <span>Reset (IST)</span>
            </div>

            <ul className="usage-rows" aria-label="Cloudflare meters">
              {meters.map((m) => {
                const selected = m.id === activeId;
                const tone = stateToneClass(m);
                const usedLimit = formatUsedLimit(m);
                return (
                  <li key={m.id}>
                    <button
                      type="button"
                      className={cx('usage-row', selected && 'is-selected')}
                      aria-pressed={selected}
                      onClick={() => select(m.id)}
                    >
                      <span className="usage-prod">
                        <span className="usage-prod-icon" aria-hidden="true">
                          <MeterGlyph icon={m.icon} size={21} />
                        </span>
                        <span className="usage-prod-text">
                          <span className="usage-prod-name">{m.product}</span>
                          <span className={cx('usage-prod-state', `tone-text-${tone}`)}>
                            <span className={cx('state-dot', `tone-${tone}`)} aria-hidden="true" />
                            {m.stateLabel}
                          </span>
                        </span>
                      </span>
                      <span className="usage-bar-cell">
                        <MeterBar percent={m.percent} tone={barTone(m)} segments={10} label={`${m.product}: ${m.stateLabel}`} />
                        <span className={cx('usage-bar-caption', `tone-text-${tone}`)}>
                          {m.percent != null ? `${fmtPercent(m.percent)} used` : m.stateLabel}
                          {m.percent != null && m.remaining != null && (
                            <span className="usage-bar-remaining"> · {formatUnitValue(m, m.remaining)} left</span>
                          )}
                        </span>
                      </span>
                      <span className="usage-used-cell">
                        <span className="usage-used">{usedLimit}</span>
                        <span className="usage-unit">{m.unit}</span>
                      </span>
                      <span className="usage-reset-cell">
                        <span className="usage-reset-main">
                          <Clock size={14} aria-hidden="true" />
                          {m.resetLabel}
                        </span>
                        <span className="usage-reset-sub">{m.periodLabel}</span>
                      </span>
                    </button>
                  </li>
                );
              })}
            </ul>
            <p className="usage-source-foot">
              Every meter keeps its own unit, limit, period and reset rule — totals are never added across different units. Source for the selected meter is shown in the panel on the right.
            </p>
          </section>

          <aside className="card usage-side" aria-label="Resets and selected meter">
            <section className="usage-side-section">
              <h2 className="section-title usage-side-title">Upcoming resets</h2>
              {resetGroups.length === 0 ? (
                <p className="usage-side-empty">No reset schedule is included in this source.</p>
              ) : (
                <div className="reset-groups">
                  {resetGroups.map((g) => (
                    <div key={g.resetAt} className="reset-group">
                      <div className="reset-group-head">
                        <span className="reset-date">{fmtDayWeekday(g.resetAt.slice(0, 10))}</span>
                        <span className="reset-count">({g.meters.length})</span>
                      </div>
                      <ul className="reset-list">
                        {g.meters.map((m) => (
                          <li key={m.id}>
                            <button type="button" className={cx('reset-row', m.id === activeId && 'is-active')} onClick={() => select(m.id)}>
                              <Clock size={14} aria-hidden="true" />
                              <span className="reset-time">{fmtIstTime(g.resetAt)} IST</span>
                              <span className="reset-name">{m.product}</span>
                            </button>
                          </li>
                        ))}
                      </ul>
                    </div>
                  ))}
                </div>
              )}
            </section>

            {active && (
              <section className="usage-side-section usage-side-detail" aria-labelledby="usage-detail-title">
                <div className="usage-detail-head">
                  <h2 id="usage-detail-title" className="section-title usage-side-title">
                    {active.product}
                  </h2>
                  <Badge tone={active.state === 'ok' ? 'success' : active.state === 'verified-zero' ? 'success' : active.state === 'warning' ? 'warning' : active.state === 'critical' ? 'danger' : 'muted'}>
                    {active.stateLabel}
                  </Badge>
                </div>
                <div className="usage-detail-values">
                  <span className="usage-detail-used">
                    {active.used == null && active.limit == null ? '—' : `${active.used != null ? formatUnitValue(active, active.used) : '—'} / ${active.limit != null ? formatUnitValue(active, active.limit) : '—'}`}
                    <span className="usage-detail-unit"> {active.unit}</span>
                  </span>
                  <span className={cx('usage-detail-pct', active.percent != null ? 'is-accent' : 'is-muted')}>
                    {active.percent != null ? `${fmtPercent(active.percent)} used` : active.stateLabel}
                  </span>
                </div>
                {active.trendAvailable && active.trend.some((p) => p.value > 0) ? (
                  <BarChart data={trendData} height={182} ariaLabel={`${active.product} daily trend, ${model.window.days.length} UTC days`} unit={active.unit} tone={active.state === 'warning' ? 'warning' : 'accent'} />
                ) : (
                  <div className="usage-trend-empty">
                    <Info size={16} aria-hidden="true" />
                    <span>
                      {active.id === 'builds' && dataMode === 'snapshot'
                        ? 'No daily trend: snapshot files only include the build-limit flag, not exact minutes.'
                        : active.id === 'd1-storage' && active.used != null
                          ? 'Storage is a point-in-time total, so there is no daily trend to chart.'
                          : 'No daily trend is available for this meter in the current source.'}
                    </span>
                  </div>
                )}
                <dl className="usage-detail-dl">
                  <div>
                    <dt>Used (cycle)</dt>
                    <dd>{active.used != null ? `${formatUnitValue(active, active.used)} ${active.unit}` : '—'}</dd>
                  </div>
                  <div>
                    <dt>Limit</dt>
                    <dd>{active.limit != null ? `${formatUnitValue(active, active.limit)} ${active.unit}` : 'Not provided'}</dd>
                  </div>
                  <div>
                    <dt>Remaining</dt>
                    <dd>{active.remaining != null ? `${formatUnitValue(active, active.remaining)} ${active.unit}` : '—'}</dd>
                  </div>
                  <div>
                    <dt>Period</dt>
                    <dd>{active.periodLabel}</dd>
                  </div>
                  <div>
                    <dt>Reset</dt>
                    <dd>{active.resetLabel}</dd>
                  </div>
                  <div>
                    <dt>Source</dt>
                    <dd>{active.source}</dd>
                  </div>
                </dl>
                <MeterForecastCard meter={active} windowEndDate={model.window.endDate} />
                {active.note && <p className="usage-detail-note">{active.note}</p>}
              </section>
            )}
          </aside>
        </div>
      )}

      {/* ------------------------------ Mobile layout ----------------------- */}
      {isMobile && (
        <div className="usage-mobile">
          <section className="card card-pad" aria-labelledby="usage-m-limits">
            <h2 id="usage-m-limits" className="section-title">
              Limits
            </h2>
            <p className="section-sub">Usage vs. plan limits for this workspace.</p>
            <ul className="um-list">
              {meters.map((m) => {
                const tone = stateToneClass(m);
                return (
                  <li key={m.id}>
                    <button type="button" className="um-row" onClick={() => select(m.id)} aria-label={`${m.product}: ${m.stateLabel}. Open details`}>
                      <span className="um-icon" aria-hidden="true">
                        <MeterGlyph icon={m.icon} size={22} />
                      </span>
                      <span className="um-body">
                        <span className="um-top">
                          <span className="um-name">{m.product}</span>
                          <span className="um-value">{m.used != null && m.limit != null ? `${formatUnitValue(m, m.used)} / ${formatUnitValue(m, m.limit)}` : m.used != null ? `${formatUnitValue(m, m.used)} · no limit` : '—'}</span>
                        </span>
                        <MeterBar percent={m.percent} tone={barTone(m)} segments={10} label={`${m.product}: ${m.stateLabel}`} />
                        <span className="um-sub">
                          <span className={cx('tone-text-' + tone)}>
                            {m.percent != null ? `${fmtPercent(m.percent)} used` : m.stateLabel}
                            {m.percent != null && m.remaining != null ? ` · ${formatUnitValue(m, m.remaining)} left` : ''}
                          </span>
                          <span className="um-reset">{m.resetAt ? `Resets ${fmtIstDayMonth(m.resetAt)}, ${fmtIstTime(m.resetAt)} IST` : m.resetLabel}</span>
                        </span>
                      </span>
                    </button>
                  </li>
                );
              })}
            </ul>
          </section>

          {warnings.length > 0 ? (
            <div className="notice notice-warning um-status">
              <span className="notice-icon">
                <CircleAlert size={18} aria-hidden="true" />
              </span>
              <span>
                <strong>{warnings.length} {pluralize(warnings.length, 'meter')} need attention.</strong> {warnings.map((m) => `${m.product} is at ${m.percent != null ? fmtPercent(m.percent) : m.stateLabel} of its ${m.periodKind === 'daily' ? 'daily' : 'monthly'} limit`).join('; ')}. Tap the meter for details.
              </span>
            </div>
          ) : missingLimits > 0 ? (
            <div className="notice notice-info um-status">
              <span className="notice-icon">
                <Info size={18} aria-hidden="true" />
              </span>
              <span>
                <strong>Usage only.</strong> No usage meter is over a known limit, but {missingLimits} {pluralize(missingLimits, 'meter')} {missingLimits === 1 ? 'has' : 'have'} no limit in this source.
              </span>
            </div>
          ) : (
            <div className="notice notice-success um-status">
              <span className="notice-icon">
                <CircleCheck size={19} aria-hidden="true" />
              </span>
              <span>
                <strong>All within limits.</strong> No action needed.
              </span>
            </div>
          )}

          {resetGroups.length > 0 && (
            <section className="card card-pad" aria-labelledby="usage-m-resets">
              <h2 id="usage-m-resets" className="section-title">
                Upcoming resets
              </h2>
              <div className="reset-groups" style={{ marginTop: 10 }}>
                {resetGroups.map((g) => (
                  <div key={g.resetAt} className="reset-group">
                    <div className="reset-group-head">
                      <span className="reset-date">{fmtDayWeekday(g.resetAt.slice(0, 10))}</span>
                      <span className="reset-count">({g.meters.length})</span>
                    </div>
                    <ul className="reset-list">
                      {g.meters.map((m) => (
                        <li key={m.id}>
                          <button type="button" className="reset-row" onClick={() => select(m.id)}>
                            <Clock size={14} aria-hidden="true" />
                            <span className="reset-time">{fmtIstTime(g.resetAt)} IST</span>
                            <span className="reset-name">{m.product}</span>
                          </button>
                        </li>
                      ))}
                    </ul>
                  </div>
                ))}
              </div>
            </section>
          )}
        </div>
      )}

      {/* --------------------------- Other providers ------------------------ */}
      <section className="card usage-providers" aria-labelledby="usage-other-title">
        <div className="usage-providers-head">
          <div>
            <h2 id="usage-other-title" className="section-title">
              Other provider balances
            </h2>
            <p className="section-sub">Optional sources stay disconnected until a server-side adapter supplies real data. Nothing here is estimated.</p>
          </div>
        </div>
        <ul className="ext-list">
          {model.externalProviders.map((p) => (
            <ExternalProviderRow key={p.id} provider={p} />
          ))}
        </ul>
      </section>

      {/* --------------------------- Mobile meter sheet --------------------- */}
      {isMobile && active && (
        <Modal open={Boolean(route.meter)} onClose={() => navigate('#/usage', { replace: true })} labelledBy="meter-sheet-title" variant="sheet" className="resource-sheet">
          <div className="sheet-grabber" aria-hidden="true" />
          <div className="resource-sheet-close">
            <button type="button" className="icon-btn" aria-label="Close meter details" onClick={() => navigate('#/usage', { replace: true })}>
              <X size={18} aria-hidden="true" />
            </button>
          </div>
          <div className="meter-sheet">
            <div className="meter-sheet-head">
              <span className="usage-prod-icon" aria-hidden="true">
                <MeterGlyph icon={active.icon} size={24} />
              </span>
              <div>
                <h2 id="meter-sheet-title" className="section-title">
                  {active.product}
                </h2>
                <p className="section-sub">{active.stateLabel} · {active.source}</p>
              </div>
            </div>
            <div className="usage-detail-values">
              <span className="usage-detail-used">
                {formatUsedLimit(active)}
                <span className="usage-detail-unit"> {active.unit}</span>
              </span>
              <span className={cx('usage-detail-pct', active.percent != null ? 'is-accent' : 'is-muted')}>{active.percent != null ? `${fmtPercent(active.percent)} used` : active.stateLabel}</span>
            </div>
            <MeterBar percent={active.percent} tone={barTone(active)} segments={10} label={`${active.product}: ${active.stateLabel}`} />
            {active.trendAvailable && active.trend.some((p) => p.value > 0) ? (
              <BarChart data={trendData} height={190} ariaLabel={`${active.product} daily trend`} unit={active.unit} tone={active.state === 'warning' ? 'warning' : 'accent'} />
            ) : (
              <div className="usage-trend-empty">
                <Info size={16} aria-hidden="true" />
                <span>
                  {active.id === 'builds' && dataMode === 'snapshot'
                    ? 'Snapshot files only include the build-limit flag, not exact minutes.'
                    : active.id === 'd1-storage' && active.used != null
                      ? 'Storage is a point-in-time total; no daily trend exists.'
                      : 'No daily trend is available for this meter.'}
                </span>
              </div>
            )}
            <dl className="usage-detail-dl">
              <div>
                <dt>Used (cycle)</dt>
                <dd>{active.used != null ? `${formatUnitValue(active, active.used)} ${active.unit}` : '—'}</dd>
              </div>
              <div>
                <dt>Limit</dt>
                <dd>{active.limit != null ? `${formatUnitValue(active, active.limit)} ${active.unit}` : 'Not provided'}</dd>
              </div>
              <div>
                <dt>Remaining</dt>
                <dd>{active.remaining != null ? `${formatUnitValue(active, active.remaining)} ${active.unit}` : '—'}</dd>
              </div>
              <div>
                <dt>Period</dt>
                <dd>{active.periodLabel}</dd>
              </div>
              <div>
                <dt>Reset</dt>
                <dd>{active.resetLabel}</dd>
              </div>
              <div>
                <dt>Source</dt>
                <dd>{active.source}</dd>
              </div>
            </dl>
            <MeterForecastCard meter={active} windowEndDate={model.window.endDate} />
            {active.note && <p className="usage-detail-note">{active.note}</p>}
          </div>
        </Modal>
      )}
      {isMobile && !route.meter && <span className="sr-only">Select a meter to view its daily trend and source.</span>}
    </div>
  );
}

function ExternalProviderRow({ provider }: { provider: ExternalProviderView }) {
  const href = '#/connections?section=providers';
  return (
    <li className="ext-item">
      <a className="ext-row" href={href}>
        <span className={`ext-icon ext-icon-${provider.id}`} aria-hidden="true">
          <ProviderGlyph id={provider.id} size={24} />
        </span>
        <span className="ext-text">
          <span className="ext-name">{provider.name}</span>
          <span className="ext-state">
            <span className="state-dot tone-muted" aria-hidden="true" />
            {provider.stateLabel} · optional
          </span>
        </span>
        <span className="ext-value-col">
          <span className="ext-value">— / —</span>
          <span className="ext-unit">{provider.meters[0]?.unit ?? ''}</span>
        </span>
        <span className="ext-bar-col">
          <MeterBar percent={null} tone="muted" segments={10} label={`${provider.name}: not connected`} />
          <span className="ext-bar-note">No data source connected</span>
        </span>
        <span className="ext-right">
          <span className="ext-right-label">Not connected</span>
          <ArrowRight size={17} aria-hidden="true" />
        </span>
      </a>
      {provider.meters.length > 1 && (
        <ul className="ext-sublist" aria-label={`${provider.name} planned meters`}>
          {provider.meters.map((m) => (
            <li key={m.name} className="ext-subrow">
              <span className="ext-subname">{m.name}</span>
              <span className="ext-subunit">{m.unit}</span>
              <MeterBar percent={null} tone="muted" segments={10} label={`${m.name}: not connected`} />
              <span className="ext-sublabel">{m.stateLabel}</span>
            </li>
          ))}
        </ul>
      )}
    </li>
  );
}
