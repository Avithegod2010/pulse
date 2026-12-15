import type { PulseSnapshot, SourceInfo, WorkspaceMeta } from '../types';

export type ProviderId = 'demo' | 'snapshot' | 'cloudflare' | 'github' | 'firecrawl' | 'tavily' | 'exa' | 'supermemory';

export interface ProviderPayload {
  snapshot: PulseSnapshot;
  meta: WorkspaceMeta | null;
  source: SourceInfo;
}

export interface ProviderError {
  code: 'invalid' | 'not_configured' | 'network' | 'unauthorized' | 'unsupported';
  message: string;
  details?: string[];
}

export interface ProviderResult {
  ok: boolean;
  payload?: ProviderPayload;
  error?: ProviderError;
}

/**
 * Read-only data provider contract. Every Cloudflare read must stay behind a
 * server-side adapter (see /worker) so tokens never reach the browser bundle.
 */
export interface PulseProvider {
  id: ProviderId;
  label: string;
  description: string;
  load(signal?: AbortSignal): Promise<ProviderResult>;
}
