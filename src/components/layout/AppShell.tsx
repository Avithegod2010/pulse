import { useEffect, useRef, useState, type ReactNode } from 'react';
import {
  Bell,
  ChartColumn,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  House,
  Layers,
  Link2,
  Moon,
  PanelLeftClose,
  PanelLeftOpen,
  Search,
  Server,
  Settings,
  Sun,
  TriangleAlert,
  ArrowRight,
} from 'lucide-react';
import { useDismiss } from '../../hooks/useDismiss';
import { useMediaQuery } from '../../hooks/useMediaQuery';
import { useApp } from '../../state/AppContext';
import { navigate, routeKey, type Route } from '../../router';
import { PulseMark, WorkspaceCloud } from '../icons/Glyphs';
import { Kbd, TipButton, cx } from '../ui/Ui';
import { ThemePicker } from '../ThemePicker';
import { SnapshotSwitcher } from '../SnapshotSwitcher';
import { formatRangeLabel } from './formatHelpers';
import { CommandPalette, MobileNotificationsPanel, MoreSheet, NotificationsAnchor, Toasts } from './Overlays';
import type { WorkspaceModel } from '../../lib/derive';
import { TAP_FEEDBACK_SELECTOR, primeFeedbackAudio, triggerFeedback } from '../../lib/feedback';

/* -------------------------------------------------------------------------- */
/*  Navigation model                                                          */
/* -------------------------------------------------------------------------- */

interface NavItem {
  key: string;
  label: string;
  href: string;
  icon: ReactNode;
  matches: (r: Route) => boolean;
}

const NAV_ITEMS: NavItem[] = [
  { key: 'overview', label: 'Overview', href: '#/', icon: <House size={20} aria-hidden="true" />, matches: (r) => r.name === 'overview' },
  { key: 'projects', label: 'Projects', href: '#/projects', icon: <Layers size={20} aria-hidden="true" />, matches: (r) => r.name === 'projects' || r.name === 'project' },
  { key: 'resources', label: 'Resources', href: '#/resources', icon: <Server size={20} aria-hidden="true" />, matches: (r) => r.name === 'resources' },
  { key: 'usage', label: 'Usage', href: '#/usage', icon: <ChartColumn size={20} aria-hidden="true" />, matches: (r) => r.name === 'usage' },
  { key: 'incidents', label: 'Incidents', href: '#/incidents', icon: <TriangleAlert size={20} aria-hidden="true" />, matches: (r) => r.name === 'incidents' },
  { key: 'connections', label: 'Connections', href: '#/connections', icon: <Link2 size={20} aria-hidden="true" />, matches: (r) => r.name === 'connections' },
];

const MOBILE_TABS: NavItem[] = [
  NAV_ITEMS[0],
  { ...NAV_ITEMS[1], label: 'Projects' },
  NAV_ITEMS[3],
  { ...NAV_ITEMS[4], label: 'Incidents' },
];

/* -------------------------------------------------------------------------- */
/*  Sidebar pieces                                                            */
/* -------------------------------------------------------------------------- */

function WorkspaceSwitcher() {
  const { meta, source, model } = useApp();
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  useDismiss(ref, open, () => setOpen(false));
  const name = meta?.workspaceName ?? 'Pulse workspace';
  return (
    <div className="popover-anchor workspace-anchor" ref={ref}>
      <button
        type="button"
        className="workspace-switch"
        aria-expanded={open}
        aria-haspopup="dialog"
        onClick={() => setOpen((v) => !v)}
      >
        <span className="workspace-cloud">
          <WorkspaceCloud size={22} />
        </span>
        <span className="workspace-name">{meta ? name.replace('workspace', 'Workspace') : name}</span>
        <ChevronDown size={16} aria-hidden="true" className="workspace-chev" />
      </button>
      {open && (
        <div className="popover workspace-popover" role="dialog" aria-label="Workspace">
          <div className="popover-title">{name}</div>
          <div className="popover-sub">{source.label}</div>
          <dl className="mini-dl">
            <div>
              <dt>Window</dt>
              <dd>{formatRangeLabel(model.window.startDate, model.window.endDate)}</dd>
            </div>
            <div>
              <dt>Mode</dt>
              <dd>{source.mode === 'demo' ? 'Synthetic, offline' : source.mode === 'snapshot' ? 'Saved locally' : 'Server adapter'}</dd>
            </div>
          </dl>
          <a
            href="#/connections"
            className="popover-link"
            onClick={(e) => {
              e.preventDefault();
              setOpen(false);
              navigate('#/connections');
            }}
          >
            Data, import &amp; export
            <ArrowRight size={14} aria-hidden="true" />
          </a>
        </div>
      )}
    </div>
  );
}

function ProfileMenu({ collapsed }: { collapsed: boolean }) {
  const { meta, resolvedTheme } = useApp();
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  useDismiss(ref, open, () => setOpen(false));
  const name = meta?.ownerName ?? 'Demo user';
  const initials = meta?.ownerInitials ?? 'DU';
  return (
    <div className={cx('popover-anchor profile-anchor', collapsed && 'is-collapsed')} ref={ref}>
      <button
        type="button"
        className={cx('profile-btn has-tip', collapsed && 'is-icon')}
        data-tip="Workspace menu"
        data-place="right"
        aria-label="Open workspace menu"
        aria-expanded={open}
        aria-haspopup="menu"
        onClick={() => setOpen((v) => !v)}
      >
        <span className="avatar" aria-hidden="true">
          {initials}
        </span>
        {!collapsed && (
          <>
            <span className="profile-name">{name}</span>
            <ChevronDown size={16} aria-hidden="true" className="profile-chev" />
          </>
        )}
      </button>
      {open && (
        <div className="popover profile-popover" role="menu" aria-label="Workspace menu">
          <div className="profile-pop-head">
            <span className="avatar avatar-sm" aria-hidden="true">
              {initials}
            </span>
            <div>
              <div className="popover-title">{name}</div>
              <div className="popover-sub">Local-first workspace</div>
            </div>
          </div>
          <div className="popover-label">Theme</div>
          <ThemePicker compact />
          <div className="popover-sep" />
          <a
            href="#/connections"
            className="popover-link"
            role="menuitem"
            onClick={(e) => {
              e.preventDefault();
              setOpen(false);
              navigate('#/connections');
            }}
          >
            Connections &amp; settings
            <ArrowRight size={14} aria-hidden="true" />
          </a>
          <a
            href="#/alerts"
            className="popover-link"
            role="menuitem"
            onClick={(e) => {
              e.preventDefault();
              setOpen(false);
              navigate('#/alerts');
            }}
          >
            Smart alerts
            <ArrowRight size={14} aria-hidden="true" />
          </a>
          <a
            href="#/help"
            className="popover-link"
            role="menuitem"
            onClick={(e) => {
              e.preventDefault();
              setOpen(false);
              navigate('#/help');
            }}
          >
            Help &amp; guide
            <ArrowRight size={14} aria-hidden="true" />
          </a>
          <div className="popover-foot">
            {resolvedTheme === 'dark' ? 'Dark' : 'Light'} theme · stored on this device
          </div>
        </div>
      )}
    </div>
  );
}

function Sidebar({ route, collapsed }: { route: Route; collapsed: boolean }) {
  const { meta, toggleSidebar, dataMode } = useApp();
  const subtitle = meta?.subtitle ?? 'Developer resource manager for Cloudflare';
  return (
    <aside className={cx('sidebar', collapsed && 'is-collapsed')} aria-label="Sidebar">
      {collapsed ? (
        <div className="rail-top">
          <TipButton tip="Expand sidebar" place="right" onClick={toggleSidebar} aria-label="Expand sidebar">
            <PanelLeftOpen size={19} aria-hidden="true" />
          </TipButton>
        </div>
      ) : (
        <>
          <div className="sidebar-top">
            <a href="#/" className="brand" aria-label="Pulse home">
              <PulseMark size={44} />
              <span className="brand-word">Pulse</span>
            </a>
            <TipButton tip="Collapse sidebar" place="right" onClick={toggleSidebar} aria-label="Collapse sidebar" className="sidebar-collapse">
              <PanelLeftClose size={18} aria-hidden="true" />
            </TipButton>
          </div>
          <p className="brand-tagline">{subtitle}</p>
          <WorkspaceSwitcher />
        </>
      )}

      <nav className={cx('nav', collapsed && 'nav-rail')} aria-label="Primary navigation">
        {NAV_ITEMS.map((item) => {
          const active = item.matches(route);
          return (
            <a
              key={item.key}
              href={item.href}
              className={cx('nav-item', collapsed && 'has-tip', active && 'is-active')}
              data-tip={collapsed ? item.label : undefined}
              data-place={collapsed ? 'right' : undefined}
              aria-label={collapsed ? item.label : undefined}
              aria-current={active ? 'page' : undefined}
            >
              <span className="nav-icon">{item.icon}</span>
              {!collapsed && <span className="nav-label">{item.label}</span>}
              {!collapsed && item.key === 'incidents' && <AlertCountBadge />}
            </a>
          );
        })}
      </nav>

      {!collapsed && dataMode === 'snapshot' && <div className="sidebar-mode-note">Imported snapshot · saved locally</div>}
      {!collapsed && <div className="sidebar-spacer" />}
      <div className="sidebar-footer">
        <ProfileMenu collapsed={collapsed} />
      </div>
    </aside>
  );
}

function AlertCountBadge() {
  const { model } = useApp();
  const open = model.incidents.filter((i) => i.status === 'open').length;
  if (open === 0) return null;
  return (
    <span className="nav-count" aria-label={`${open} open incidents`}>
      {open}
    </span>
  );
}

/* -------------------------------------------------------------------------- */
/*  Topbar                                                                    */
/* -------------------------------------------------------------------------- */

function crumbsFor(route: Route, model: WorkspaceModel, workspaceName: string): { label: string; href?: string }[] {
  switch (route.name) {
    case 'overview':
      return [{ label: workspaceName, href: '#/' }, { label: 'Pulse', href: '#/' }, { label: 'Overview' }];
    case 'projects':
      return [{ label: workspaceName, href: '#/' }, { label: 'Pulse', href: '#/' }, { label: 'Projects' }];
    case 'project': {
      const p = model.projects.find((x) => x.id === route.id);
      return [{ label: 'Projects', href: '#/projects' }, { label: p?.name ?? route.id }];
    }
    case 'resources':
      return [{ label: workspaceName, href: '#/' }, { label: 'Pulse', href: '#/' }, { label: 'Resources' }];
    case 'usage':
      return [{ label: workspaceName, href: '#/' }, { label: 'Pulse', href: '#/' }, { label: 'Usage' }];
    case 'incidents':
      return [{ label: workspaceName, href: '#/' }, { label: 'Pulse', href: '#/' }, { label: 'Incidents' }];
    case 'connections':
      return [{ label: workspaceName, href: '#/' }, { label: 'Pulse', href: '#/' }, { label: 'Connections' }];
    default:
      return [{ label: workspaceName, href: '#/' }, { label: 'Not found' }];
  }
}

function Topbar({ route, collapsed }: { route: Route; collapsed: boolean }) {
  const { meta, model, resolvedTheme, toggleTheme, setPaletteOpen } = useApp();
  const showField = useMediaQuery('(min-width: 900px)');
  const isMac = typeof navigator !== 'undefined' && /Mac|iPhone|iPad|iPod/.test(navigator.platform || navigator.userAgent);
  const workspaceName = (meta?.workspaceName ?? 'Pulse workspace').replace('workspace', 'Workspace');
  const crumbs = crumbsFor(route, model, workspaceName);
  const fieldSearch =
    showField &&
    (route.name === 'projects' || route.name === 'project' || route.name === 'resources' || route.name === 'usage' || route.name === 'incidents');

  return (
    <header className="topbar">
      <div className="topbar-left">
        {collapsed ? (
          <div className="topbar-brand">
            <a href="#/" className="topbar-logo" aria-label="Pulse home">
              <PulseMark size={30} />
              <span>Pulse</span>
            </a>
            <span className="topbar-divider" aria-hidden="true" />
            <span className="topbar-workspace">{workspaceName}</span>
          </div>
        ) : (
          <nav className="breadcrumbs" aria-label="Breadcrumb">
            {crumbs.map((c, i) => {
              const isLast = i === crumbs.length - 1;
              return (
                <span key={c.label + i} className="crumb-wrap">
                  {i > 0 && <ChevronRight size={15} aria-hidden="true" className="crumb-sep" />}
                  {isLast ? (
                    <span className="crumb is-current" aria-current="page">
                      {c.label}
                    </span>
                  ) : c.href ? (
                    <a href={c.href} className="crumb">
                      {c.label}
                    </a>
                  ) : (
                    <span className="crumb">{c.label}</span>
                  )}
                </span>
              );
            })}
          </nav>
        )}
      </div>

      <div className="topbar-right">
        <SnapshotSwitcher />
        {fieldSearch ? (
          <button type="button" className="search-trigger" onClick={() => setPaletteOpen(true)} aria-label="Search resources, pages and actions">
            <Search size={18} aria-hidden="true" />
            <span className="search-trigger-text">Search resources…</span>
            <Kbd>{isMac ? '⌘ K' : 'Ctrl K'}</Kbd>
          </button>
        ) : (
          <TipButton tip="Search (Ctrl K)" place="bottom-end" onClick={() => setPaletteOpen(true)}>
            <Search size={20} aria-hidden="true" />
          </TipButton>
        )}
        <span className="topbar-divider" aria-hidden="true" />
        <NotificationsAnchor />
        <TipButton
          tip={resolvedTheme === 'dark' ? 'Switch to light theme' : 'Switch to dark theme'}
          place="bottom-end"
          onClick={toggleTheme}
          aria-label={resolvedTheme === 'dark' ? 'Switch to light theme' : 'Switch to dark theme'}
        >
          {resolvedTheme === 'dark' ? <Sun size={20} aria-hidden="true" /> : <Moon size={20} aria-hidden="true" />}
        </TipButton>
        <a
          className={cx('icon-btn has-tip', route.name === 'connections' && 'is-active')}
          href="#/connections"
          data-tip="Connections & settings"
          data-place="bottom-end"
          aria-label="Connections and settings"
          aria-current={route.name === 'connections' ? 'page' : undefined}
        >
          <Settings size={20} aria-hidden="true" />
        </a>
      </div>
    </header>
  );
}

/* -------------------------------------------------------------------------- */
/*  Mobile header & bottom navigation                                         */
/* -------------------------------------------------------------------------- */

function MobileHeader({ route }: { route: Route }) {
  const { setPaletteOpen, setMoreOpen, notificationsOpen, setNotificationsOpen, model, snapshots } = useApp();
  const isProject = route.name === 'project';
  const project = isProject ? model.projects.find((p) => p.id === route.id) : null;
  return (
    <header className="mobile-header">
      <div className="mobile-header-left">
        {isProject ? (
          <>
            <a href="#/projects" className="icon-btn mobile-back" aria-label="Back to projects">
              <ChevronLeft size={25} aria-hidden="true" />
            </a>
            <span className="mobile-back-label">{project?.name ?? 'Projects'}</span>
          </>
        ) : (
          <>
            <a href="#/" className="mobile-brand" aria-label="Pulse home">
              <PulseMark size={34} />
              <span>Pulse</span>
            </a>
            {snapshots.length > 0 && <SnapshotSwitcher compact />}
          </>
        )}
      </div>
      <div className="mobile-header-right">
        <button type="button" className="icon-btn" aria-label="Search" onClick={() => setPaletteOpen(true)}>
          <Search size={21} aria-hidden="true" />
        </button>
        <button
          type="button"
          className={cx('icon-btn mobile-bell', notificationsOpen && 'is-active')}
          aria-label={`Needs attention${model.alerts.length ? ` (${model.alerts.length})` : ''}`}
          aria-expanded={notificationsOpen}
          onClick={() => setNotificationsOpen(!notificationsOpen)}
        >
          <Bell size={21} aria-hidden="true" />
          {model.alerts.length > 0 && <span className="bell-dot" aria-hidden="true" />}
        </button>
        <button type="button" className="icon-btn" aria-label="Menu and settings" onClick={() => setMoreOpen(true)}>
          <Settings size={21} aria-hidden="true" />
        </button>
      </div>
      <MobileNotificationsPanel />
    </header>
  );
}

function MobileBottomNav({ route }: { route: Route }) {
  return (
    <nav className="mobile-nav" aria-label="Primary">
      {MOBILE_TABS.map((tab) => {
        const active = tab.matches(route);
        return (
          <a
            key={tab.key}
            href={tab.href}
            className={cx('mobile-tab', active && 'is-active')}
            aria-current={active ? 'page' : undefined}
          >
            <span className="mobile-tab-icon">{tab.icon}</span>
            <span className="mobile-tab-label">{tab.label}</span>
          </a>
        );
      })}
    </nav>
  );
}

/* -------------------------------------------------------------------------- */
/*  Shell                                                                     */
/* -------------------------------------------------------------------------- */

export function AppShell({ route, children }: { route: Route; children: ReactNode }) {
  const { sidebarCollapsed, isMobile, isTablet, model, tourOpen } = useApp();
  const collapsed = isMobile ? false : isTablet ? true : sidebarCollapsed;
  const alertCued = useRef(false);

  // One calm feedback layer for every interactive element. The first gesture
  // after onboarding also plays a single alert cue if anything needs attention.
  useEffect(() => {
    const onPointerDown = (event: PointerEvent) => {
      primeFeedbackAudio();
      if (!tourOpen && !alertCued.current) {
        alertCued.current = true;
        const hasUrgent = model.alerts.some((a) => a.severity === 'error' || a.severity === 'warning');
        if (hasUrgent) {
          triggerFeedback('alert');
          return;
        }
      }
      const target = event.target as Element | null;
      if (target && typeof target.closest === 'function' && target.closest(TAP_FEEDBACK_SELECTOR)) {
        triggerFeedback('tap');
      }
    };
    document.addEventListener('pointerdown', onPointerDown, { passive: true });
    return () => document.removeEventListener('pointerdown', onPointerDown);
  }, [model.alerts, tourOpen]);

  const skip = (e: React.MouseEvent) => {
    e.preventDefault();
    const main = document.getElementById('main-content');
    if (main) {
      main.focus({ preventScroll: false });
      main.scrollIntoView({ block: 'start' });
    }
  };

  return (
    <div className={cx('app-shell', collapsed && !isMobile && 'is-collapsed', isMobile && 'is-mobile', isTablet && 'is-tablet')} data-route={routeKey(route)}>
      <a className="skip-link" href="#main-content" onClick={skip}>
        Skip to content
      </a>
      {!isMobile && <Sidebar route={route} collapsed={collapsed} />}
      <div className="app-main-col">
        {isMobile ? (
          <MobileHeader route={route} />
        ) : (
          <Topbar route={route} collapsed={collapsed} />
        )}
        <main id="main-content" className="app-content" tabIndex={-1}>
          <div className="route-stage" key={routeKey(route)}>
            {children}
          </div>
        </main>
        {!isMobile && (
          <footer className="app-footer">
            <span>Pulse · local-first workspace</span>
            <span>Imported snapshots and preferences stay in this browser</span>
          </footer>
        )}
      </div>
      {isMobile && <MobileBottomNav route={route} />}
      <CommandPalette />
      {isMobile && <MoreSheet />}
      <Toasts />
    </div>
  );
}
