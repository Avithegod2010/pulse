import { useEffect, useMemo, useState } from 'react';
import { Bell, BellRing, CheckCircle2, Clock, Info, Moon, Send, Smartphone, TriangleAlert, Volume2 } from 'lucide-react';
import { useApp } from '../state/AppContext';
import { Badge, Button, cx } from '../components/ui/Ui';
import {
  ALERT_CRITICAL_PERCENT,
  ALERT_WARNING_PERCENT,
  collectSmartAlerts,
  isAlertMutedDuringQuiet,
  isQuietHours,
} from '../lib/alerts';
import {
  isNativeBridgeAvailable,
  nativeNotificationPermission,
  notifyNative,
  requestNativeNotificationPermission,
  type NativePermissionState,
} from '../lib/nativeBridge';
import { triggerFeedback } from '../lib/feedback';
import { navigate } from '../router';

export function AlertsPage() {
  const { model, alertPrefs, setAlertPrefs, pushToast } = useApp();
  const alerts = useMemo(() => collectSmartAlerts(model), [model]);
  const now = new Date();
  const quietNow = isQuietHours(alertPrefs, now);
  const native = isNativeBridgeAvailable();
  const [permission, setPermission] = useState<NativePermissionState>(() => nativeNotificationPermission());

  useEffect(() => {
    const refresh = () => setPermission(nativeNotificationPermission());
    window.addEventListener('focus', refresh);
    document.addEventListener('visibilitychange', refresh);
    return () => {
      window.removeEventListener('focus', refresh);
      document.removeEventListener('visibilitychange', refresh);
    };
  }, []);

  const setPref = (patch: Parameters<typeof setAlertPrefs>[0]) => setAlertPrefs(patch);

  const toggleDeviceNotifications = () => {
    const next = !alertPrefs.deviceNotifications;
    setPref({ deviceNotifications: next });
    pushToast(next ? 'Device notifications on' : 'Device notifications off', 'info');
    if (next && native) {
      requestNativeNotificationPermission();
      window.setTimeout(() => setPermission(nativeNotificationPermission()), 700);
    }
  };

  const allowNotifications = () => {
    if (!native) {
      pushToast('Android system notifications are available in the installed app. In-app alerts work everywhere.', 'info');
      return;
    }
    requestNativeNotificationPermission();
    pushToast('If Android asks, allow notifications for Pulse', 'info');
    window.setTimeout(() => setPermission(nativeNotificationPermission()), 700);
  };

  const sendTest = () => {
    triggerFeedback('alert');
    if (!native) {
      pushToast('Test cue played in-app. Android system notifications need the installed app.', 'info');
      return;
    }
    if (nativeNotificationPermission() !== 'granted') {
      requestNativeNotificationPermission();
      pushToast('Allow notifications first, then send the test again', 'warning');
      setPermission(nativeNotificationPermission());
      return;
    }
    const top = alerts[0];
    notifyNative(
      'Pulse test alert',
      top ? top.title + ' — ' + top.body : 'Smart alerts are working. Nothing needs attention right now.',
      424242,
    );
    pushToast('Sent a test system notification', 'success');
  };

  const toggleMutedProject = (id: string) => {
    const has = alertPrefs.mutedProjects.includes(id);
    setPref({ mutedProjects: has ? alertPrefs.mutedProjects.filter((x) => x !== id) : [...alertPrefs.mutedProjects, id] });
  };

  const projectList = model.projects.filter((p) => !p.unmapped);

  return (
    <div className="page alerts-page">
      <div className="page-head">
        <div className="page-head-main">
          <h1 className="page-title">Smart alerts</h1>
          <p className="page-sub">Threshold warnings and quiet hours, evaluated locally from the current snapshot.</p>
        </div>
      </div>

      <div className="alerts-rules card">
        <div className="alerts-rule">
          <span className="alerts-rule-dot is-warning" aria-hidden="true" />
          <div>
            <span className="alerts-rule-title">Warning · {ALERT_WARNING_PERCENT}%</span>
            <span className="alerts-rule-sub">A meter crosses {ALERT_WARNING_PERCENT}% of its limit</span>
          </div>
        </div>
        <div className="alerts-rule">
          <span className="alerts-rule-dot is-critical" aria-hidden="true" />
          <div>
            <span className="alerts-rule-title">Critical · {ALERT_CRITICAL_PERCENT}%</span>
            <span className="alerts-rule-sub">A meter reaches {ALERT_CRITICAL_PERCENT}% or an open error incident appears</span>
          </div>
        </div>
        <div className="alerts-rule">
          <span className="alerts-rule-dot is-info" aria-hidden="true" />
          <div>
            <span className="alerts-rule-title">This snapshot</span>
            <span className="alerts-rule-sub">{alerts.length} active {alerts.length === 1 ? 'alert' : 'alerts'} · checked when data changes</span>
          </div>
        </div>
      </div>

      <section className="card card-pad alerts-card" aria-labelledby="alerts-active-title">
        <div className="alerts-card-head">
          <div>
            <h2 id="alerts-active-title" className="section-title">
              Active alerts
            </h2>
            <p className="section-sub">Only alerts backed by the current data appear here. Nothing is estimated.</p>
          </div>
          <Badge tone={alerts.some((a) => a.severity === 'critical') ? 'danger' : alerts.length > 0 ? 'warning' : 'success'}>
            {alerts.length === 0 ? 'All clear' : alerts.length + ' active'}
          </Badge>
        </div>
        {alerts.length === 0 ? (
          <div className="alerts-empty">
            <CheckCircle2 size={22} aria-hidden="true" />
            <div>
              <strong>Nothing needs attention</strong>
              <p>No meter is above {ALERT_WARNING_PERCENT}% and there are no open error incidents in this dataset.</p>
            </div>
          </div>
        ) : (
          <ul className="alerts-list">
            {alerts.map((a) => {
              const muted = isAlertMutedDuringQuiet(a, alertPrefs, now);
              return (
                <li key={a.id} className={cx('smart-alert', 'is-' + a.severity, muted && 'is-muted')}>
                  <span className="smart-alert-icon" aria-hidden="true">
                    {a.kind === 'meter' ? <Volume2 size={17} /> : <Bell size={17} />}
                  </span>
                  <div className="smart-alert-body">
                    <div className="smart-alert-title-row">
                      <span className="smart-alert-title">{a.title}</span>
                      <Badge tone={a.severity === 'critical' ? 'danger' : 'warning'}>{a.severity === 'critical' ? 'Critical' : 'Warning'}</Badge>
                      {muted && <Badge tone="muted">Quiet now</Badge>}
                    </div>
                    <p className="smart-alert-text">{a.body}</p>
                    <div className="smart-alert-meta">
                      <span>{a.kind === 'meter' ? 'Cloudflare meter · account-wide' : a.projectName ? 'Project · ' + a.projectName : 'Project incident'}</span>
                      {a.percent != null && <span>· {Math.round(a.percent)}% of limit</span>}
                    </div>
                  </div>
                  <button type="button" className="btn btn-secondary btn-sm smart-alert-open" onClick={() => navigate(a.href)}>
                    Open
                  </button>
                </li>
              );
            })}
          </ul>
        )}
      </section>

      <div className="alerts-grid">
        <section className="card card-pad alerts-card" aria-labelledby="alerts-notify-title">
          <h2 id="alerts-notify-title" className="section-title">
            How alerts reach you
          </h2>
          <p className="section-sub">In-app alerts always use the current Sound and Touch feedback settings. Android system notifications appear only while the app is running — no background polling.</p>
          <div className="alerts-switch-row">
            <span className="help-switch-icon" aria-hidden="true">
              <BellRing size={19} />
            </span>
            <span className="help-switch-text">
              <span className="help-switch-label">Android system notifications</span>
              <span className="help-switch-desc">Post a notification for new threshold crossings and incident alerts.</span>
            </span>
            <button
              type="button"
              role="switch"
              aria-checked={alertPrefs.deviceNotifications}
              aria-label="Device notifications"
              className={cx('switch', alertPrefs.deviceNotifications && 'is-on')}
              onClick={toggleDeviceNotifications}
            >
              <span className="switch-thumb" aria-hidden="true" />
            </button>
          </div>
          <div className="alerts-native-box">
            {native ? (
              <>
                <span className="alerts-native-status">
                  <Smartphone size={15} aria-hidden="true" />
                  Permission: <strong>{permission === 'granted' ? 'granted' : 'not granted yet'}</strong>
                </span>
                {permission !== 'granted' && (
                  <Button variant="secondary" size="sm" onClick={allowNotifications}>
                    Allow notifications
                  </Button>
                )}
              </>
            ) : (
              <span className="alerts-native-status">
                <Info size={15} aria-hidden="true" />
                Android system notifications are available in the installed app; on the web you get in-app alerts.
              </span>
            )}
          </div>
          <div className="alerts-actions">
            <Button variant="secondary" icon={<Send size={15} aria-hidden="true" />} onClick={sendTest}>
              Send test alert
            </Button>
            <span className="alerts-actions-note">Plays the alert cue and posts a test notification when allowed.</span>
          </div>
        </section>

        <section className="card card-pad alerts-card" aria-labelledby="alerts-quiet-title">
          <div className="alerts-quiet-head">
            <div>
              <h2 id="alerts-quiet-title" className="section-title">
                Quiet hours
              </h2>
              <p className="section-sub">Mute chosen projects’ incident alerts during a local time window. Account-wide meter alerts still announce.</p>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={alertPrefs.quietHoursEnabled}
              aria-label="Quiet hours"
              className={cx('switch', alertPrefs.quietHoursEnabled && 'is-on')}
              onClick={() => {
                setPref({ quietHoursEnabled: !alertPrefs.quietHoursEnabled });
                pushToast(!alertPrefs.quietHoursEnabled ? 'Quiet hours on' : 'Quiet hours off', 'info');
              }}
            >
              <span className="switch-thumb" aria-hidden="true" />
            </button>
          </div>
          <div className={cx('alerts-quiet-body', !alertPrefs.quietHoursEnabled && 'is-off')}>
            <div className="alerts-time-row">
              <label className="alerts-time-field">
                <span className="studio-label">
                  <Moon size={13} aria-hidden="true" /> Start
                </span>
                <input
                  type="time"
                  className="input alerts-time-input"
                  aria-label="Quiet hours start time"
                  value={alertPrefs.quietStart}
                  disabled={!alertPrefs.quietHoursEnabled}
                  onChange={(e) => setPref({ quietStart: e.target.value || '22:00' })}
                />
              </label>
              <label className="alerts-time-field">
                <span className="studio-label">
                  <Clock size={13} aria-hidden="true" /> End
                </span>
                <input
                  type="time"
                  className="input alerts-time-input"
                  aria-label="Quiet hours end time"
                  value={alertPrefs.quietEnd}
                  disabled={!alertPrefs.quietHoursEnabled}
                  onChange={(e) => setPref({ quietEnd: e.target.value || '07:00' })}
                />
              </label>
            </div>
            <p className="alerts-quiet-note">
              {alertPrefs.quietHoursEnabled
                ? quietNow
                  ? 'Quiet hours are active right now (' + alertPrefs.quietStart + '–' + alertPrefs.quietEnd + ' local time).'
                  : 'Quiet hours are set for ' + alertPrefs.quietStart + '–' + alertPrefs.quietEnd + ' local time; outside that window now.'
                : 'Quiet hours are off. Project alerts announce at any time.'}
            </p>
            <div className="alerts-projects">
              <span className="studio-label">Projects muted during quiet hours</span>
              {projectList.length === 0 ? (
                <p className="alerts-quiet-note">No projects in the current dataset.</p>
              ) : (
                <ul className="alerts-project-list">
                  {projectList.map((p) => (
                    <li key={p.id}>
                      <label className="alerts-project-check">
                        <input
                          type="checkbox"
                          checked={alertPrefs.mutedProjects.includes(p.id)}
                          disabled={!alertPrefs.quietHoursEnabled}
                          onChange={() => toggleMutedProject(p.id)}
                        />
                        <span className="alerts-project-dot" style={{ background: p.color }} aria-hidden="true" />
                        <span>{p.name}</span>
                      </label>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </div>
        </section>
      </div>

      <p className="alerts-foot">
        <TriangleAlert size={14} aria-hidden="true" />
        Alerts are re-evaluated when you import or switch snapshots or change the date range. Pulse does not run in the background or poll Cloudflare.
      </p>
    </div>
  );
}
