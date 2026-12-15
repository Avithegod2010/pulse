import type { CapacitorConfig } from '@capacitor/cli';

/**
 * Capacitor wraps the built Vite SPA (dist/) in a native Android WebView.
 * The Android project lives in ./android and is built in CI (see README).
 */
const config: CapacitorConfig = {
  appId: 'dev.pulse.app',
  appName: 'Pulse',
  webDir: 'dist',
};

export default config;
