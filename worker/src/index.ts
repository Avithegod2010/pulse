/**
 * Pulse live adapter — Cloudflare Worker (prepared skeleton, NOT deployed).
 *
 * Security model
 *  - The browser only calls same-origin GET /api/snapshot on this Worker.
 *  - CLOUDFLARE_API_TOKEN / CLOUDFLARE_ACCOUNT_ID are Worker secrets. They are
 *    never bundled, returned to the browser, logged, cached or exported.
 *  - Read-only: only GET requests to Cloudflare's GraphQL analytics endpoint and
 *    the Workers scripts list are made. No writes, no polling, no cron triggers.
 *
 * Data sources (verify against current Cloudflare docs before enabling live):
 *  - Workers metrics: GraphQL workersInvocationsAdaptive
 *      dimensions { date scriptName }, sum { requests errors }
 *  - KV operations:   GraphQL kvOperationsAdaptiveGroups
 *      dimensions { date actionType }, sum { requests }
 *  - Script list:     REST GET /accounts/{account_id}/workers/scripts (names only)
 *
 * Known limitations kept honest in the UI:
 *  - Billing, plan quotas and reset rules are NOT read here. They need a
 *    separate verified source with its own permission.
 *  - Build minutes exact usage is NOT read here. Set PULSE_BUILD_LIMIT_REACHED
 *    from a verified source, or leave it empty and treat status as unverified.
 *  - D1 storage, Workers AI, deployments, bindings and log tailing are not part
 *    of this skeleton; add dedicated read scopes per feature.
 */

interface Fetcher {
  fetch(input: RequestInfo | URL, init?: RequestInit): Promise<Response>;
}

export interface Env {
  ASSETS: Fetcher;
  CLOUDFLARE_API_TOKEN?: string;
  CLOUDFLARE_ACCOUNT_ID?: string;
  PULSE_WINDOW_DAYS?: string;
  PULSE_BUILD_LIMIT_REACHED?: string;
}

interface GraphQLResponse {
  data?: {
    viewer?: {
      accounts?: {
        workersInvocationsAdaptive?: {
          dimensions: { date: string; scriptName: string };
          sum: { requests: number; errors: number };
        }[];
        kvOperationsAdaptiveGroups?: {
          dimensions: { date: string; actionType: string };
          sum: { requests: number };
        }[];
      }[];
    };
  };
  errors?: { message: string }[];
}

const GRAPHQL_ENDPOINT = 'https://api.cloudflare.com/client/v4/graphql';
const API_BASE = 'https://api.cloudflare.com/client/v4';

const SNAPSHOT_QUERY = `
  query PulseSnapshot($accountTag: String!, $datetimeStart: Time!, $datetimeEnd: Time!, $dateStart: Date!, $dateEnd: Date!) {
    viewer {
      accounts(filter: { accountTag: $accountTag }) {
        workersInvocationsAdaptive(
          limit: 10000
          filter: { datetime_geq: $datetimeStart, datetime_leq: $datetimeEnd }
          orderBy: [date_ASC, scriptName_ASC]
        ) {
          dimensions { date scriptName }
          sum { requests errors }
        }
        kvOperationsAdaptiveGroups(
          limit: 10000
          filter: { date_geq: $dateStart, date_leq: $dateEnd }
          orderBy: [date_ASC]
        ) {
          dimensions { date actionType }
          sum { requests }
        }
      }
    }
  }
`;

function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      'content-type': 'application/json; charset=utf-8',
      'cache-control': 'no-store',
      'x-content-type-options': 'nosniff',
    },
  });
}

/** Complete UTC days ending yesterday (UTC). */
export function resolveWindow(days: number, now: Date): { start: string; end: string } {
  const count = Math.min(7, Math.max(1, Math.floor(days)));
  const endDay = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() - 1));
  const startDay = new Date(endDay.getTime() - (count - 1) * 86400000);
  const end = new Date(endDay.getTime() + 86400000 - 1);
  return { start: startDay.toISOString(), end: end.toISOString() };
}

async function listScripts(accountId: string, token: string, signal: AbortSignal): Promise<string[]> {
  const res = await fetch(`${API_BASE}/accounts/${encodeURIComponent(accountId)}/workers/scripts`, {
    headers: { Authorization: `Bearer ${token}`, Accept: 'application/json' },
    signal,
  });
  if (!res.ok) throw new Error(`Workers scripts list failed with HTTP ${res.status}`);
  const body = (await res.json()) as { result?: { id?: string }[] };
  return (body.result ?? []).map((s) => s.id).filter((id): id is string => typeof id === 'string' && id.length > 0);
}

export async function buildSnapshot(env: Env, now: Date = new Date()): Promise<{ snapshot: unknown; notes: string[] }> {
  const token = env.CLOUDFLARE_API_TOKEN;
  const accountId = env.CLOUDFLARE_ACCOUNT_ID;
  if (!token || !accountId) throw new Error('missing_credentials');

  const { start, end } = resolveWindow(Number(env.PULSE_WINDOW_DAYS ?? '7') || 7, now);
  const startDate = start.slice(0, 10);
  const endDate = end.slice(0, 10);
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 15000);

  try {
    const [graphqlRes, scripts] = await Promise.all([
      fetch(GRAPHQL_ENDPOINT, {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}`, 'content-type': 'application/json' },
        body: JSON.stringify({
          query: SNAPSHOT_QUERY,
          variables: {
            accountTag: accountId,
            datetimeStart: start,
            datetimeEnd: end,
            dateStart: startDate,
            dateEnd: endDate,
          },
        }),
        signal: controller.signal,
      }),
      listScripts(accountId, token, controller.signal),
    ]);
    if (!graphqlRes.ok) throw new Error(`GraphQL analytics failed with HTTP ${graphqlRes.status}`);
    const payload = (await graphqlRes.json()) as GraphQLResponse;
    if (payload.errors && payload.errors.length > 0) {
      throw new Error('GraphQL error: ' + payload.errors.map((e) => e.message).join('; '));
    }
    const account = payload.data?.viewer?.accounts?.[0];
    const w = (account?.workersInvocationsAdaptive ?? []).map((row) => ({
      dimensions: { date: row.dimensions.date, scriptName: row.dimensions.scriptName },
      sum: { requests: row.sum.requests, errors: row.sum.errors },
    }));
    const k = (account?.kvOperationsAdaptiveGroups ?? []).map((row) => ({
      dimensions: { date: row.dimensions.date, actionType: row.dimensions.actionType },
      sum: { requests: row.sum.requests },
    }));

    const notes: string[] = [
      'Workers and KV rows come from Cloudflare GraphQL analytics (operational data, not billing).',
      'Plan quotas, remaining amounts and reset rules are not read by this adapter.',
    ];
    const buildFlag = env.PULSE_BUILD_LIMIT_REACHED;
    let build: { has_reached_build_minutes_limit: boolean; build_minutes_refresh_on?: string };
    if (buildFlag === 'true' || buildFlag === 'false') {
      build = { has_reached_build_minutes_limit: buildFlag === 'true' };
    } else {
      // Snapshot format requires a boolean. Keep false but flag the gap in notes;
      // the UI marks build status unverified for live sources without the flag.
      build = { has_reached_build_minutes_limit: false };
      notes.push('Build minutes limit status is unverified: set PULSE_BUILD_LIMIT_REACHED from a verified source.');
    }

    const scriptsList = scripts.length > 0 ? scripts : [...new Set(w.map((r) => r.dimensions.scriptName))];
    return {
      snapshot: { start, end, scripts: scriptsList, build, w, k, errors: [] },
      notes,
    };
  } finally {
    clearTimeout(timer);
  }
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const url = new URL(request.url);

    if (url.pathname === '/api/snapshot') {
      if (request.method !== 'GET') {
        return json({ configured: true, error: 'method_not_allowed', message: 'Only GET is supported.' }, 405);
      }
      if (!env.CLOUDFLARE_API_TOKEN || !env.CLOUDFLARE_ACCOUNT_ID) {
        return json({
          configured: false,
          message: 'The adapter is deployed but CLOUDFLARE_API_TOKEN / CLOUDFLARE_ACCOUNT_ID secrets are not set. No live data was read.',
        });
      }
      try {
        const { snapshot, notes } = await buildSnapshot(env);
        return json({ configured: true, fetchedAt: new Date().toISOString(), snapshot, meta: null, notes });
      } catch (err) {
        return json(
          {
            configured: true,
            error: 'upstream_error',
            message: err instanceof Error ? err.message : 'Unexpected adapter error',
          },
          502,
        );
      }
    }

    if (url.pathname === '/api/health') {
      return json({ ok: true, configured: Boolean(env.CLOUDFLARE_API_TOKEN && env.CLOUDFLARE_ACCOUNT_ID) });
    }

    // Everything else is served from the built static SPA.
    return env.ASSETS.fetch(request);
  },
};
