# Contributing to Pulse

Thanks for helping improve Pulse. Issues and focused pull requests are welcome.

## Development setup

Requirements: Node.js 20+ (22 LTS or newer recommended) and npm.

```bash
npm install
npm run dev        # http://localhost:5173
```

## Checks before opening a pull request

```bash
npm run typecheck  # app + worker adapter
npm run test       # Vitest unit tests
npm run build      # production web build
npm run e2e        # Playwright checks; needs a running dev or preview server
```

The E2E and screenshot scripts use `playwright-core` with your installed Chrome
(`channel: 'chrome'`, headless) — no Playwright browser download is needed.
Set `PULSE_URL` to test another origin, for example a preview build:

```bash
npm run preview                                  # terminal 1 (port 4173)
PULSE_URL=http://localhost:4173 npm run e2e       # terminal 2
```

## Ground rules

- **No secrets or personal account data** in code, tests, fixtures, issues or
  screenshots. Use synthetic data; demo hostnames must stay under `.example`.
- **Keep numbers honest.** Every metric should derive from the dataset on
  screen. Never invent values for a source that does not provide them — show
  missing, partial, stale, disabled or verified-zero states instead.
- **Preserve local-first behaviour.** New remote calls must be optional,
  documented and must not send snapshot data or credentials anywhere by default.
- **Keep design references out of the build.** Reference mockups and exported
  PNGs are not part of the repository and must not ship in `dist/`.
- **Sanitize before showing or copying logs.** Extend `src/lib/sanitize.ts` and
  its tests if you add new log formats.
- Accessibility matters: visible focus, keyboard paths, labels for icon
  buttons and WCAG AA contrast in both themes.

## Android

The native shell lives in `android/` and is generated with Capacitor. Do not
edit generated files by hand — change the config or the web app, then run:

```bash
npm run android:sync
```

This rebuilds `dist/`, copies it into the Android assets, vendors the
Capacitor Android module into `android/capacitor-android` and points the Gradle
build at it, so the Android project can be built without `node_modules`.
Capacitor is MIT-licensed; its licence file is kept beside the vendored module.

Android requirements: JDK 21 and Android SDK Platform 37 (minSdk 26). Build
with Android Studio or `cd android && ./gradlew assembleDebug`. Never commit
signing keys or `keystore.properties`.

## Commit style

Conventional commits (`feat:`, `fix:`, `docs:`, `test:`, `chore:`) are
appreciated. Keep pull requests small and describe the user-visible change and
how you verified it.
