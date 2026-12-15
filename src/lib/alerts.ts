import type { WorkspaceModel } from './derive';
import { fmtCompact, fmtPercent } from './format';

/** Smart alert rules: 80% = warning, 95% = critical. */
export const ALERT_WARNING_PERCENT = 80;
export const ALERT_CRITICAL_PERCENT = 95;

export interface SmartAlert {
  id: string;
  severity: 'warning' | 'critical';
  kind: 'meter' | 'incident';
  title: string;
  body: string;
  href: string;
  /** Owning project for incident alerts; account-wide meter alerts stay null. */
  projectId: string | null;
  projectName: string | null;
  percent: number | null;
  meterId: string | null;
}

export interface AlertPrefs {
  /** Post an Android system notification while the app is running (no background polling). */
  deviceNotifications: boolean;
  quietHoursEnabled: boolean;
  /** Local device time, HH:MM (24h). Window may wrap past midnight. */
  quietStart: string;
  quietEnd: string;
  /** Project ids whose alerts are muted during quiet hours. */
  mutedProjects: string[];
}

export const DEFAULT_ALERT_PREFS: AlertPrefs = {
  deviceNotifications: true,
  quietHoursEnabled: false,
  quietStart: '22:00',
  quietEnd: '07:00',
  mutedProjects: [],
};

const HHMM = /^([01]\d|2[0-3]):[0-5]\d$/;

export function sanitizeAlertPrefs(raw: unknown): AlertPrefs {
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) return { ...DEFAULT_ALERT_PREFS };
  const r = raw as Record<string, unknown>;
  return {
    deviceNotifications: r.deviceNotifications !== false,
    quietHoursEnabled: r.quietHoursEnabled === true,
    quietStart: typeof r.quietStart === 'string' && HHMM.test(r.quietStart) ? r.quietStart : DEFAULT_ALERT_PREFS.quietStart,
    quietEnd: typeof r.quietEnd === 'string' && HHMM.test(r.quietEnd) ? r.quietEnd : DEFAULT_ALERT_PREFS.quietEnd,
    mutedProjects: Array.isArray(r.mutedProjects) ? [...new Set(r.mutedProjects.filter((x): x is string => typeof x === 'string' && x.length > 0 && x.length < 64))].slice(0, 20) : [],
  };
}

function toMinutes(hhmm: string): number {
  const [h, m] = hhmm.split(':').map((x) => Number(x));
  return h * 60 + m;
}

/** Whether local device time falls inside the quiet-hours window (wraps past midnight). */
export function isQuietHours(prefs: Pick<AlertPrefs, 'quietStart' | 'quietEnd'>, now: Date): boolean {
  const start = toMinutes(prefs.quietStart);
  const end = toMinutes(prefs.quietEnd);
  if (start === end) return false;
  const cur = now.getHours() * 60 + now.getMinutes();
  return start < end ? cur >= start && cur < end : cur >= start || cur < end;
}

/** Quiet hours only apply to project-owned alerts for projects the user muted. */
export function isAlertMutedDuringQuiet(alert: SmartAlert, prefs: AlertPrefs, now: Date): boolean {
  if (!prefs.quietHoursEnabled || !alert.projectId) return false;
  if (!prefs.mutedProjects.includes(alert.projectId)) return false;
  return isQuietHours(prefs, now);
}

export function collectSmartAlerts(model: WorkspaceModel): SmartAlert[] {
  const out: SmartAlert[] = [];

  for (const m of model.latestMeters) {
    if (m.state === 'critical' && m.percent == null) {
      out.push({
        id: 'meter:' + m.id + ':critical',
        severity: 'critical',
        kind: 'meter',
        title: m.id === 'builds' ? 'Build minutes limit reached' : m.product + ' limit reached',
        body: m.id === 'builds' ? 'The snapshot reports the monthly build minutes limit has been reached.' : m.product + ' is reported as critical by the snapshot.',
        href: '#/usage?meter=' + m.id,
        projectId: null,
        projectName: null,
        percent: null,
        meterId: m.id,
      });
      continue;
    }
    if (m.percent == null || m.percent < ALERT_WARNING_PERCENT) continue;
    const critical = m.percent >= ALERT_CRITICAL_PERCENT;
    const severity: SmartAlert['severity'] = critical ? 'critical' : 'warning';
    const usedText = m.used != null ? fmtCompact(m.used) : '—';
    const limitText = m.limit != null ? fmtCompact(m.limit) : '—';
    out.push({
      id: 'meter:' + m.id + ':' + severity,
      severity,
      kind: 'meter',
      title: m.product + ' at ' + fmtPercent(m.percent),
      body: usedText + ' of ' + limitText + ' ' + m.unit + ' used this cycle' + (critical ? ' — close to the limit.' : ' — past the 80% warning mark.'),
      href: '#/usage?meter=' + m.id,
      projectId: null,
      projectName: null,
      percent: m.percent,
      meterId: m.id,
    });
  }

  for (const inc of model.incidents) {
    if (inc.status !== 'open' || inc.kind === 'usage') continue;
    const severity: SmartAlert['severity'] = inc.severity === 'error' ? 'critical' : 'warning';
    out.push({
      id: 'incident:' + inc.id + ':' + severity,
      severity,
      kind: 'incident',
      title: inc.title,
      body: inc.summary.length > 150 ? inc.summary.slice(0, 147) + '…' : inc.summary,
      href: '#/incidents?id=' + inc.id,
      projectId: inc.projectId,
      projectName: inc.projectName,
      percent: null,
      meterId: null,
    });
  }

  return out.sort((a, b) => (a.severity === b.severity ? 0 : a.severity === 'critical' ? -1 : 1));
}
