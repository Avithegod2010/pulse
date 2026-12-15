import type { ProjectIcon, ProjectMeta } from './types';

/** Project catalogue used to group Workers by name across demo and imported data. */
export const PROJECT_CATALOG: ProjectMeta[] = [
  {
    id: 'portfolio',
    name: 'Portfolio',
    tagline: 'Personal portfolio & API',
    description: 'Personal portfolio site, content API and Open Graph image generation on Workers, KV and D1.',
    icon: 'code',
    color: '#FF780D',
    prefixes: ['portfolio'],
  },
  {
    id: 'peek',
    name: 'Peek',
    tagline: 'Page preview & screenshot service',
    description: 'Renders link previews and screenshots at the edge, backed by KV caches and a D1 analytics store.',
    icon: 'eye',
    color: '#8B5CF6',
    prefixes: ['peek'],
  },
  {
    id: 'flagmaster',
    name: 'FlagMaster',
    tagline: 'Feature flag management',
    description: 'Feature flag dashboard, edge evaluation and audit history for small teams.',
    icon: 'flag',
    color: '#3B82F6',
    prefixes: ['flagmaster', 'flag-'],
  },
  {
    id: 'mcp-atlas',
    name: 'MCP Atlas',
    tagline: 'MCP server directory',
    description: 'Searchable directory of Model Context Protocol servers with a nightly indexing worker.',
    icon: 'network',
    color: '#22A05B',
    prefixes: ['mcp-atlas', 'mcp_atlas', 'mcp'],
  },
];

export const PROJECT_BY_ID: Record<string, ProjectMeta> = Object.fromEntries(
  PROJECT_CATALOG.map((p) => [p.id, p]),
);

/** Map a Worker script name to a project id by prefix. Returns null when unmapped. */
export function projectIdForScript(name: string): string | null {
  const lower = name.toLowerCase();
  for (const project of PROJECT_CATALOG) {
    for (const prefix of project.prefixes) {
      if (lower === prefix || lower.startsWith(prefix + '-') || lower.startsWith(prefix + '_')) return project.id;
    }
  }
  return null;
}

export const PROJECT_ICON_NAMES: Record<ProjectIcon, string> = {
  code: 'code',
  eye: 'eye',
  flag: 'flag',
  network: 'network',
  layers: 'layers',
};
