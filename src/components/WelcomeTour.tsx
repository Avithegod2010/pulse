import { useEffect, useState, type ReactNode } from 'react';
import {
  ArrowRight,
  BellRing,
  Compass,
  FolderKanban,
  Hand,
  ShieldCheck,
  Sparkles,
  Volume2,
  Waves,
} from 'lucide-react';
import { useApp } from '../state/AppContext';
import { Modal } from './ui/Modal';
import { Button } from './ui/Ui';
import { PulseMark } from './icons/Glyphs';
import { triggerFeedback } from '../lib/feedback';

interface TourStep {
  icon: ReactNode;
  title: string;
  body: string;
  bullets?: { icon: ReactNode; text: string }[];
}

const STEPS: TourStep[] = [
  {
    icon: <PulseMark size={56} />,
    title: 'Welcome to Pulse',
    body: 'A calm, local-first view of your Cloudflare projects, usage and alerts. Everything you see now is clearly labelled synthetic demo data — no account is connected by default.',
  },
  {
    icon: <FolderKanban size={40} aria-hidden="true" />,
    title: 'Four places, nothing hidden',
    body: 'Each screen answers one question.',
    bullets: [
      { icon: <Waves size={17} aria-hidden="true" />, text: 'Overview — the big picture and what needs attention.' },
      { icon: <FolderKanban size={17} aria-hidden="true" />, text: 'Projects — open a project to see its Workers, bindings and deploys.' },
      { icon: <Sparkles size={17} aria-hidden="true" />, text: 'Usage — how close each limit is; tap a meter for details.' },
      { icon: <BellRing size={17} aria-hidden="true" />, text: 'Incidents — what broke, when, and what to check next.' },
    ],
  },
  {
    icon: <ShieldCheck size={40} aria-hidden="true" />,
    title: 'Know what you are looking at',
    body: 'Freshness and honesty come first. A badge next to the title always tells you the source: Demo data is synthetic and offline. Imported snapshot is your own validated file, saved only in this browser. Nothing is filled in when a source is missing.',
  },
  {
    icon: <Hand size={40} aria-hidden="true" />,
    title: 'Feedback you can feel',
    body: 'Taps, toggles and alerts use light haptic vibration and soft on-device sounds. Both are on by default and can be switched off separately in Settings, or from the menu.',
    bullets: [
      { icon: <Hand size={17} aria-hidden="true" />, text: 'Light vibration on taps, toggles and navigation.' },
      { icon: <Volume2 size={17} aria-hidden="true" />, text: 'Quiet generated tones for success, warning and error.' },
    ],
  },
  {
    icon: <Compass size={40} aria-hidden="true" />,
    title: 'Start exploring',
    body: 'Open a project from the Overview, or use Search (the magnifier at the top) to jump anywhere. Bring your own data from Settings, pick one of eight themes, and replay this guide any time from Help & guide.',
  },
];

export function WelcomeTour() {
  const { tourOpen, closeTour } = useApp();
  const [step, setStep] = useState(0);
  const last = STEPS.length - 1;

  useEffect(() => {
    if (tourOpen) setStep(0);
  }, [tourOpen]);

  const current = STEPS[step];
  const finish = () => {
    triggerFeedback('success');
    closeTour();
  };

  return (
    <Modal open={tourOpen} onClose={closeTour} labelledBy="tour-title" className="tour-panel">
      <div className="tour-top">
        <span className="tour-brand">
          <PulseMark size={26} />
          <span>Pulse</span>
        </span>
        <button type="button" className="tour-skip" onClick={closeTour}>
          Skip
        </button>
      </div>

      <div className="tour-visual" key={step} aria-hidden="true">
        <span className="tour-visual-ring" />
        <span className="tour-visual-icon">{current.icon}</span>
      </div>

      <div className="tour-step-label">
        Step {step + 1} of {STEPS.length}
      </div>
      <h2 id="tour-title" className="tour-title">
        {current.title}
      </h2>
      <p className="tour-body">{current.body}</p>

      {current.bullets && (
        <ul className="tour-list">
          {current.bullets.map((b) => (
            <li key={b.text}>
              <span className="tour-list-icon" aria-hidden="true">
                {b.icon}
              </span>
              <span>{b.text}</span>
            </li>
          ))}
        </ul>
      )}

      <div className="tour-dots" aria-hidden="true">
        {STEPS.map((_, i) => (
          <span key={i} className={i === step ? 'is-active' : i < step ? 'is-done' : ''} />
        ))}
      </div>

      <div className="tour-actions">
        {step > 0 ? (
          <Button variant="secondary" onClick={() => setStep((s) => Math.max(0, s - 1))}>
            Back
          </Button>
        ) : (
          <span />
        )}
        <Button
          variant="primary"
          data-autofocus
          icon={step === last ? undefined : <ArrowRight size={16} aria-hidden="true" />}
          onClick={() => (step === last ? finish() : setStep((s) => Math.min(last, s + 1)))}
        >
          {step === last ? 'Start exploring' : 'Next'}
        </Button>
      </div>
    </Modal>
  );
}
