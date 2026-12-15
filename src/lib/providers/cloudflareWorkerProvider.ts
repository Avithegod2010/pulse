import { parseSnapshot } from '../snapshot';
import { describeLiveSource } from '../sources';
import type { WorkspaceMeta } from '../types';
import type { ProviderResult, PulseProvider } from './types';

/**
 * Future authenticated server-side Cloudflare adapter.
 *
 * The browser only calls same-origin /api/snapshot served by the Pulse Worker
 * (see /worker). That Worker holds a read-only API token as a secret and talks
 * to Cloudflare's GraphQL Analytics API (workersInvocationsAdaptive,
 * kvOperationsAdaptiveGroups) and read-only REST endpoints. The token is never
 * bundled, logged, stored in the browser or included in exports.
 *
 * Until that Worker is deployed and configured, this provider reports an
 * honest "not configured" result instead of fabricating live data.
 */
export const LIVE_SNAPSHOT_ENDPOINT = '/api/snapshot';

export interface LiveProbeResult {
  reachable: boolean;
  status: number | null;
  message: string;
}

export async function probeLiveAdapter(
  fetchImpl: typeof fetch = fetch,
  endpoint: string = LIVE_SNAPSHOT_ENDPOINT,
): Promise<LiveProbeResult> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 4000);
  try {
    const res = await fetchImpl(endpoint, { method: 'GET', headers: { Accept: 'application/json' }, signal: controller.signal });
    if (res.status === 404) {
      return { reachable: false, status: 404, message: 'No Pulse adapter responded at /api/snapshot (HTTP 404). Live reads are off.' };
    }
    if (!res.ok) {
      return { reachable: false, status: res.status, message: `The adapter at /api/snapshot responded with HTTP ${res.status}. Live reads are off.` };
    }
    const body = (await res.json()) as { configured?: boolean; message?: string };
    if (body && body.configured === false) {
      return { reachable: true, status: res.status, message: body.message ?? 'Adapter is deployed but has no Cloudflare token configured.' };
    }
    return { reachable: true, status: res.status, message: 'Adapter responded at /api/snapshot.' };
  } catch (err) {
    const aborted = err instanceof DOMException && err.name === 'AbortError';
    return {
      reachable: false,
      status: null,
      message: aborted ? 'No adapter answered within 4 seconds. Live reads are off.' : 'No adapter is reachable at /api/snapshot in this local build. Live reads are off.',
    };
  } finally {
    clearTimeout(timer);
  }
}

export const cloudflareWorkerProvider: PulseProvider = {
  id: 'cloudflare',
  label: 'Cloudflare (server-side adapter)',
  description: 'Read-only analytics through a server-side Worker that keeps the API token as a secret.',
  async load(signal?: AbortSignal): Promise<ProviderResult> {
    try {
      const res = await fetch(LIVE_SNAPSHOT_ENDPOINT, { headers: { Accept: 'application/json' }, signal });
      if (!res.ok) {
        return {
          ok: false,
          error: {
            code: res.status === 401 || res.status === 403 ? 'unauthorized' : 'not_configured',
            message:
              res.status === 404
                ? 'No live adapter is configured in this local build. Deploy /worker and set the read-only token as a Worker secret to enable live reads.'
                : `The live adapter responded with HTTP ${res.status}.`,
          },
        };
      }
      const body = (await res.json()) as { configured?: boolean; snapshot?: unknown; meta?: WorkspaceMeta | null; fetchedAt?: string; message?: string };
      if (body.configured === false) {
        return { ok: false, error: { code: 'not_configured', message: body.message ?? 'The live adapter has no Cloudflare token configured.' } };
      }
      const parsed = parseSnapshot(body.snapshot);
      if (!parsed.ok || !parsed.snapshot) {
        return {
          ok: false,
          error: {
            code: 'invalid',
            message: 'The live adapter returned a snapshot that failed validation.',
            details: parsed.errors.map((e) => `${e.path}: ${e.message}`),
          },
        };
      }
      const fetchedAt = body.fetchedAt ?? new Date().toISOString();
      return {
        ok: true,
        payload: {
          snapshot: parsed.snapshot,
          meta: body.meta ?? null,
          source: describeLiveSource(parsed.snapshot, fetchedAt, new Date(), Boolean(body.meta)),
        },
      };
    } catch (err) {
      if (err instanceof DOMException && err.name === 'AbortError') {
        return { ok: false, error: { code: 'network', message: 'The live adapter request timed out.' } };
      }
      return {
        ok: false,
        error: { code: 'not_configured', message: 'No live adapter is reachable at /api/snapshot in this local build.' },
      };
    }
  },
};
