# Pulse live adapter (prepared — not deployed)

This Worker is the server-side boundary for future live Cloudflare reads. It keeps the
API token off the client and serves the built Pulse SPA from the same origin. Nothing
here is deployed or executed by the local app; the UI reports "Not connected in this
local build" until you deploy it after approval.

## What it reads

| Data | Source | Notes |
| --- | --- | --- |
| Workers requests & errors | GraphQL `workersInvocationsAdaptive` | dimensions `date`, `scriptName`; sum `requests`, `errors` |
| KV operations | GraphQL `kvOperationsAdaptiveGroups` | dimensions `date`, `actionType`; sum `requests` |
| Worker script names | REST `GET /accounts/:id/workers/scripts` | names only |

Not read by this skeleton: plan quotas, billing, subscription, reset rules, D1 storage,
Workers AI, deployments, bindings, live logs. Each needs its own verified source and scope.

## Setup (when deployment is approved)

1. Build the app from the repository root: `npm run build` (outputs `dist/`).
2. Create a **read-only** Cloudflare API token with:
   - Account · Account Analytics · Read (GraphQL analytics)
   - Account · Workers Scripts · Read (script names)
   - Add read scopes only for features you enable later.
3. From `worker/`:
   ```
   npx wrangler secret put CLOUDFLARE_API_TOKEN
   npx wrangler secret put CLOUDFLARE_ACCOUNT_ID
   npx wrangler deploy
   ```
   Optionally set `PULSE_BUILD_LIMIT_REACHED` ("true"/"false") in `wrangler.toml`
   only if you have a verified build-minutes source; otherwise build status is reported
   as unverified.
4. Verify `GET /api/snapshot` returns `{ configured: true, snapshot }` and that the
   token never appears in the browser bundle, localStorage, logs or exports.
5. Re-run this repository's E2E checks against the deployed URL before sharing it.

## Verify before going live

Cloudflare changes API fields and limits over time. Re-check
`developers.cloudflare.com` for GraphQL dataset fields, token scopes, Free plan limits
and reset rules before enabling live mode. The GraphQL query shape in
`src/index.ts` follows the published datasets documented there.

Free-plan assumptions used by the demo fixture (verified 2026-12-15):
Workers 100,000 requests/day; KV 100,000 reads/day and 1,000 writes/lists/deletes per
day (reset 00:00 UTC); D1 5 GB total and 500 MB per database; Workers AI 10,000
Neurons/day; Workers Builds 3,000 build minutes/month.
