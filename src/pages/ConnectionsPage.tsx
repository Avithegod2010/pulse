import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Check,
  CheckCircle2,
  CircleAlert,
  CircleDot,
  CircleX,
  Clock,
  Download,
  FileJson,
  FlaskConical,
  Hand,
  HardDrive,
  Info,
  KeyRound,
  BookOpen,
  Pencil,
  PlayCircle,
  Sparkles,
  Volume2,
  X,
  Plug,
  RotateCcw,
  ShieldCheck,
  Trash2,
  Upload,
  RefreshCw,
} from 'lucide-react';
import { useApp } from '../state/AppContext';
import { ConfirmDialog } from '../components/ui/Modal';
import { ProviderGlyph } from '../components/icons/Glyphs';
import { Badge, Button, cx } from '../components/ui/Ui';
import { ThemePicker } from '../components/ThemePicker';
import { probeLiveAdapter, type LiveProbeResult } from '../lib/providers/cloudflareWorkerProvider';
import { triggerFeedback } from '../lib/feedback';
import { fmtDayFull, fmtIstDateTime, fmtIstShort, fmtRangeLabel, fmtUtcDateTime, pluralize, utcDateOf } from '../lib/format';
import type { CoverageState } from '../lib/types';
import type { Route } from '../router';

type ConnectionsRoute = Extract<Route, { name: 'connections' }>;

function coverageBadge(state: CoverageState): { label: string; tone: 'success' | 'warning' | 'muted' | 'info' } {
  switch (state) {
    case 'covered':
      return { label: 'Covered', tone: 'success' };
    case 'simulated':
      return { label: 'Simulated', tone: 'warning' };
    case 'partial':
      return { label: 'Partial', tone: 'warning' };
    default:
      return { label: 'Missing', tone: 'muted' };
  }
}

function CoverageIcon({ state }: { state: CoverageState }) {
  if (state === 'covered') return <CheckCircle2 size={18} aria-hidden="true" className="cov-ok" />;
  if (state === 'simulated') return <FlaskConical size={18} aria-hidden="true" className="cov-warn" />;
  if (state === 'partial') return <CircleDot size={18} aria-hidden="true" className="cov-warn" />;
  return <CircleX size={18} aria-hidden="true" className="cov-miss" />;
}

export function ConnectionsPage({ route }: { route: ConnectionsRoute }) {
  const app = useApp();
  const {
    model,
    meta,
    source,
    dataMode,
    importError,
    dismissImportError,
    importSnapshotFile,
    exportSnapshot,
    resetToDemo,
    notes,
    favorites,
    acks,
    checks,
    savedViews,
    clearLocalUserData,
    sidebarCollapsed,
    toggleSidebar,
    isMobile,
    pushToast,
    feedback,
    setFeedback,
    openTour,
    snapshots,
    activeSnapshotId,
    activateSnapshot,
    renameSnapshot,
    deleteSnapshot,
    reduceMotion,
    setReduceMotion,
  } = app;

  const fileRef = useRef<HTMLInputElement>(null);
  const [confirmDemo, setConfirmDemo] = useState(false);
  const [confirmLocal, setConfirmLocal] = useState(false);
  const [renameId, setRenameId] = useState<string | null>(null);
  const [renameValue, setRenameValue] = useState('');
  const [deleteSnapId, setDeleteSnapId] = useState<string | null>(null);
  const orderedSnapshots = useMemo(
    () => [...snapshots].sort((a, b) => Date.parse(b.importedAt) - Date.parse(a.importedAt)),
    [snapshots],
  );

  const updateFeedback = (patch: { sound?: boolean; haptics?: boolean }) => {
    setFeedback(patch);
    if (patch.sound === true || patch.haptics === true) triggerFeedback('select');
    else triggerFeedback('tap');
    if (patch.sound !== undefined) pushToast(patch.sound ? 'Sound on' : 'Sound off', 'info');
    else if (patch.haptics !== undefined) pushToast(patch.haptics ? 'Touch feedback on' : 'Touch feedback off', 'info');
  };
  const [probe, setProbe] = useState<{ checking: boolean; result: LiveProbeResult | null }>({ checking: false, result: null });
  const [dragging, setDragging] = useState(false);

  useEffect(() => {
    if (!route.section) return;
    const id = route.section === 'providers' ? 'providers' : route.section === 'data' ? 'data-source' : 'coverage';
    const t = window.setTimeout(() => {
      document.getElementById(id)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }, 80);
    return () => window.clearTimeout(t);
  }, [route.section]);

  const localCounts = useMemo(
    () => ({
      notes: Object.keys(notes).length,
      favorites: favorites.length,
      acks: Object.keys(acks).length,
      checklists: Object.values(checks).filter((arr) => arr.some(Boolean)).length,
      views: savedViews.length,
    }),
    [notes, favorites, acks, checks, savedViews],
  );

  const handleFile = async (file: File | null | undefined) => {
    if (!file) return;
    const ok = await importSnapshotFile(file);
    if (ok) {
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
    if (fileRef.current) fileRef.current.value = '';
  };

  const runProbe = async () => {
    setProbe({ checking: true, result: null });
    const result = await probeLiveAdapter();
    setProbe({ checking: false, result });
  };

  const syncLabel = source.lastSyncAt ? fmtIstDateTime(source.lastSyncAt) : 'No successful sync yet';

  return (
    <div className="page conn-page">
      <div className="page-head">
        <div className="page-head-main">
          <h1 className="page-title">Connections &amp; settings</h1>
          <p className="page-sub">Data sources, permissions, import/export and local preferences.</p>
        </div>
        <div className="page-head-actions">
          <span className={cx('data-source-chip', dataMode === 'demo' ? 'is-demo' : dataMode === 'snapshot' ? 'is-snapshot' : '')}>
            <span className={cx('state-dot', dataMode === 'demo' ? 'tone-zero' : 'tone-warn')} aria-hidden="true" />
            {source.label}
          </span>
        </div>
      </div>

      {/* ------------------------------ Data source --------------------------- */}
      <section className="card card-pad conn-card" id="data-source" aria-labelledby="conn-source-title">
        <div className="conn-card-head">
          <div>
            <h2 id="conn-source-title" className="section-title">
              Data source
            </h2>
            <p className="section-sub">{source.description}</p>
          </div>
          <Badge tone={dataMode === 'demo' ? 'accent' : dataMode === 'snapshot' ? 'info' : 'success'}>{dataMode === 'demo' ? 'Demo data' : dataMode === 'snapshot' ? 'Imported snapshot' : 'Live'}</Badge>
        </div>

        <dl className="conn-dl">
          <div>
            <dt>Source mode</dt>
            <dd>{dataMode === 'demo' ? 'Built-in synthetic dataset · offline' : dataMode === 'snapshot' ? 'Manual snapshot adapter · saved in this browser' : 'Server-side Cloudflare adapter'}</dd>
          </div>
          <div>
            <dt>Observation window (UTC)</dt>
            <dd>
              {fmtDayFull(model.window.startDate)} – {fmtDayFull(model.window.endDate)} · {model.window.days.length} {pluralize(model.window.days.length, 'day')}
              <span className="conn-dd-sub">{fmtUtcDateTime(model.window.startIso)} → {fmtUtcDateTime(model.window.endIso)}</span>
            </dd>
          </div>
          <div>
            <dt>Last successful sync</dt>
            <dd>
              {syncLabel}
              {source.lastSyncAt && <span className="conn-dd-sub">{fmtUtcDateTime(source.lastSyncAt)} · {dataMode === 'demo' ? 'demo snapshot timestamp' : 'imported locally'}</span>}
            </dd>
          </div>
          {dataMode === 'snapshot' && (
            <div>
              <dt>Imported file</dt>
              <dd>
                <span className="mono">{source.fileName ?? 'snapshot.json'}</span>
                {source.importedAt && <span className="conn-dd-sub">Imported {fmtIstDateTime(source.importedAt)} · saved in this browser · removed by Reset to demo or Reset all local data</span>}
              </dd>
            </div>
          )}
          <div>
            <dt>Plan &amp; billing</dt>
            <dd>
              {meta ? meta.limits.planName : 'Not provided'}
              <span className="conn-dd-sub">Billing and subscription details are not read from any provider.</span>
            </dd>
          </div>
          <div>
            <dt>Freshness</dt>
            <dd>
              {source.stale ? (
                <span className="conn-stale">Stale — {source.staleReason}</span>
              ) : dataMode === 'demo' ? (
                'Demo window is fixed and clearly labelled; not treated as live.'
              ) : (
                'Within 7 days of the window end (not stale).'
              )}
            </dd>
          </div>
        </dl>

        {/* import / export / reset */}
        <div
          className={cx('conn-io', dragging && 'is-dragging')}
          onDragOver={(e) => {
            e.preventDefault();
            setDragging(true);
          }}
          onDragLeave={() => setDragging(false)}
          onDrop={(e) => {
            e.preventDefault();
            setDragging(false);
            const file = e.dataTransfer.files?.[0];
            if (file) void handleFile(file);
          }}
        >
          <input
            ref={fileRef}
            id="snapshot-file-input"
            className="sr-only"
            type="file"
            accept=".json,application/json"
            aria-label="Choose a Pulse snapshot JSON file to import"
            onChange={(e) => void handleFile(e.target.files?.[0])}
          />
          <div className="conn-io-text">
            <div className="conn-io-title">
              <FileJson size={18} aria-hidden="true" />
              Import &amp; export snapshots
            </div>
            <p>
              Imports accept Pulse JSON shaped as <span className="mono">{'{start,end,scripts,build,w,k,errors}'}</span>. Invalid files are rejected with a path-addressed reason and your current data is kept. Valid imports are saved in this browser only, so they survive reloads; nothing leaves this device.
            </p>
          </div>
          <div className="conn-io-actions">
            <Button variant="primary" icon={<Upload size={16} aria-hidden="true" />} onClick={() => fileRef.current?.click()}>
              Import snapshot…
            </Button>
            <Button variant="secondary" icon={<Download size={16} aria-hidden="true" />} onClick={exportSnapshot}>
              Export snapshot
            </Button>
            {dataMode !== 'demo' && (
              <Button variant="secondary" icon={<RotateCcw size={16} aria-hidden="true" />} onClick={() => setConfirmDemo(true)}>
                Reset to demo
              </Button>
            )}
          </div>
          <p className="conn-drop-hint">Tip: you can also drop a <span className="mono">.json</span> snapshot file anywhere on this panel.</p>
        </div>

        {importError && (
          <div className="conn-import-error" role="alert">
            <div className="conn-import-error-head">
              <span className="conn-import-error-title">
                <CircleAlert size={18} aria-hidden="true" />
                {importError.message}
              </span>
              <button type="button" className="icon-btn" aria-label="Dismiss import error" onClick={dismissImportError}>
                <CircleX size={17} aria-hidden="true" />
              </button>
            </div>
            <p className="conn-import-error-file">
              File: <span className="mono">{importError.fileName}</span> · your current data is unchanged.
            </p>
            {importError.details.length > 0 && (
              <ul className="conn-import-error-list">
                {importError.details.slice(0, 8).map((d, i) => (
                  <li key={i} className="mono">
                    {d}
                  </li>
                ))}
                {importError.details.length > 8 && <li>…and {importError.details.length - 8} more issue(s).</li>}
              </ul>
            )}
          </div>
        )}

        {/* Snapshot library timeline */}
        <div className="snap-library" id="snapshot-library">
          <div className="snap-lib-head">
            <div>
              <h3 className="conn-subtitle">Snapshot library</h3>
              <p className="snap-lib-sub">
                Named snapshots captured in this browser. Switch between them any time from the header. {snapshots.length} of 20 saved.
              </p>
            </div>
            <span className="count-pill">{snapshots.length}</span>
          </div>
          {orderedSnapshots.length === 0 ? (
            <p className="snap-lib-empty">
              No saved snapshots yet. Each valid import is kept here with its capture time and window, so you can jump back and forth without re-importing.
            </p>
          ) : (
            <ol className="snap-timeline" aria-label="Saved snapshots timeline">
              {orderedSnapshots.map((s) => {
                const active = s.id === activeSnapshotId;
                const editing = renameId === s.id;
                return (
                  <li key={s.id} className={cx('snap-item', active && 'is-active')}>
                    <span className="snap-dot" aria-hidden="true" />
                    <div className="snap-main">
                      {editing ? (
                        <form
                          className="snap-rename"
                          onSubmit={(e) => {
                            e.preventDefault();
                            renameSnapshot(s.id, renameValue);
                            setRenameId(null);
                          }}
                        >
                          <input
                            className="input"
                            value={renameValue}
                            maxLength={40}
                            aria-label={`New name for ${s.name}`}
                            autoFocus
                            onChange={(ev) => setRenameValue(ev.target.value)}
                          />
                          <button type="submit" className="snap-icon-btn is-accent" aria-label={`Save name for ${s.name}`} title="Save name">
                            <Check size={15} aria-hidden="true" />
                          </button>
                          <button type="button" className="snap-icon-btn" aria-label="Cancel rename" title="Cancel" onClick={() => setRenameId(null)}>
                            <X size={15} aria-hidden="true" />
                          </button>
                        </form>
                      ) : (
                        <>
                          <div className="snap-row">
                            <span className="snap-name">{s.name}</span>
                            {active && <Badge tone="success">Active</Badge>}
                          </div>
                          <div className="snap-meta">
                            Captured {fmtIstShort(s.importedAt)} IST · {fmtRangeLabel(utcDateOf(s.snapshot.start), utcDateOf(s.snapshot.end))} · {s.snapshot.scripts.length} scripts
                            {s.fileName ? ` · ${s.fileName}` : ''}
                          </div>
                        </>
                      )}
                    </div>
                    {!editing && (
                      <div className="snap-actions">
                        {!active && (
                          <button type="button" className="btn btn-secondary btn-sm snap-use" onClick={() => activateSnapshot(s.id)}>
                            Use
                          </button>
                        )}
                        <button
                          type="button"
                          className="snap-icon-btn"
                          aria-label={`Rename ${s.name}`}
                          title="Rename snapshot"
                          onClick={() => {
                            setRenameId(s.id);
                            setRenameValue(s.name);
                          }}
                        >
                          <Pencil size={15} aria-hidden="true" />
                        </button>
                        <button
                          type="button"
                          className="snap-icon-btn is-danger"
                          aria-label={`Delete ${s.name}`}
                          title="Delete saved snapshot"
                          onClick={() => setDeleteSnapId(s.id)}
                        >
                          <Trash2 size={15} aria-hidden="true" />
                        </button>
                      </div>
                    )}
                  </li>
                );
              })}
            </ol>
          )}
        </div>
      </section>

      {/* --------------------------- Coverage & gaps -------------------------- */}
      <section className="card card-pad conn-card" id="coverage" aria-labelledby="conn-coverage-title">
        <div className="conn-card-head">
          <div>
            <h2 id="conn-coverage-title" className="section-title">
              Read coverage &amp; permission gaps
            </h2>
            <p className="section-sub">What this source can and cannot tell you. Missing data is shown as missing — never filled in.</p>
          </div>
        </div>

        <ul className="cov-grid">
          {source.coverage.map((c) => {
            const b = coverageBadge(c.state);
            return (
              <li key={c.id} className="cov-item">
                <span className="cov-icon">
                  <CoverageIcon state={c.state} />
                </span>
                <span className="cov-text">
                  <span className="cov-top">
                    <span className="cov-label">{c.label}</span>
                    <Badge tone={b.tone}>{b.label}</Badge>
                  </span>
                  <span className="cov-detail">{c.detail}</span>
                </span>
              </li>
            );
          })}
        </ul>

        <div className="conn-gaps">
          <h3 className="conn-subtitle">Permission gaps</h3>
          <ul className="gap-list">
            {source.gaps.map((g) => (
              <li key={g.id} className={cx('gap-item', `gap-${g.severity}`)}>
                <span className="gap-icon" aria-hidden="true">
                  {g.severity === 'warning' ? <KeyRound size={18} /> : <Info size={18} />}
                </span>
                <span className="gap-text">
                  <span className="gap-title">{g.title}</span>
                  <span className="gap-detail">{g.detail}</span>
                </span>
              </li>
            ))}
          </ul>
        </div>
      </section>

      {/* ------------------------------- Providers ---------------------------- */}
      <section className="card card-pad conn-card" id="providers" aria-labelledby="conn-providers-title">
        <div className="conn-card-head">
          <div>
            <h2 id="conn-providers-title" className="section-title">
              Providers &amp; adapters
            </h2>
            <p className="section-sub">Cloudflare reads stay behind a server-side adapter. Optional providers remain disconnected until real data exists.</p>
          </div>
        </div>

        <div className="live-adapter">
          <div className="live-header">
            <span className="live-icon" aria-hidden="true">
              <ShieldCheck size={22} />
            </span>
            <div className="live-titles">
              <h3 className="conn-subtitle live-title">Cloudflare live adapter</h3>
              <p className="live-sub">Read-only analytics via a Cloudflare Worker that keeps the API token as a server-side secret.</p>
            </div>
            <Badge tone="muted">Not connected in this local build</Badge>
          </div>
          <ol className="live-steps">
            <li>
              <strong>Create a read-only API token.</strong> Grant Account Analytics: Read (GraphQL <span className="mono">workersInvocationsAdaptive</span> and <span className="mono">kvOperationsAdaptiveGroups</span>) plus read scopes for any REST endpoints you enable. Billing needs a separate verified source.
            </li>
            <li>
              <strong>Deploy the server adapter</strong> from <span className="mono">worker/</span> in this repository (<span className="mono">wrangler deploy</span>) and store the token with <span className="mono">wrangler secret put CLOUDFLARE_API_TOKEN</span>.
            </li>
            <li>
              <strong>Serve the built app from the same Worker.</strong> The browser only calls same-origin <span className="mono">GET /api/snapshot</span>; the token never enters the bundle, browser storage, logs or exports.
            </li>
            <li>
              <strong>No polling by default.</strong> Live reads run only when you trigger a sync, keeping costs predictable.
            </li>
          </ol>
          <div className="live-actions">
            <Button variant="secondary" icon={<RefreshCw size={16} aria-hidden="true" />} onClick={() => void runProbe()} disabled={probe.checking}>
              {probe.checking ? 'Checking /api/snapshot…' : 'Check local adapter'}
            </Button>
            <span className="live-actions-note">Runs a real same-origin request to <span className="mono">/api/snapshot</span> with a 4 second timeout. No credentials are sent.</span>
          </div>
          {probe.result && (
            <div className={cx('notice', probe.result.reachable ? 'notice-info' : 'notice-warning live-probe-result')} role="status">
              <span className="notice-icon">{probe.result.reachable ? <Info size={16} aria-hidden="true" /> : <Plug size={16} aria-hidden="true" />}</span>
              <span>
                <strong>{probe.result.reachable ? 'Adapter responded' : 'Adapter not available'}.</strong> {probe.result.message}
              </span>
            </div>
          )}
        </div>

        <div className="opt-providers">
          <h3 className="conn-subtitle">Optional providers</h3>
          <ul className="opt-list">
            {model.externalProviders.map((p) => (
              <li key={p.id} className="opt-item">
                <span className={`ext-icon ext-icon-${p.id}`} aria-hidden="true">
                  <ProviderGlyph id={p.id} size={22} />
                </span>
                <div className="opt-body">
                  <div className="opt-head">
                    <span className="opt-name">{p.name}</span>
                    <Badge tone="muted">Disconnected</Badge>
                  </div>
                  <p className="opt-desc">{p.description}</p>
                  <div className="chip-row opt-meters">
                    {p.meters.map((m) => (
                      <span key={m.name} className="opt-meter">
                        {m.name} <span className="opt-meter-unit">({m.unit})</span>
                      </span>
                    ))}
                  </div>
                  <details className="opt-details">
                    <summary>Setup guidance</summary>
                    <p>{p.setup}</p>
                  </details>
                </div>
              </li>
            ))}
          </ul>
        </div>
      </section>

      {/* -------------------------- Appearance + local data ------------------- */}
      <div className="conn-two-col">
        <section className="card card-pad conn-card" aria-labelledby="conn-theme-title">
          <h2 id="conn-theme-title" className="section-title">
            Appearance
          </h2>
          <p className="section-sub">Eight complete themes plus System. Every surface, chart and status colour follows the palette; saved on this device.</p>
          <div className="conn-theme-picker">
            <span className="conn-field-label">Theme</span>
            <ThemePicker compact={isMobile} />
          </div>
          {!isMobile && (
            <div className="conn-theme-row">
              <span className="conn-field-label">Navigation sidebar</span>
              <Button variant="secondary" size="sm" onClick={toggleSidebar}>
                {sidebarCollapsed ? 'Expand labels' : 'Collapse to rail'}
              </Button>
            </div>
          )}
          <p className="conn-hint">On tablets the sidebar always collapses to the 76 px rail. On phones navigation moves to the bottom bar and the menu sheet.</p>
        </section>

        <section className="card card-pad conn-card" id="feedback" aria-labelledby="conn-feedback-title">
          <h2 id="conn-feedback-title" className="section-title">
            Sound &amp; touch feedback
          </h2>
          <p className="section-sub">Soft generated tones and light haptics, made on this device. Turn either off whenever you like.</p>
          <div className="help-switches conn-switches">
            <div className="help-switch-row">
              <span className="help-switch-icon" aria-hidden="true"><Volume2 size={19} /></span>
              <span className="help-switch-text">
                <span className="help-switch-label">Sound</span>
                <span className="help-switch-desc">Quiet tones for taps, toggles and alerts.</span>
              </span>
              <button type="button" role="switch" aria-checked={feedback.sound} aria-label="Sound" className={cx('switch', feedback.sound && 'is-on')} onClick={() => updateFeedback({ sound: !feedback.sound })}>
                <span className="switch-thumb" aria-hidden="true" />
              </button>
            </div>
            <div className="help-switch-row">
              <span className="help-switch-icon" aria-hidden="true"><Hand size={19} /></span>
              <span className="help-switch-text">
                <span className="help-switch-label">Touch feedback</span>
                <span className="help-switch-desc">Haptic vibration on taps, toggles and alerts.</span>
              </span>
              <button type="button" role="switch" aria-checked={feedback.haptics} aria-label="Touch feedback" className={cx('switch', feedback.haptics && 'is-on')} onClick={() => updateFeedback({ haptics: !feedback.haptics })}>
                <span className="switch-thumb" aria-hidden="true" />
              </button>
            </div>
            <div className="help-switch-row">
              <span className="help-switch-icon" aria-hidden="true"><Sparkles size={19} /></span>
              <span className="help-switch-text">
                <span className="help-switch-label">Reduce motion</span>
                <span className="help-switch-desc">Minimises animations and transitions across the app.</span>
              </span>
              <button
                type="button"
                role="switch"
                aria-checked={reduceMotion}
                aria-label="Reduce motion"
                className={cx('switch', reduceMotion && 'is-on')}
                onClick={() => {
                  setReduceMotion(!reduceMotion);
                  pushToast(!reduceMotion ? 'Reduced motion on' : 'Reduced motion off', 'info');
                }}
              >
                <span className="switch-thumb" aria-hidden="true" />
              </button>
            </div>
          </div>
          <div className="feedback-tests" role="group" aria-label="Test feedback cues">
            <span className="conn-field-label">Test cues</span>
            <div className="feedback-test-buttons">
              {(['tap', 'toggle', 'success', 'warning', 'error'] as const).map((cue) => (
                <button
                  key={cue}
                  type="button"
                  className="btn btn-secondary btn-sm feedback-test-btn"
                  onClick={() => {
                    triggerFeedback(cue);
                    pushToast(`Feedback test: ${cue}`, 'info');
                  }}
                >
                  {cue.charAt(0).toUpperCase() + cue.slice(1)}
                </button>
              ))}
            </div>
            <p className="conn-hint">Plays the selected cue with the current Sound and Touch feedback settings.</p>
          </div>
        </section>

        <section className="card card-pad conn-card" id="help-card" aria-labelledby="conn-help-title">
          <h2 id="conn-help-title" className="section-title">
            Help &amp; guide
          </h2>
          <p className="section-sub">New to Pulse, or want the 30-second refresher? The guide covers the screens, data badges and privacy.</p>
          <div className="conn-help-actions">
            <a className="btn btn-secondary" href="#/help">
              <span className="btn-icon"><BookOpen size={16} aria-hidden="true" /></span>
              <span className="btn-label">Open Help &amp; guide</span>
            </a>
            <Button variant="secondary" icon={<PlayCircle size={16} aria-hidden="true" />} onClick={openTour}>
              Replay welcome guide
            </Button>
          </div>
        </section>

        <section className="card card-pad conn-card" aria-labelledby="conn-local-title">
          <h2 id="conn-local-title" className="section-title">
            Local data &amp; privacy
          </h2>
          <p className="section-sub">Pulse runs locally. Nothing is uploaded, polled or written to Cloudflare.</p>
          <ul className="local-stats">
            <li>
              <span className="local-stat-value">{localCounts.notes}</span>
              <span className="local-stat-label">{pluralize(localCounts.notes, 'note')}</span>
            </li>
            <li>
              <span className="local-stat-value">{localCounts.favorites}</span>
              <span className="local-stat-label">{pluralize(localCounts.favorites, 'favorite')}</span>
            </li>
            <li>
              <span className="local-stat-value">{localCounts.acks}</span>
              <span className="local-stat-label">local {pluralize(localCounts.acks, 'ack')}</span>
            </li>
            <li>
              <span className="local-stat-value">{localCounts.views}</span>
              <span className="local-stat-label">saved {pluralize(localCounts.views, 'view')}</span>
            </li>
          </ul>
          <ul className="local-notes">
            <li>
              <HardDrive size={15} aria-hidden="true" />
              Saved snapshots, custom themes, notes, preferences and the imported snapshot library are stored in this browser only under <span className="mono">pulse.v1.*</span>; nothing is uploaded to a server.
            </li>
            <li>
              <ShieldCheck size={15} aria-hidden="true" />
              Notes, favorites, checklists, acknowledgments, filters, saved views, range, themes, alert settings and snapshots never leave this device.
            </li>
            <li>
              <Clock size={15} aria-hidden="true" />
              No analytics, no telemetry, no background polling and no remote writes.
            </li>
          </ul>
          <div className="local-actions">
            <Button variant="secondary" icon={<Trash2 size={16} aria-hidden="true" />} onClick={() => setConfirmLocal(true)}>
              Reset all local data
            </Button>
          </div>
        </section>
      </div>

      <p className="conn-foot">Pulse · local-first developer workspace · {source.mode === 'demo' ? 'demo snapshot' : source.mode === 'snapshot' ? 'imported snapshot' : 'live adapter'} · window {fmtIstShort(model.window.startIso)} – {fmtIstShort(model.window.endIso)} IST</p>

      <ConfirmDialog
        open={confirmDemo}
        title="Reset to the demo dataset?"
        description={
          <>
            This switches to the built-in synthetic demo data and resets the date range. Your saved snapshots stay in the library so you can switch back later; delete them individually or use Reset all local data to remove everything. Your local notes, favorites and saved views stay on this device.
          </>
        }
        confirmLabel="Reset to demo"
        tone="primary"
        onCancel={() => setConfirmDemo(false)}
        onConfirm={() => {
          setConfirmDemo(false);
          resetToDemo();
        }}
      />
      <ConfirmDialog
        open={confirmLocal}
        title="Reset all local data?"
        description={
          <>
            This clears every <span className="mono">pulse.v1.*</span> entry in this browser: notes ({localCounts.notes}), favorites ({localCounts.favorites}), checklists and local acknowledgments, saved views, filters, date range, custom themes, sidebar preference, sound/touch feedback, alert settings and quiet hours, reduce-motion preference, welcome-guide state and all saved snapshots (the app returns to the built-in demo data). This cannot be undone.
          </>
        }
        confirmLabel="Reset local data"
        tone="danger"
        onCancel={() => setConfirmLocal(false)}
        onConfirm={() => {
          setConfirmLocal(false);
          clearLocalUserData();
        }}
      />
      <ConfirmDialog
        open={Boolean(deleteSnapId)}
        title="Delete this saved snapshot?"
        description={
          <>
            {deleteSnapId ? `"${snapshots.find((s) => s.id === deleteSnapId)?.name ?? 'This snapshot'}" will be removed from the snapshot library in this browser.` : ''}{' '}
            {deleteSnapId === activeSnapshotId ? 'It is currently active, so Pulse switches to another saved snapshot or back to the demo data.' : 'Other snapshots are unaffected.'} This cannot be undone.
          </>
        }
        confirmLabel="Delete snapshot"
        tone="danger"
        onCancel={() => setDeleteSnapId(null)}
        onConfirm={() => {
          if (deleteSnapId) deleteSnapshot(deleteSnapId);
          setDeleteSnapId(null);
        }}
      />
    </div>
  );
}
