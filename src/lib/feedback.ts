import { STORAGE_KEYS } from './storage';

/**
 * Feedback engine for subtle haptics, vibration and generated UI sounds.
 * No audio files are bundled: every cue is synthesized with the Web Audio API,
 * so there are no licences to track and no network requests. Cooldowns keep
 * rapid taps from turning into noise.
 */

export interface FeedbackPrefs {
  /** Soft generated tones on taps, toggles and alerts. */
  sound: boolean;
  /** Haptic / vibration feedback where the device supports it. */
  haptics: boolean;
}

export type FeedbackCue = 'tap' | 'select' | 'toggle' | 'refresh' | 'success' | 'warning' | 'error' | 'alert';

export const DEFAULT_FEEDBACK: FeedbackPrefs = { sound: true, haptics: true };

function readPrefs(): FeedbackPrefs {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return { ...DEFAULT_FEEDBACK };
    const raw = window.localStorage.getItem(STORAGE_KEYS.feedback);
    if (!raw) return { ...DEFAULT_FEEDBACK };
    const parsed = JSON.parse(raw) as Partial<FeedbackPrefs> | null;
    return {
      sound: parsed?.sound !== false,
      haptics: parsed?.haptics !== false,
    };
  } catch {
    return { ...DEFAULT_FEEDBACK };
  }
}

let prefs: FeedbackPrefs = readPrefs();

export function getFeedbackPrefs(): FeedbackPrefs {
  return prefs;
}

export function setFeedbackPrefs(patch: Partial<FeedbackPrefs>): FeedbackPrefs {
  prefs = { ...prefs, ...patch };
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      window.localStorage.setItem(STORAGE_KEYS.feedback, JSON.stringify(prefs));
    }
  } catch {
    /* storage unavailable — keep the in-memory preference */
  }
  return prefs;
}

/* --------------------------------- audio ---------------------------------- */

let audioCtx: AudioContext | null = null;

function getAudio(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  const Ctor = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!Ctor) return null;
  try {
    if (!audioCtx) audioCtx = new Ctor();
    if (audioCtx.state === 'suspended') void audioCtx.resume().catch(() => {});
    return audioCtx;
  } catch {
    return null;
  }
}

/** Call inside a user gesture so the audio context is unlocked before later cues. */
export function primeFeedbackAudio(): void {
  if (prefs.sound) getAudio();
}

function tone(freq: number, start: number, duration: number, gain = 0.03, type: OscillatorType = 'sine', slideTo?: number): void {
  const ctx = getAudio();
  if (!ctx) return;
  try {
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    const t0 = ctx.currentTime + start;
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t0);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(Math.max(40, slideTo), t0 + duration);
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(gain, t0 + 0.012);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + duration);
    osc.connect(g);
    g.connect(ctx.destination);
    osc.start(t0);
    osc.stop(t0 + duration + 0.03);
  } catch {
    /* audio unavailable — ignore */
  }
}

const SOUNDS: Record<FeedbackCue, () => void> = {
  tap: () => tone(1120, 0, 0.04, 0.016, 'sine', 880),
  select: () => tone(760, 0, 0.06, 0.02, 'sine', 980),
  toggle: () => {
    tone(620, 0, 0.045, 0.018);
    tone(840, 0.04, 0.055, 0.016);
  },
  refresh: () => tone(520, 0, 0.07, 0.018, 'triangle', 780),
  success: () => {
    tone(660, 0, 0.09, 0.028);
    tone(990, 0.085, 0.15, 0.026);
  },
  warning: () => {
    tone(520, 0, 0.11, 0.024, 'triangle');
    tone(392, 0.13, 0.14, 0.02, 'triangle');
  },
  error: () => {
    tone(240, 0, 0.15, 0.026, 'sawtooth', 170);
    tone(180, 0.14, 0.16, 0.018, 'triangle', 120);
  },
  alert: () => {
    tone(880, 0, 0.08, 0.026);
    tone(660, 0.12, 0.12, 0.024);
  },
};

const HAPTICS: Record<FeedbackCue, number | number[]> = {
  tap: 8,
  select: 10,
  toggle: [8, 30, 8],
  refresh: 12,
  success: [12, 36, 14],
  warning: [18, 50, 18],
  error: [30, 45, 30, 45, 55],
  alert: [25, 60, 25],
};

/* --------------------------------- trigger -------------------------------- */

const MIN_GAP_MS: Partial<Record<FeedbackCue, number>> = {
  tap: 45,
  select: 45,
  toggle: 60,
  refresh: 120,
  success: 150,
  warning: 250,
  error: 250,
  alert: 600,
};
const lastPlayed: Partial<Record<FeedbackCue, number>> = {};

export function triggerFeedback(cue: FeedbackCue): void {
  try {
    const now = typeof performance !== 'undefined' ? performance.now() : Date.now();
    const gap = MIN_GAP_MS[cue] ?? 60;
    if (lastPlayed[cue] != null && now - lastPlayed[cue]! < gap) return;
    lastPlayed[cue] = now;

    if (prefs.sound) SOUNDS[cue]();
    if (prefs.haptics && typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
      try {
        navigator.vibrate(HAPTICS[cue]);
      } catch {
        /* vibration not permitted — ignore */
      }
    }
  } catch {
    /* feedback must never break an interaction */
  }
}

/** Interactive elements that should feel a light tap when pressed. */
export const TAP_FEEDBACK_SELECTOR =
  'button:not([disabled]), a[href], [role="button"]:not([aria-disabled="true"]), [role="tab"], [role="menuitem"], [role="option"], summary, input[type="checkbox"], input[type="radio"], select';
