# Security policy

## Reporting a vulnerability

Please do not open a public issue for security problems. Report them privately
through GitHub's **Security → Report a vulnerability** advisory flow on this
repository. Include steps to reproduce, the affected screen or module and the
impact you expect. You should get an initial response within a few days.

## Secrets

- No credentials, API tokens, keystores or signing passwords belong in this
  repository, its issues, screenshots or test fixtures.
- The optional Cloudflare Worker adapter reads `CLOUDFLARE_API_TOKEN` and
  `CLOUDFLARE_ACCOUNT_ID` from Worker secrets only. Never put them in
  `wrangler.toml` or any `VITE_*` variable (those are bundled into the client).
- Android signing material is injected by the build environment and is never
  committed. Do not generate or commit a production keystore here.
- If you believe a secret was committed, rotate it first, then report it
  privately so the history can be cleaned up.

## Data handling

- Pulse is local-first. The demo dataset is synthetic and clearly labelled.
- Imported snapshots, notes, favourites, checklists, saved views and
  preferences are stored only in the browser's `localStorage` under
  `pulse.v1.*`. Nothing is uploaded, polled or sent to Cloudflare by the web app.
- Log excerpts and copied text are sanitized before export or copy.
- The prepared Worker adapter is read-only and never returns its tokens.

## Supported versions

This is a single-track project; security fixes land on the default branch.
