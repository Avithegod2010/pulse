import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import {
  ArrowRight,
  Bell,
  BellRing,
  BookOpen,
  ChartColumn,
  CircleAlert,
  CircleCheck,
  CircleX,
  Download,
  Hand,
  House,
  Info,
  Layers,
  Moon,
  Search,
  Server,
  Settings,
  Sun,
  TriangleAlert,
  Volume2,
  X,
} from 'lucide-react';
import { Modal } from '../ui/Modal';
import { Kbd, cx } from '../ui/Ui';
import { ThemePicker } from '../ThemePicker';
import { useDismiss } from '../../hooks/useDismiss';
import { useApp } from '../../state/AppContext';
import {
  incidentHref,
  navigate,
  projectHref,
  resourceHref,
} from '../../router';
import { ProjectGlyph, ResourceGlyph } from '../icons/Glyphs';
import { envLabel } from '../../lib/derive';
import { triggerFeedback } from '../../lib/feedback';

/* ----------------------------- Notifications ------------------------------ */

export function NotificationsList({ onNavigate }: { onNavigate?: () => void }) {
  const { model, setNotificationsOpen } = useApp();
  const alerts = model.alerts;
  const go = () => {
    setNotificationsOpen(false);
    onNavigate?.();
  };
  return (
    <div className="notif-panel-inner">
      <div className="notif-head">
        <div>
          <div className="notif-title">Needs attention</div>
          <div className="notif-sub">{alerts.length === 0 ? 'Nothing needs attention' : `${alerts.length} item${alerts.length === 1 ? '' : 's'} from your data`}</div>
        </div>
        <span className="count-pill">{alerts.length}</span>
      </div>
      {alerts.length === 0 ? (
        <div className="notif-empty">
          <CircleCheck size={20} aria-hidden="true" />
          <span>No open incidents, usage warnings or freshness issues in this dataset.</span>
        </div>
      ) : (
        <ul className="notif-list">
          {alerts.map((alert) => (
            <li key={alert.id}>
              <a
                href={alert.href}
                className={cx('notif-item', `sev-${alert.severity}`)}
                onClick={(e) => {
                  e.preventDefault();
                  go();
                  navigate(alert.href);
                }}
              >
                <span className="notif-icon" aria-hidden="true">
                  {alert.severity === 'error' ? <TriangleAlert size={17} /> : alert.severity === 'warning' ? <CircleAlert size={17} /> : <Info size={17} />}
                </span>
                <span className="notif-text">
                  <span className="notif-item-title">{alert.title}</span>
                  <span className="notif-item-sub">{alert.subtitle}</span>
                </span>
                {alert.count > 1 && <span className="count-pill">×{alert.count}</span>}
              </a>
            </li>
          ))}
        </ul>
      )}
      <a
        href="#/connections"
        className="notif-footer"
        onClick={(e) => {
          e.preventDefault();
          go();
          navigate('#/connections');
        }}
      >
        Connections &amp; coverage
        <ArrowRight size={14} aria-hidden="true" />
      </a>
    </div>
  );
}

/* ----------------------------- Command palette ---------------------------- */

interface PaletteItem {
  id: string;
  group: string;
  title: string;
  sub: string;
  icon: ReactNode;
  href?: string;
  run?: () => void;
  haystack: string;
}

export function CommandPalette() {
  const app = useApp();
  const { paletteOpen, setPaletteOpen, model, exportSnapshot, toggleTheme, resetToDemo, resolvedTheme, dataMode } = app;
  const [query, setQuery] = useState('');
  const [activeIndex, setActiveIndex] = useState(0);
  const listRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (paletteOpen) {
      setQuery('');
      setActiveIndex(0);
    }
  }, [paletteOpen]);

  // Global keyboard shortcut: Ctrl/⌘ + K (and "/" outside inputs).
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setPaletteOpen(!paletteOpen);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [paletteOpen, setPaletteOpen]);

  const items = useMemo<PaletteItem[]>(() => {
    const out: PaletteItem[] = [];
    const pages: { label: string; sub: string; href: string; icon: ReactNode }[] = [
      { label: 'Overview', sub: 'Dashboard, requests and needs attention', href: '#/', icon: <House size={17} /> },
      { label: 'Projects', sub: 'Project index', href: '#/projects', icon: <Layers size={17} /> },
      { label: 'Resources', sub: 'Workers, KV namespaces and D1 databases', href: '#/resources', icon: <Server size={17} /> },
      { label: 'Usage & limits', sub: 'Meters, resets and providers', href: '#/usage', icon: <ChartColumn size={17} /> },
      { label: 'Incidents', sub: 'Exceptions, warnings and timelines', href: '#/incidents', icon: <TriangleAlert size={17} /> },
      { label: 'Connections & settings', sub: 'Data source, import/export, theme', href: '#/connections', icon: <Settings size={17} /> },
    ];
    for (const p of pages) {
      out.push({
        id: 'page:' + p.href,
        group: 'Pages',
        title: p.label,
        sub: p.sub,
        icon: p.icon,
        href: p.href,
        haystack: (p.label + ' ' + p.sub + ' page').toLowerCase(),
      });
    }
    for (const project of model.projects) {
      out.push({
        id: 'project:' + project.id,
        group: 'Projects',
        title: project.name,
        sub: `${project.workersCount} ${project.workersCount === 1 ? 'Worker' : 'Workers'} · ${project.healthLabel}`,
        icon: <ProjectGlyph icon={project.icon} size={17} />,
        href: projectHref(project.id),
        haystack: (project.name + ' ' + project.tagline + ' project').toLowerCase(),
      });
    }
    for (const r of model.resources) {
      const project = model.projects.find((p) => p.id === (r.projectId ?? 'unmapped'));
      out.push({
        id: 'resource:' + r.id,
        group: 'Resources',
        title: r.name,
        sub: `${r.type === 'worker' ? 'Worker' : r.type === 'kv' ? 'KV namespace' : 'D1 database'} · ${project?.name ?? 'Unmapped'} · ${envLabel(r.env)}`,
        icon: <ResourceGlyph type={r.type} size={17} />,
        href: resourceHref(r.id),
        haystack: (r.name + ' ' + r.type + ' ' + (project?.name ?? 'unmapped') + ' resource ' + r.description).toLowerCase(),
      });
    }
    for (const inc of model.incidents) {
      out.push({
        id: 'incident:' + inc.id,
        group: 'Incidents',
        title: inc.title,
        sub: `${inc.projectName} · ${inc.stateLabel}`,
        icon: <TriangleAlert size={17} />,
        href: incidentHref(inc.id),
        haystack: (inc.title + ' ' + inc.summary + ' ' + inc.projectName + ' incident').toLowerCase(),
      });
    }
    out.push({
      id: 'action:theme',
      group: 'Actions',
      title: resolvedTheme === 'dark' ? 'Switch to light theme' : 'Switch to dark theme',
      sub: 'Appearance',
      icon: resolvedTheme === 'dark' ? <Sun size={17} /> : <Moon size={17} />,
      run: () => toggleTheme(),
      haystack: 'theme dark light appearance toggle switch color',
    });
    out.push({
      id: 'action:export',
      group: 'Actions',
      title: 'Export snapshot JSON',
      sub: 'Download the current snapshot for re-import',
      icon: <Download size={17} />,
      run: () => exportSnapshot(),
      haystack: 'export download snapshot json backup',
    });
    if (dataMode === 'snapshot') {
      out.push({
        id: 'action:demo',
        group: 'Actions',
        title: 'Restore demo dataset',
        sub: 'Replace the imported snapshot with the built-in demo',
        icon: <Layers size={17} />,
        run: () => resetToDemo(),
        haystack: 'reset restore demo dataset',
      });
    }
    return out;
  }, [model, resolvedTheme, toggleTheme, exportSnapshot, resetToDemo, dataMode]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return items;
    const tokens = q.split(/\s+/);
    return items.filter((item) => tokens.every((t) => item.haystack.includes(t)));
  }, [items, query]);

  useEffect(() => {
    setActiveIndex(0);
  }, [query]);

  useEffect(() => {
    const el = listRef.current?.querySelector<HTMLElement>('[data-idx="' + activeIndex + '"]');
    el?.scrollIntoView({ block: 'nearest' });
  }, [activeIndex]);

  const close = () => setPaletteOpen(false);

  const execute = (item: PaletteItem | undefined) => {
    if (!item) return;
    close();
    if (item.run) item.run();
    else if (item.href) navigate(item.href);
  };

  let lastGroup = '';
  const rendered: { item: PaletteItem; index: number }[] = [];
  filtered.forEach((item, index) => {
    rendered.push({ item, index });
  });
  // Recompute group headings in render pass (flat index stays stable for keyboard nav).
  const rows: ReactNode[] = [];
  for (const { item, index } of rendered) {
    if (item.group !== lastGroup) {
      lastGroup = item.group;
      rows.push(
        <div key={'group-' + item.group} className="palette-group">
          {item.group}
        </div>,
      );
    }
    rows.push(
      <button
        key={item.id}
        type="button"
        id={'palette-opt-' + index}
        data-idx={index}
        role="option"
        aria-selected={index === activeIndex}
        className={cx('palette-item', index === activeIndex && 'is-active')}
        onMouseEnter={() => setActiveIndex(index)}
        onClick={() => execute(item)}
      >
        <span className="palette-icon" aria-hidden="true">
          {item.icon}
        </span>
        <span className="palette-text">
          <span className="palette-title">{item.title}</span>
          <span className="palette-sub">{item.sub}</span>
        </span>
        {index === activeIndex && <ArrowRight size={15} aria-hidden="true" className="palette-enter" />}
      </button>,
    );
  }

  return (
    <Modal open={paletteOpen} onClose={close} labelledBy="palette-title" variant="palette" className="palette">
      <h2 id="palette-title" className="sr-only">
        Global search
      </h2>
      <div className="palette-input-row">
        <Search size={19} aria-hidden="true" />
        <input
          ref={inputRef}
          data-autofocus
          className="palette-input"
          type="text"
          role="combobox"
          aria-expanded="true"
          aria-controls="palette-list"
          aria-activedescendant={filtered.length > 0 ? 'palette-opt-' + activeIndex : undefined}
          aria-label="Search projects, resources, incidents and pages"
          placeholder="Search projects, resources, incidents, pages…"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'ArrowDown') {
              e.preventDefault();
              setActiveIndex((i) => Math.min(filtered.length - 1, i + 1));
            } else if (e.key === 'ArrowUp') {
              e.preventDefault();
              setActiveIndex((i) => Math.max(0, i - 1));
            } else if (e.key === 'Enter') {
              e.preventDefault();
              execute(filtered[activeIndex]);
            }
          }}
        />
        <Kbd>Esc</Kbd>
      </div>
      <div className="palette-list" id="palette-list" role="listbox" aria-label="Search results" ref={listRef}>
        {filtered.length === 0 ? (
          <div className="palette-empty">
            <div className="palette-empty-title">No matches for “{query.trim()}”</div>
            <div className="palette-empty-sub">Try a project name, Worker, KV namespace, D1 database or incident.</div>
          </div>
        ) : (
          <>{rows}</>
        )}
      </div>
      <div className="palette-footer">
        <span>
          <Kbd>↑</Kbd> <Kbd>↓</Kbd> navigate
        </span>
        <span>
          <Kbd>↵</Kbd> open
        </span>
        <span>
          <Kbd>esc</Kbd> close
        </span>
        <span className="palette-count">{filtered.length} results</span>
      </div>
    </Modal>
  );
}

/* ------------------------------- More sheet ------------------------------- */

export function MoreSheet() {
  const app = useApp();
  const { moreOpen, setMoreOpen, exportSnapshot, source, dataMode, feedback, setFeedback } = app;
  const close = () => setMoreOpen(false);
  const go = (href: string) => {
    close();
    navigate(href);
  };
  return (
    <Modal open={moreOpen} onClose={close} labelledBy="more-sheet-title" variant="sheet" className="more-sheet">
      <div className="sheet-grabber" aria-hidden="true" />
      <div className="sheet-head">
        <h2 id="more-sheet-title" className="sheet-title">
          Menu
        </h2>
        <button type="button" className="icon-btn" aria-label="Close menu" onClick={close}>
          <X size={18} aria-hidden="true" />
        </button>
      </div>
      <p className="sheet-hint">Swipe down to close</p>
      <div className="sheet-body">
        <div className="sheet-section">
          <div className="sheet-label">Navigate</div>
          <a href="#/resources" className="sheet-link" onClick={(e) => { e.preventDefault(); go('#/resources'); }}>
            <span className="sheet-link-icon"><Server size={19} aria-hidden="true" /></span>
            <span className="sheet-link-text">
              <span className="sheet-link-title">Resources</span>
              <span className="sheet-link-sub">Workers, KV namespaces and D1 databases</span>
            </span>
            <ArrowRight size={16} aria-hidden="true" />
          </a>
          <a href="#/connections" className="sheet-link" onClick={(e) => { e.preventDefault(); go('#/connections'); }}>
            <span className="sheet-link-icon"><Settings size={19} aria-hidden="true" /></span>
            <span className="sheet-link-text">
              <span className="sheet-link-title">Connections &amp; settings</span>
              <span className="sheet-link-sub">Data source, import/export, theme</span>
            </span>
            <ArrowRight size={16} aria-hidden="true" />
          </a>
          <a href="#/alerts" className="sheet-link" onClick={(e) => { e.preventDefault(); go('#/alerts'); }}>
            <span className="sheet-link-icon"><BellRing size={19} aria-hidden="true" /></span>
            <span className="sheet-link-text">
              <span className="sheet-link-title">Smart alerts</span>
              <span className="sheet-link-sub">Thresholds, quiet hours, test alert</span>
            </span>
            <ArrowRight size={16} aria-hidden="true" />
          </a>
          <a href="#/help" className="sheet-link" onClick={(e) => { e.preventDefault(); go('#/help'); }}>
            <span className="sheet-link-icon"><BookOpen size={19} aria-hidden="true" /></span>
            <span className="sheet-link-text">
              <span className="sheet-link-title">Help &amp; guide</span>
              <span className="sheet-link-sub">Quick start, badges and tour</span>
            </span>
            <ArrowRight size={16} aria-hidden="true" />
          </a>
        </div>
        <div className="sheet-section">
          <div className="sheet-label">Feedback</div>
          <div className="sheet-switches">
            <button
              type="button"
              role="switch"
              aria-checked={feedback.sound}
              className="sheet-switch"
              onClick={() => {
                const next = !feedback.sound;
                setFeedback({ sound: next });
                if (next) triggerFeedback('select');
              }}
            >
              <span className="sheet-switch-icon" aria-hidden="true"><Volume2 size={18} /></span>
              <span className="sheet-switch-label">Sound</span>
              <span className={cx('switch', feedback.sound && 'is-on')} aria-hidden="true"><span className="switch-thumb" /></span>
            </button>
            <button
              type="button"
              role="switch"
              aria-checked={feedback.haptics}
              className="sheet-switch"
              onClick={() => {
                const next = !feedback.haptics;
                setFeedback({ haptics: next });
                if (next) triggerFeedback('select');
              }}
            >
              <span className="sheet-switch-icon" aria-hidden="true"><Hand size={18} /></span>
              <span className="sheet-switch-label">Touch feedback</span>
              <span className={cx('switch', feedback.haptics && 'is-on')} aria-hidden="true"><span className="switch-thumb" /></span>
            </button>
          </div>
          <p className="sheet-note">Light generated tones and haptics on taps, toggles and alerts.</p>
        </div>
        <div className="sheet-section">
          <div className="sheet-label">Appearance</div>
          <ThemePicker compact />
        </div>
        <div className="sheet-section">
          <div className="sheet-label">Data</div>
          <button type="button" className="sheet-link" onClick={() => { exportSnapshot(); close(); }}>
            <span className="sheet-link-icon"><Download size={19} aria-hidden="true" /></span>
            <span className="sheet-link-text">
              <span className="sheet-link-title">Export snapshot</span>
              <span className="sheet-link-sub">Download the current JSON (works offline)</span>
            </span>
            <ArrowRight size={16} aria-hidden="true" />
          </button>
          <p className="sheet-note">
            Source: <strong>{source.label}</strong>{dataMode === 'snapshot' ? ' · saved in this browser' : ' · synthetic, no account connected'}
          </p>
        </div>
      </div>
    </Modal>
  );
}

/* --------------------------------- Toasts --------------------------------- */

export function Toasts() {
  const { toasts, dismissToast } = useApp();
  return (
    <div className="toast-region" role="status" aria-live="polite" aria-atomic="false">
      {toasts.map((t) => (
        <div key={t.id} className={cx('toast', `toast-${t.tone}`)}>
          <span className="toast-icon" aria-hidden="true">
            {t.tone === 'success' ? <CircleCheck size={17} /> : t.tone === 'error' ? <CircleX size={17} /> : t.tone === 'warning' ? <TriangleAlert size={17} /> : <Info size={17} />}
          </span>
          <span className="toast-msg">{t.message}</span>
          <button type="button" className="toast-close" aria-label="Dismiss notification" onClick={() => dismissToast(t.id)}>
            <X size={14} aria-hidden="true" />
          </button>
        </div>
      ))}
    </div>
  );
}

/* ------------------------ Desktop anchored bell popover ------------------- */

export function NotificationsAnchor() {
  const { notificationsOpen, setNotificationsOpen, model } = useApp();
  const ref = useRef<HTMLDivElement>(null);
  const close = () => setNotificationsOpen(false);
  useDismiss(ref, notificationsOpen, close);
  return (
    <div className="popover-anchor" ref={ref}>
      <button
        type="button"
        className={cx('icon-btn has-tip', notificationsOpen && 'is-active')}
        data-tip="Needs attention"
        data-place="bottom-end"
        aria-label={`Needs attention${model.alerts.length ? ` (${model.alerts.length})` : ''}`}
        aria-expanded={notificationsOpen}
        aria-haspopup="dialog"
        onClick={() => setNotificationsOpen(!notificationsOpen)}
      >
        <Bell size={20} aria-hidden="true" />
        {model.alerts.length > 0 && <span className="bell-dot" aria-hidden="true" />}
      </button>
      {notificationsOpen && (
        <div className="popover notifications-popover" role="dialog" aria-label="Needs attention">
          <NotificationsList />
        </div>
      )}
    </div>
  );
}

/* ---------------------- Mobile fixed notifications panel ------------------ */

export function MobileNotificationsPanel() {
  const { notificationsOpen, setNotificationsOpen } = useApp();
  const ref = useRef<HTMLDivElement>(null);
  const close = () => setNotificationsOpen(false);
  useDismiss(ref, notificationsOpen, close);
  if (!notificationsOpen) return null;
  return (
    <div className="mobile-notif-layer">
      <button type="button" className="mobile-notif-backdrop" aria-label="Close notifications" onClick={close} />
      <div className="mobile-notif-panel" role="dialog" aria-label="Needs attention" ref={ref}>
        <NotificationsList />
      </div>
    </div>
  );
}
