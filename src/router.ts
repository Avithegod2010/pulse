import { useCallback, useEffect, useMemo, useState } from 'react';

export type ProjectTab = 'summary' | 'deployments' | 'bindings' | 'logs';
export type IncidentFilter = 'all' | 'open' | 'resolved';

export type Route =
  | { name: 'overview' }
  | { name: 'projects' }
  | { name: 'project'; id: string; tab: ProjectTab; env: 'production' | 'preview'; node: string | null }
  | { name: 'resources'; sel: string | null; group: string | null }
  | { name: 'usage'; meter: string | null }
  | { name: 'incidents'; filter: IncidentFilter; id: string | null }
  | { name: 'connections'; section: string | null }
  | { name: 'alerts' }
  | { name: 'help' }
  | { name: 'notFound' };

const PROJECT_TABS: ProjectTab[] = ['summary', 'deployments', 'bindings', 'logs'];

export function parseRoute(hash: string): Route {
  const clean = (hash || '').replace(/^#/, '');
  const [rawPath, rawQuery = ''] = clean.split('?');
  const path = rawPath.replace(/^\/+|\/+$/g, '');
  const parts = path ? path.split('/').map((p) => decodeURIComponent(p)) : [];
  const q = new URLSearchParams(rawQuery);

  if (parts.length === 0) return { name: 'overview' };
  switch (parts[0]) {
    case 'projects': {
      if (parts.length === 1) return { name: 'projects' };
      const id = parts[1];
      const tab = (PROJECT_TABS as string[]).includes(q.get('tab') ?? '') ? (q.get('tab') as ProjectTab) : 'summary';
      const env = q.get('env') === 'preview' ? 'preview' : 'production';
      return { name: 'project', id, tab, env, node: q.get('node') };
    }
    case 'resources':
      return { name: 'resources', sel: q.get('sel'), group: q.get('group') };
    case 'usage':
      return { name: 'usage', meter: q.get('meter') };
    case 'incidents': {
      const f = q.get('filter');
      const filter: IncidentFilter = f === 'open' || f === 'resolved' ? f : 'all';
      return { name: 'incidents', filter, id: q.get('id') };
    }
    case 'connections':
      return { name: 'connections', section: q.get('section') };
    case 'alerts':
      return { name: 'alerts' };
    case 'help':
      return { name: 'help' };
    default:
      return { name: 'notFound' };
  }
}

export function routeKey(route: Route): string {
  switch (route.name) {
    case 'project':
      return 'project:' + route.id;
    case 'resources':
      return 'resources';
    case 'incidents':
      return 'incidents';
    default:
      return route.name;
  }
}

export function projectHref(id: string, params: { tab?: ProjectTab; env?: 'production' | 'preview'; node?: string | null } = {}): string {
  const q = new URLSearchParams();
  if (params.tab && params.tab !== 'summary') q.set('tab', params.tab);
  if (params.env && params.env === 'preview') q.set('env', 'preview');
  if (params.node) q.set('node', params.node);
  const s = q.toString();
  return `#/projects/${encodeURIComponent(id)}${s ? '?' + s : ''}`;
}

export function resourceHref(id: string, params: { group?: string | null } = {}): string {
  const q = new URLSearchParams();
  q.set('sel', id);
  if (params.group) q.set('group', params.group);
  return '#/resources?' + q.toString();
}

export function incidentHref(id: string): string {
  return '#/incidents?id=' + encodeURIComponent(id);
}

export function usageHref(meterId?: string): string {
  return meterId ? '#/usage?meter=' + encodeURIComponent(meterId) : '#/usage';
}

export function navigate(to: string, options: { replace?: boolean } = {}): void {
  const target = to.startsWith('#') ? to : '#' + to;
  if (options.replace) {
    const url = window.location.pathname + window.location.search + target;
    window.history.replaceState(null, '', url);
    window.dispatchEvent(new HashChangeEvent('hashchange'));
  } else {
    window.location.hash = target.slice(1);
  }
}

export function useRoute(): { route: Route; hash: string } {
  const [hash, setHash] = useState(() => (typeof window !== 'undefined' ? window.location.hash || '#/' : '#/'));
  useEffect(() => {
    const onChange = () => setHash(window.location.hash || '#/');
    window.addEventListener('hashchange', onChange);
    return () => window.removeEventListener('hashchange', onChange);
  }, []);
  const route = useMemo(() => parseRoute(hash), [hash]);
  return { route, hash };
}

/** Scroll the main region to top when the page identity changes. */
export function useScrollReset(key: string): void {
  useEffect(() => {
    const main = document.getElementById('main-content');
    if (main) main.scrollTop = 0;
    window.scrollTo({ top: 0, behavior: 'auto' });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);
}

export function useNavigate(): (to: string, options?: { replace?: boolean }) => void {
  return useCallback((to: string, options?: { replace?: boolean }) => navigate(to, options), []);
}
