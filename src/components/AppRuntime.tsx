import { useEffect, useRef } from 'react';
import { useApp } from '../state/AppContext';
import { collectSmartAlerts, isAlertMutedDuringQuiet } from '../lib/alerts';
import { fmtCompact, fmtGB, fmtIstTime } from '../lib/format';
import {
  listenForNativeShare,
  nativeNotificationPermission,
  notifyNative,
  syncNativeWidget,
  type WidgetMeterLine,
  type WidgetPayload,
} from '../lib/nativeBridge';

function meterValue(m: { unit: string }, v: number | null | undefined): string {
  if (v == null) return '—';
  return m.unit === 'GB' ? fmtGB(v) : fmtCompact(v);
}

function alertHash(id: string): number {
  let h = 5381;
  for (let i = 0; i < id.length; i++) h = ((h << 5) + h + id.charCodeAt(i)) | 0;
  return Math.abs(h) % 2000000000 + 1;
}

/**
 * Native + alert side effects, kept out of the providers:
 *  - pushes a compact summary to the Android home-screen widget whenever data changes
 *  - imports JSON shared into the app from another Android app
 *  - dispatches smart alerts (new threshold crossings) as in-app toasts and, when
 *    permitted, Android system notifications while the app is running
 * On the web every native call is a no-op.
 */
export function AppRuntime() {
  const app = useApp();
  const { model, meta, tourOpen, alertPrefs, activeSnapshotId, importSnapshotText, pushToast } = app;

  /* ----------------------------- Home-screen widget ------------------------ */
  const lastWidgetRef = useRef('');
  useEffect(() => {
    const alerts = model.alerts.filter((a) => a.severity !== 'info');
    const top = alerts[0] ?? null;
    const ordered = [
      ...model.latestMeters.filter((m) => m.used != null && m.percent != null).sort((a, b) => (b.percent ?? 0) - (a.percent ?? 0)),
      ...model.latestMeters.filter((m) => m.used != null && m.percent == null),
    ];
    const meters: WidgetMeterLine[] = ordered.slice(0, 2).map((m) => ({
      name: m.product,
      value:
        m.used != null && m.limit != null
          ? meterValue(m, m.used) + ' / ' + meterValue(m, m.limit)
          : m.used != null
            ? meterValue(m, m.used) + ' ' + m.unit
            : '—',
      percent: m.percent != null ? Math.round(m.percent) : null,
      state: m.stateLabel,
    }));
    const now = new Date();
    const payload: WidgetPayload = {
      workspaceName: meta?.workspaceName ?? 'Pulse workspace',
      alertCount: alerts.length,
      topAlertTitle: top ? top.title : alerts.length === 0 ? 'All clear' : 'Nothing urgent',
      topAlertSeverity: top ? top.severity : 'none',
      meters,
      updatedAt: now.toISOString(),
      updatedLabel: 'Updated ' + fmtIstTime(now.toISOString()) + ' IST',
    };
    const json = JSON.stringify(payload);
    // Ignore the timestamp when deciding whether anything changed.
    const stable = json.replace(/"updated(At|Label)":"[^"]*"/g, '');
    if (stable === lastWidgetRef.current) return;
    lastWidgetRef.current = stable;
    syncNativeWidget(payload);
  }, [model, meta]);

  /* ------------------------------- Share import ---------------------------- */
  useEffect(
    () =>
      listenForNativeShare(({ text, name }) => {
        const fileName = name && name.trim() ? name.trim() : 'shared-snapshot.json';
        importSnapshotText(text, fileName, fileName.replace(/\.json$/i, '') || 'Shared snapshot');
      }),
    [importSnapshotText],
  );

  /* ------------------------------- Smart alerts ---------------------------- */
  const seenRef = useRef<Set<string> | null>(null);
  const snapRef = useRef<string | null>(activeSnapshotId);
  useEffect(() => {
    if (tourOpen) return;
    if (snapRef.current !== activeSnapshotId) {
      snapRef.current = activeSnapshotId;
      seenRef.current = null;
    }
    const alerts = collectSmartAlerts(model);
    const now = new Date();

    if (seenRef.current === null) {
      // First evaluation after launch / snapshot switch: remember the state so
      // only genuinely new crossings are announced later. Send one quiet system
      // notification for the most urgent alert when Android permission exists.
      seenRef.current = new Set(alerts.map((a) => a.id));
      const dispatchable = alerts.filter((a) => !isAlertMutedDuringQuiet(a, alertPrefs, now));
      if (alertPrefs.deviceNotifications && dispatchable.length > 0 && nativeNotificationPermission() === 'granted') {
        const top = dispatchable[0];
        notifyNative('Pulse · ' + top.title, top.body, alertHash(top.id));
      }
      return;
    }

    const fresh = alerts.filter((a) => !seenRef.current!.has(a.id));
    for (const a of alerts) seenRef.current.add(a.id);
    if (fresh.length === 0) return;

    let announced = 0;
    for (const a of fresh) {
      if (isAlertMutedDuringQuiet(a, alertPrefs, now)) continue;
      announced += 1;
      pushToast((a.severity === 'critical' ? 'Critical: ' : 'Warning: ') + a.title, a.severity === 'critical' ? 'error' : 'warning');
      if (alertPrefs.deviceNotifications && nativeNotificationPermission() === 'granted') {
        notifyNative('Pulse · ' + a.title, a.body, alertHash(a.id));
      }
    }
    if (announced === 0) {
      // Quiet hours muted every new alert — show a silent informational toast.
      pushToast('New alerts are muted by quiet hours for the selected projects', 'info');
    }
  }, [model, alertPrefs, tourOpen, activeSnapshotId, pushToast]);

  return null;
}
