import { ArrowDownUp, Box, Database, Layers, Sparkles } from 'lucide-react';
import type { MeterIcon } from '../../lib/derive';
import type { ResourceType } from '../../lib/types';

export function MeterGlyph({ icon, size = 20 }: { icon: MeterIcon; size?: number }) {
  switch (icon) {
    case 'requests':
      return <ArrowDownUp size={size} aria-hidden="true" />;
    case 'kv':
      return <Layers size={size} aria-hidden="true" />;
    case 'storage':
      return <Database size={size} aria-hidden="true" />;
    case 'ai':
      return <Sparkles size={size} aria-hidden="true" />;
    default:
      return <Box size={size} aria-hidden="true" />;
  }
}

export function resourceTypeLabel(type: ResourceType): string {
  return type === 'worker' ? 'Worker' : type === 'kv' ? 'KV namespace' : 'D1 database';
}
