/**
 * Optional bridge to the Android shell (MainActivity adds window.PulseNative).
 * Every function is a safe no-op in a desktop browser, so the web app does not
 * depend on the native layer.
 */

export interface WidgetMeterLine {
  name: string;
  value: string;
  percent: number | null;
  state: string;
}

export interface WidgetPayload {
  workspaceName: string;
  alertCount: number;
  topAlertTitle: string;
  topAlertSeverity: 'error' | 'warning' | 'info' | 'none';
  meters: WidgetMeterLine[];
  updatedAt: string;
  updatedLabel: string;
}

interface PulseNativeBridge {
  updateWidget(json: string): void;
  notifyAlert(title: string, body: string, id: number): void;
  requestNotificationPermission(): void;
  hasNotificationPermission(): boolean;
  consumeSharedPayload(): string | null;
}

function bridge(): PulseNativeBridge | null {
  try {
    if (typeof window === 'undefined') return null;
    const b = (window as unknown as { PulseNative?: PulseNativeBridge }).PulseNative;
    return b && typeof b.updateWidget === 'function' ? b : null;
  } catch {
    return null;
  }
}

export function isNativeBridgeAvailable(): boolean {
  return bridge() !== null;
}

/** Push the compact widget summary to the Android home-screen widget (no-op on web). */
export function syncNativeWidget(payload: WidgetPayload): void {
  const b = bridge();
  if (!b) return;
  try {
    b.updateWidget(JSON.stringify(payload));
  } catch {
    /* widget sync must never break the UI */
  }
}

/** Post an Android system notification (only while the app is running). */
export function notifyNative(title: string, body: string, id: number): boolean {
  const b = bridge();
  if (!b) return false;
  try {
    b.notifyAlert(title, body, id >>> 0);
    return true;
  } catch {
    return false;
  }
}

export type NativePermissionState = 'granted' | 'prompt' | 'unavailable';

export function nativeNotificationPermission(): NativePermissionState {
  const b = bridge();
  if (!b) return 'unavailable';
  try {
    return b.hasNotificationPermission() ? 'granted' : 'prompt';
  } catch {
    return 'unavailable';
  }
}

/** Ask Android for POST_NOTIFICATIONS (shows the system dialog on Android 13+). */
export function requestNativeNotificationPermission(): void {
  const b = bridge();
  if (!b) return;
  try {
    if (!b.hasNotificationPermission()) b.requestNotificationPermission();
  } catch {
    /* ignore */
  }
}

export interface SharedImportPayload {
  text: string;
  name: string | null;
}

/**
 * Listen for JSON shared into the app from another app (Android ACTION_SEND).
 * Returns a cleanup function. No-op on the web.
 */
export function listenForNativeShare(onPayload: (payload: SharedImportPayload) => void): () => void {
  const b = bridge();
  if (!b) return () => {};
  const check = () => {
    try {
      const raw = b.consumeSharedPayload();
      if (!raw) return;
      const parsed = JSON.parse(raw) as { text?: unknown; name?: unknown };
      if (parsed && typeof parsed.text === 'string' && parsed.text.trim().length > 0) {
        onPayload({ text: parsed.text, name: typeof parsed.name === 'string' ? parsed.name : null });
      }
    } catch {
      /* ignore malformed payloads */
    }
  };
  check();
  const onEvent = () => check();
  const onVisible = () => {
    if (document.visibilityState === 'visible') check();
  };
  window.addEventListener('pulse-share-available', onEvent);
  document.addEventListener('visibilitychange', onVisible);
  return () => {
    window.removeEventListener('pulse-share-available', onEvent);
    document.removeEventListener('visibilitychange', onVisible);
  };
}
