import type { ReactNode } from 'react';
import {
  ArrowRight,
  BellRing,
  BookOpen,
  ChartColumn,
  Compass,
  Database,
  FolderKanban,
  Hand,
  HardDrive,
  Info,
  PlayCircle,
  ShieldCheck,
  Sparkles,
  Volume2,
  Waves,
} from 'lucide-react';
import { useApp } from '../state/AppContext';
import { Badge, Button, cx } from '../components/ui/Ui';
import { triggerFeedback } from '../lib/feedback';

function FeedbackSwitch({
  label,
  description,
  icon,
  checked,
  onChange,
}: {
  label: string;
  description: string;
  icon: ReactNode;
  checked: boolean;
  onChange: (next: boolean) => void;
}) {
  return (
    <div className="help-switch-row">
      <span className="help-switch-icon" aria-hidden="true">
        {icon}
      </span>
      <span className="help-switch-text">
        <span className="help-switch-label">{label}</span>
        <span className="help-switch-desc">{description}</span>
      </span>
      <button
        type="button"
        role="switch"
        aria-checked={checked}
        aria-label={label}
        className={cx('switch', checked && 'is-on')}
        onClick={() => onChange(!checked)}
      >
        <span className="switch-thumb" aria-hidden="true" />
      </button>
    </div>
  );
}

const STEPS = [
  {
    icon: <Waves size={20} aria-hidden="true" />,
    title: 'Read the Overview',
    text: 'Totals, the requests chart and a short list of what needs attention. Tap the date pill to change the range.',
    href: '#/',
    cta: 'Open Overview',
  },
  {
    icon: <FolderKanban size={20} aria-hidden="true" />,
    title: 'Open a project',
    text: 'Search or pick a project to see its Workers, KV namespaces, D1 databases, bindings and recent deploys.',
    href: '#/projects',
    cta: 'Browse projects',
  },
  {
    icon: <ChartColumn size={20} aria-hidden="true" />,
    title: 'Check usage and limits',
    text: 'Each Cloudflare meter keeps its own limit and reset time. Tap a meter to see its trend and details.',
    href: '#/usage',
    cta: 'View usage',
  },
  {
    icon: <BellRing size={20} aria-hidden="true" />,
    title: 'Review incidents',
    text: 'Open incidents to see what happened, when, and a checklist for following up. Local notes stay on this device.',
    href: '#/incidents',
    cta: 'Open incidents',
  },
];

export function HelpPage() {
  const { openTour, feedback, setFeedback, pushToast } = useApp();

  const updateFeedback = (patch: { sound?: boolean; haptics?: boolean }) => {
    setFeedback(patch);
    if (patch.sound === true) triggerFeedback('select');
    else if (patch.haptics === true) triggerFeedback('select');
    else triggerFeedback('tap');
    if (patch.sound !== undefined) pushToast(patch.sound ? 'Sound on' : 'Sound off', 'info');
    else if (patch.haptics !== undefined) pushToast(patch.haptics ? 'Touch feedback on' : 'Touch feedback off', 'info');
  };

  return (
    <div className="page help-page">
      <div className="page-head">
        <div className="page-head-main">
          <h1 className="page-title">Help &amp; guide</h1>
          <p className="page-sub">A quick tour of Pulse and how your data stays yours.</p>
        </div>
      </div>

      <section className="card help-hero">
        <div className="help-hero-icon" aria-hidden="true">
          <Compass size={28} />
        </div>
        <div className="help-hero-text">
          <h2 className="section-title">New here? Take the 30-second tour.</h2>
          <p>Five short cards explain the screens, the data badges and the feedback settings. You can replay it whenever you like.</p>
        </div>
        <div className="help-hero-actions">
          <Button variant="primary" icon={<PlayCircle size={17} aria-hidden="true" />} onClick={openTour}>
            Replay welcome guide
          </Button>
          <a className="btn btn-secondary" href="#/connections">
            <span className="btn-label">Open settings</span>
          </a>
        </div>
      </section>

      <div className="help-grid">
        <section className="card card-pad help-card" aria-labelledby="help-start-title">
          <h2 id="help-start-title" className="section-title">
            Quick start
          </h2>
          <ol className="help-steps">
            {STEPS.map((s, i) => (
              <li key={s.title} className="help-step">
                <span className="help-step-num" aria-hidden="true">
                  {i + 1}
                </span>
                <div className="help-step-body">
                  <div className="help-step-title">
                    <span className="help-step-icon" aria-hidden="true">
                      {s.icon}
                    </span>
                    {s.title}
                  </div>
                  <p>{s.text}</p>
                  <a className="help-step-link" href={s.href}>
                    {s.cta}
                    <ArrowRight size={14} aria-hidden="true" />
                  </a>
                </div>
              </li>
            ))}
          </ol>
        </section>

        <div className="help-col">
          <section className="card card-pad help-card" aria-labelledby="help-source-title">
            <h2 id="help-source-title" className="section-title">
              What the badges mean
            </h2>
            <ul className="help-glossary">
              <li>
                <Badge tone="accent">Demo data</Badge>
                <span>Synthetic example data bundled with the app. No account is connected and nothing is fetched.</span>
              </li>
              <li>
                <Badge tone="info">Imported snapshot</Badge>
                <span>Your own Pulse JSON file. It is validated first, then saved in this browser only.</span>
              </li>
              <li>
                <Badge tone="warning">Stale</Badge>
                <span>The snapshot window ended more than seven days ago. The numbers are real, just old.</span>
              </li>
              <li>
                <Badge tone="muted">Not in snapshot</Badge>
                <span>That field was not part of the file you imported, so Pulse leaves it empty instead of guessing.</span>
              </li>
            </ul>
          </section>

          <section className="card card-pad help-card" aria-labelledby="help-data-title">
            <h2 id="help-data-title" className="section-title">
              Bring your own data
            </h2>
            <ol className="help-mini-steps">
              <li>
                Open <a className="link-inline" href="#/connections">Connections &amp; settings</a> from the menu or gear icon.
              </li>
              <li>
                Choose <strong>Import snapshot…</strong> and pick a Pulse JSON file (or drop it on the panel).
              </li>
              <li>
                It becomes the active source, saved in this browser and restored on reload. Use <strong>Reset to demo</strong> or <strong>Reset all local data</strong> to undo.
              </li>
            </ol>
            <div className="help-note">
              <Info size={16} aria-hidden="true" />
              <span>Live Cloudflare reads are not connected in this build. The Connections page explains the read-only server adapter when you are ready to deploy it.</span>
            </div>
          </section>
        </div>

        <section className="card card-pad help-card" aria-labelledby="help-feedback-title">
          <h2 id="help-feedback-title" className="section-title">
            Sound &amp; touch feedback
          </h2>
          <p className="section-sub">Soft generated tones and light vibration. Nothing is downloaded, and each can be turned off on its own.</p>
          <div className="help-switches">
            <FeedbackSwitch
              label="Sound"
              description="Quiet on-device tones for taps, toggles and alerts."
              icon={<Volume2 size={19} aria-hidden="true" />}
              checked={feedback.sound}
              onChange={(next) => updateFeedback({ sound: next })}
            />
            <FeedbackSwitch
              label="Touch feedback"
              description="Haptic vibration on taps, toggles and alerts."
              icon={<Hand size={19} aria-hidden="true" />}
              checked={feedback.haptics}
              onChange={(next) => updateFeedback({ haptics: next })}
            />
          </div>
          <p className="conn-hint">Phones with vibration support feel a light pulse. Desktop browsers simply ignore the haptic part.</p>
        </section>

        <section className="card card-pad help-card" aria-labelledby="help-privacy-title">
          <h2 id="help-privacy-title" className="section-title">
            Privacy &amp; local data
          </h2>
          <ul className="help-privacy">
            <li>
              <HardDrive size={17} aria-hidden="true" />
              <span>Snapshots, notes, favourites, checklists and preferences stay in this browser under <span className="mono">pulse.v1.*</span>.</span>
            </li>
            <li>
              <ShieldCheck size={17} aria-hidden="true" />
              <span>No analytics, no telemetry, no background polling and no remote writes.</span>
            </li>
            <li>
              <Database size={17} aria-hidden="true" />
              <span>No credentials are requested or stored. A future live adapter keeps its token on the server.</span>
            </li>
          </ul>
        </section>
      </div>

      <section className="card card-pad help-card help-faq" aria-labelledby="help-faq-title">
        <h2 id="help-faq-title" className="section-title">
          Common questions
        </h2>
        <details>
          <summary>Does Pulse connect to my Cloudflare account?</summary>
          <p>Not in this build. It starts with synthetic demo data and can display a Pulse snapshot you import. The prepared server adapter in <span className="mono">worker/</span> is optional and must be deployed with your own read-only token before live reads work.</p>
        </details>
        <details>
          <summary>Where is my data stored?</summary>
          <p>In this browser&rsquo;s local storage. On Android that means inside the app&rsquo;s private storage. Clearing app data, or choosing Reset all local data in Settings, removes it. Nothing is uploaded.</p>
        </details>
        <details>
          <summary>Why does something say &ldquo;Not in snapshot&rdquo;?</summary>
          <p>Imported snapshot files only contain aggregate Workers and KV rows. Plan limits, D1 storage, deployments, bindings and logs are not included, so those screens stay honest and show an empty state instead of making numbers up.</p>
        </details>
        <details>
          <summary>How do I change the look or feedback?</summary>
          <p>Open <a className="link-inline" href="#/connections">Connections &amp; settings</a> for themes, sound, touch feedback, reduce motion and the snapshot library. <a className="link-inline" href="#/alerts">Smart alerts</a> handles thresholds, quiet hours and test notifications. On a phone, the gear button in the top bar opens the same controls in a sheet you can swipe down to close.</p>
        </details>
      </section>

      <p className="help-foot">
        <Sparkles size={14} aria-hidden="true" /> Pulse is an open-source, local-first project.
        <a className="link-inline" href="#/connections">
          <BookOpen size={14} aria-hidden="true" style={{ display: 'inline', verticalAlign: '-2px', marginRight: 4 }} />
          Back to settings
        </a>
      </p>
    </div>
  );
}
