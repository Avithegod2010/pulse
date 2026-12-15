import { CodeXml, Eye, Flag, Layers, Network, Cloud } from 'lucide-react';
import type { ProjectIcon, ResourceType } from '../../lib/types';
import type { ProviderId } from '../../lib/providers/types';

/** The original Pulse mark: three stacked orange waves. */
export function PulseMark({ size = 32, className = '' }: { size?: number; className?: string }) {
  return (
    <svg
      width={size}
      height={Math.round(size * 0.9)}
      viewBox="0 0 40 36"
      fill="none"
      aria-hidden="true"
      className={className}
    >
      <g stroke="var(--mark-color, #FF780D)" strokeWidth="3.7" strokeLinecap="round">
        <path d="M3 8.2 C8 2.4 13 2.4 18.6 8.2 C24.2 14 29.2 14 35 8.2" />
        <path d="M3 18 C8 12.2 13 12.2 18.6 18 C24.2 23.8 29.2 23.8 35 18" />
        <path d="M3 27.8 C8 22 13 22 18.6 27.8 C24.2 33.6 29.2 33.6 35 27.8" />
      </g>
    </svg>
  );
}

export function ProjectGlyph({ icon, size = 20 }: { icon: ProjectIcon; size?: number }) {
  switch (icon) {
    case 'code':
      return <CodeXml size={size} aria-hidden="true" />;
    case 'eye':
      return <Eye size={size} aria-hidden="true" />;
    case 'flag':
      return <Flag size={size} aria-hidden="true" />;
    case 'network':
      return <Network size={size} aria-hidden="true" />;
    default:
      return <Layers size={size} aria-hidden="true" />;
  }
}

export function ResourceGlyph({ type, size = 18 }: { type: ResourceType; size?: number }) {
  if (type === 'worker') return <CodeXml size={size} aria-hidden="true" />;
  if (type === 'kv') return <Layers size={size} aria-hidden="true" />;
  return <DatabaseGlyph size={size} />;
}

function DatabaseGlyph({ size = 18 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 20 20" fill="none" aria-hidden="true">
      <ellipse cx="10" cy="5" rx="6.2" ry="2.7" stroke="currentColor" strokeWidth="1.6" />
      <path d="M3.8 5v10c0 1.5 2.8 2.7 6.2 2.7s6.2-1.2 6.2-2.7V5" stroke="currentColor" strokeWidth="1.6" />
      <path d="M3.8 10c0 1.5 2.8 2.7 6.2 2.7s6.2-1.2 6.2-2.7" stroke="currentColor" strokeWidth="1.6" />
    </svg>
  );
}

export function WorkspaceCloud({ size = 22 }: { size?: number }) {
  return <Cloud size={size} aria-hidden="true" fill="currentColor" strokeWidth={1.2} />;
}

export function WorkerGlyph({ size = 18 }: { size?: number }) {
  return <CodeXml size={size} aria-hidden="true" />;
}

/** Provider marks for the optional sources list. Brand icons are drawn locally (no network). */
export function ProviderGlyph({ id, size = 22 }: { id: ProviderId | string; size?: number }) {
  if (id === 'github') {
    return (
      <svg width={size} height={size} viewBox="0 0 16 16" fill="currentColor" aria-hidden="true">
        <path d="M8 0C3.58 0 0 3.58 0 8c0 3.54 2.29 6.53 5.47 7.59.4.07.55-.17.55-.38 0-.19-.01-.82-.01-1.49-2.01.37-2.53-.49-2.69-.94-.09-.23-.48-.94-.82-1.13-.28-.15-.68-.52-.01-.53.63-.01 1.08.58 1.23.82.72 1.21 1.87.87 2.33.66.07-.52.28-.87.51-1.07-1.78-.2-3.64-.89-3.64-3.95 0-.87.31-1.59.82-2.15-.08-.2-.36-1.02.08-2.12 0 0 .67-.21 2.2.82.64-.18 1.32-.27 2-.27.68 0 1.36.09 2 .27 1.53-1.04 2.2-.82 2.2-.82.44 1.1.16 1.92.08 2.12.51.56.82 1.27.82 2.15 0 3.07-1.87 3.75-3.65 3.95.29.25.54.73.54 1.48 0 1.07-.01 1.93-.01 2.2 0 .21.15.46.55.38A8.01 8.01 0 0 0 16 8c0-4.42-3.58-8-8-8z" />
      </svg>
    );
  }
  if (id === 'firecrawl') {
    return (
      <svg width={size} height={size} viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
        <path d="M12.6 2.2c.5 3.1-1.6 4.7-2.9 6.5-1.4 1.9-1.1 3.6-.1 4.6-.2-1.8.7-3 1.8-4 .2 2.3 2.6 3.4 2.6 6 0 2.4-2 4.3-4.6 4.3-3 0-5.2-2.2-5.2-5.3 0-4.9 5.5-6.9 8.4-12.1zM18.6 12.9c1 1.3 2 2.7 2 4.6 0 2.6-1.7 4.5-4 5 1-.9 1.6-2 1.6-3.4 0-2.1-1.1-3.6-.6-5.4.3-.5.7-.8 1-.8z" />
      </svg>
    );
  }
  const letter = id === 'tavily' ? 'T' : id === 'exa' ? 'E' : id === 'supermemory' ? 'S' : '?';
  return (
    <span className="provider-letter" aria-hidden="true">
      {letter}
    </span>
  );
}
