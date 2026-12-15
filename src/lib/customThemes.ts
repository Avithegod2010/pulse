import type { ResolvedTheme, ThemeId } from './types';
import { DEFAULT_THEME, getThemeDef, isThemeId } from './themes';

/**
 * Custom theme studio.
 *
 * A custom theme starts from one of the eight presets (which supplies text and
 * status colours for its mode), then lets the user pick a surface tone, an
 * accent colour and dark / light. The palette is computed deterministically in
 * JS and applied as inline CSS custom properties on :root; derived tints come
 * from the [data-theme-id='custom'] block in themes.css. Text and accent tones
 * are contrast-corrected, so normal text stays at WCAG AA or better.
 */

export interface CustomThemeDef {
  id: string;
  name: string;
  base: ThemeId;
  mode: ResolvedTheme;
  /** #RRGGBB background / surface tone. */
  surface: string;
  /** #RRGGBB accent colour. */
  accent: string;
  createdAt: string;
  updatedAt: string;
}

export interface CustomThemeDraft {
  name: string;
  base: ThemeId;
  mode: ResolvedTheme;
  surface: string;
  accent: string;
}

export const MAX_CUSTOM_THEMES = 12;
export const CUSTOM_NAME_MAX = 32;

export const SURFACE_TONES: Record<ResolvedTheme, { name: string; hex: string }[]> = {
  dark: [
    { name: 'Charcoal', hex: '#101113' },
    { name: 'Navy', hex: '#07131C' },
    { name: 'Pine', hex: '#0A130F' },
    { name: 'Espresso', hex: '#140E0B' },
    { name: 'Aubergine', hex: '#100B17' },
    { name: 'Graphite', hex: '#0E1117' },
  ],
  light: [
    { name: 'Warm paper', hex: '#FFFCFA' },
    { name: 'Cream', hex: '#FBF5EA' },
    { name: 'Cool grey', hex: '#F6F7F9' },
    { name: 'Mint', hex: '#F2F7F3' },
    { name: 'Blush', hex: '#FBF3F3' },
    { name: 'Sky', hex: '#F1F5FB' },
  ],
};

export const ACCENT_SWATCHES = [
  '#FF780D', '#F26A0F', '#22B8F0', '#86C95A', '#FF6B4A', '#C084FC',
  '#14B8A6', '#2563EB', '#E11D48', '#D97706', '#65A30D', '#0891B2',
];

/* ------------------------------- colour maths ----------------------------- */

function normHex(v: unknown): string | null {
  if (typeof v !== 'string') return null;
  let h = v.trim();
  if (!/^#([0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/.test(h)) return null;
  if (h.length === 4) h = '#' + h[1] + h[1] + h[2] + h[2] + h[3] + h[3];
  return h.toUpperCase();
}

function hexRgb(h: string): [number, number, number] {
  const s = h.replace('#', '');
  return [parseInt(s.slice(0, 2), 16), parseInt(s.slice(2, 4), 16), parseInt(s.slice(4, 6), 16)];
}

function rgbHex(rgb: number[]): string {
  return '#' + rgb.map((c) => Math.max(0, Math.min(255, Math.round(c))).toString(16).padStart(2, '0')).join('').toUpperCase();
}

function mix(a: string, b: string, p: number): string {
  // p is the weight of b (0 = a, 1 = b).
  const A = hexRgb(a);
  const B = hexRgb(b);
  return rgbHex(A.map((c, i) => c * (1 - p) + B[i] * p));
}

function rgba(hex: string, alpha: number): string {
  const [r, g, b] = hexRgb(hex);
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}

function lin(c: number): number {
  const x = c / 255;
  return x <= 0.03928 ? x / 12.92 : Math.pow((x + 0.055) / 1.055, 2.4);
}

function lum(hex: string): number {
  const [r, g, b] = hexRgb(hex);
  return 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b);
}

export function contrast(a: string, b: string): number {
  const l1 = lum(a);
  const l2 = lum(b);
  return (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05);
}

/** Move colour toward white (dark mode) or black (light mode) until it reaches min contrast on bg. */
function ensureContrast(color: string, bg: string, min: number, mode: ResolvedTheme): string {
  const target = mode === 'dark' ? '#FFFFFF' : '#000000';
  if (contrast(color, bg) >= min) return color;
  for (let i = 10; i <= 100; i += 5) {
    const candidate = mix(color, target, i / 100);
    if (contrast(candidate, bg) >= min) return candidate;
  }
  return target;
}

function accentTextFor(accent: string, panel: string, mode: ResolvedTheme): string {
  const target = mode === 'dark' ? '#FFFFFF' : '#000000';
  const softBg = mix(accent, panel, 0.14);
  let best = accent;
  for (let i = 0; i <= 100; i += 4) {
    const candidate = mix(accent, target, i / 100);
    best = candidate;
    if (contrast(candidate, panel) >= 4.6 && contrast(candidate, softBg) >= 4.5) return candidate;
  }
  return best;
}

function accentContrastFor(accent: string): string {
  const dark = '#081018';
  const white = '#FFFFFF';
  return contrast(dark, accent) >= contrast(white, accent) ? dark : white;
}

/* ----------------------- base preset text + status hues -------------------- */

interface BaseTokens {
  text: string;
  text2: string;
  muted: string;
  faint: string;
  success: string;
  successText: string;
  warning: string;
  warningText: string;
  danger: string;
  dangerStrong: string;
  dangerText: string;
  info: string;
  infoText: string;
  purple: string;
}

const BASE_TOKENS: Record<ThemeId, BaseTokens> = {
  dark: { text: '#FAF8F5', text2: '#D3D5DA', muted: '#ADB1BA', faint: '#8A8E98', success: '#3DD68C', successText: '#5BE0A0', warning: '#F5A524', warningText: '#F8BC57', danger: '#F2555A', dangerStrong: '#FF6B70', dangerText: '#FF8589', info: '#6FA8FF', infoText: '#8FBBFF', purple: '#9B7BFF' },
  light: { text: '#171719', text2: '#34363C', muted: '#5E626C', faint: '#6C6F78', success: '#16A34A', successText: '#146C33', warning: '#D97706', warningText: '#8F5506', danger: '#DC2626', dangerStrong: '#C81E1E', dangerText: '#B31C1C', info: '#2563EB', infoText: '#1D4FB8', purple: '#7C3AED' },
  ocean: { text: '#F2F8FC', text2: '#D3E3EE', muted: '#A5BFD0', faint: '#86A4B8', success: '#34D399', successText: '#6EE7B7', warning: '#F5B041', warningText: '#FBD07C', danger: '#F87171', dangerStrong: '#FCA5A5', dangerText: '#FCA5A5', info: '#60A5FA', infoText: '#93C5FD', purple: '#A78BFA' },
  forest: { text: '#F1F7F2', text2: '#D2E3D7', muted: '#A6C1AE', faint: '#86A791', success: '#34D399', successText: '#6EE7B7', warning: '#F5B041', warningText: '#FBD07C', danger: '#F87171', dangerStrong: '#FCA5A5', dangerText: '#FCA5A5', info: '#60A5FA', infoText: '#93C5FD', purple: '#C084FC' },
  ember: { text: '#FBF5F0', text2: '#EADBD1', muted: '#C9B4A7', faint: '#B39C8E', success: '#4ADE80', successText: '#86EFAC', warning: '#FBBF24', warningText: '#FCD34D', danger: '#FB7185', dangerStrong: '#FDA4AF', dangerText: '#FDA4AF', info: '#60A5FA', infoText: '#93C5FD', purple: '#C084FC' },
  plum: { text: '#F8F3FC', text2: '#E1D5EE', muted: '#BBA8D0', faint: '#A590BC', success: '#4ADE80', successText: '#86EFAC', warning: '#FBBF24', warningText: '#FCD34D', danger: '#FB7185', dangerStrong: '#FDA4AF', dangerText: '#FDA4AF', info: '#7DD3FC', infoText: '#BAE6FD', purple: '#D8B4FE' },
  sand: { text: '#231B12', text2: '#4B3E30', muted: '#6A5A48', faint: '#7C6A55', success: '#15803D', successText: '#166534', warning: '#B45309', warningText: '#92400E', danger: '#B91C1C', dangerStrong: '#991B1B', dangerText: '#991B1B', info: '#1D4ED8', infoText: '#1E40AF', purple: '#6D28D9' },
  paper: { text: '#15181D', text2: '#3A404B', muted: '#59616E', faint: '#6B7380', success: '#15803D', successText: '#166534', warning: '#B45309', warningText: '#92400E', danger: '#B91C1C', dangerStrong: '#991B1B', dangerText: '#991B1B', info: '#1D4ED8', infoText: '#1E40AF', purple: '#6D28D9' },
};

export interface CustomPalette {
  themeColor: string;
  mode: ResolvedTheme;
  bg: string;
  panel: string;
  panel2: string;
  border: string;
  text: string;
  muted: string;
  accent: string;
  accentText: string;
  accentContrast: string;
  /** Inline CSS custom properties (core tokens) to apply on :root. */
  vars: Record<string, string>;
}

/** Build the full core token set for a custom theme definition. */
export function buildCustomPalette(def: Pick<CustomThemeDef, 'base' | 'mode' | 'surface' | 'accent'>): CustomPalette {
  const mode = def.mode;
  const baseId: ThemeId = isThemeId(def.base) && getThemeDef(def.base).mode === mode ? def.base : mode === 'dark' ? 'dark' : 'light';
  const base = BASE_TOKENS[baseId];
  const surface = normHex(def.surface) ?? getThemeDef(baseId).bg;
  const accent = normHex(def.accent) ?? getThemeDef(baseId).accent;
  const white = '#FFFFFF';
  const black = '#000000';

  let bg: string;
  let bgSoft: string;
  let panel: string;
  let panel2: string;
  let panel3: string;
  let border: string;
  let borderStrong: string;
  let hairline: string;
  let sidebarBg: string;
  let sidebarBorder: string;
  let topbarBg: string;
  let inputBg: string;
  let track: string;
  let scrollbar: string;
  let overlay: string;
  let dotCanvas: string;

  if (mode === 'dark') {
    bg = surface;
    bgSoft = mix(surface, white, 0.03);
    panel = mix(surface, white, 0.06);
    panel2 = mix(surface, white, 0.09);
    panel3 = mix(surface, white, 0.125);
    border = mix(surface, white, 0.17);
    borderStrong = mix(surface, white, 0.27);
    hairline = mix(surface, white, 0.10);
    sidebarBg = mix(surface, black, 0.18);
    sidebarBorder = panel2;
    topbarBg = rgba(bg, 0.92);
    inputBg = mix(surface, black, 0.12);
    track = mix(surface, white, 0.19);
    scrollbar = mix(surface, white, 0.25);
    overlay = 'rgba(2, 4, 8, 0.68)';
    dotCanvas = 'rgba(255, 255, 255, 0.10)';
  } else {
    bg = surface;
    bgSoft = mix(surface, black, 0.025);
    panel = mix(surface, white, 0.90);
    panel2 = mix(surface, black, 0.035);
    panel3 = mix(surface, black, 0.07);
    border = mix(surface, black, 0.11);
    borderStrong = mix(surface, black, 0.20);
    hairline = mix(surface, black, 0.06);
    sidebarBg = panel;
    sidebarBorder = hairline;
    topbarBg = rgba(bg, 0.94);
    inputBg = panel;
    track = mix(surface, black, 0.10);
    scrollbar = mix(surface, black, 0.18);
    overlay = 'rgba(15, 20, 30, 0.40)';
    dotCanvas = 'rgba(0, 0, 0, 0.14)';
  }

  const text = ensureContrast(base.text, panel, 12, mode);
  const text2 = ensureContrast(base.text2, panel, 8, mode);
  const muted = ensureContrast(base.muted, panel, 5.2, mode);
  const faint = ensureContrast(base.faint, panel, 4.65, mode);

  const accentHover = mode === 'dark' ? mix(accent, white, 0.14) : mix(accent, black, 0.10);
  const accentPress = mode === 'dark' ? mix(accent, black, 0.12) : mix(accent, black, 0.18);
  const accentText = accentTextFor(accent, panel, mode);
  const accentContrast = accentContrastFor(accent);
  const focusRing = ensureContrast(mode === 'dark' ? mix(accentText, white, 0.12) : accentText, bg, 4.5, mode);

  const successText = ensureContrast(base.successText, panel, 5.5, mode);
  const warningText = ensureContrast(base.warningText, panel, 5.5, mode);
  const dangerText = ensureContrast(base.dangerText, panel, 5.5, mode);
  const infoText = ensureContrast(base.infoText, panel, 5.5, mode);

  const vars: Record<string, string> = {
    '--bg': bg,
    '--bg-soft': bgSoft,
    '--panel': panel,
    '--panel-2': panel2,
    '--panel-3': panel3,
    '--border': border,
    '--border-strong': borderStrong,
    '--hairline': hairline,
    '--text': text,
    '--text-2': text2,
    '--muted': muted,
    '--faint': faint,
    '--accent': accent,
    '--accent-hover': accentHover,
    '--accent-press': accentPress,
    '--accent-solid': accent,
    '--accent-solid-hover': accentHover,
    '--accent-contrast': accentContrast,
    '--accent-text': accentText,
    '--sidebar-bg': sidebarBg,
    '--sidebar-border': sidebarBorder,
    '--topbar-bg': topbarBg,
    '--input-bg': inputBg,
    '--track': track,
    '--scrollbar': scrollbar,
    '--focus-ring': focusRing,
    '--overlay': overlay,
    '--dot-canvas': dotCanvas,
    '--success': base.success,
    '--success-text': successText,
    '--warning': base.warning,
    '--warning-text': warningText,
    '--danger': base.danger,
    '--danger-strong': ensureContrast(base.dangerStrong, panel, 5, mode),
    '--danger-text': dangerText,
    '--info': base.info,
    '--info-text': infoText,
    '--purple': base.purple,
  };

  return { themeColor: bg, mode, bg, panel, panel2, border, text, muted, accent, accentText, accentContrast, vars };
}

/** Apply or clear inline custom-theme properties on :root. */
export function applyCustomPaletteToRoot(palette: CustomPalette | null): void {
  if (typeof document === 'undefined') return;
  const root = document.documentElement;
  const keys = Array.from(CUSTOM_INLINE_KEYS);
  if (!palette) {
    for (const k of keys) root.style.removeProperty(k);
    return;
  }
  for (const [k, v] of Object.entries(palette.vars)) {
    root.style.setProperty(k, v);
    if (!CUSTOM_INLINE_KEYS.has(k)) CUSTOM_INLINE_KEYS.add(k);
  }
}

const CUSTOM_INLINE_KEYS = new Set<string>(
  Object.keys(buildCustomPalette({ base: 'dark', mode: 'dark', surface: '#101113', accent: '#FF780D' }).vars),
);

/* --------------------------------- helpers -------------------------------- */

export function customThemeId(pref: string): string | null {
  if (!pref.startsWith('custom:')) return null;
  const id = pref.slice(7);
  return /^[a-z0-9-]{1,48}$/.test(id) ? id : null;
}

export function isCustomThemePref(v: unknown): v is `custom:${string}` {
  return typeof v === 'string' && customThemeId(v) !== null;
}

export function newCustomThemeId(): string {
  return 'ct-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 6);
}

export function defaultDraft(): CustomThemeDraft {
  return { name: 'My theme', base: DEFAULT_THEME, mode: 'dark', surface: '#101113', accent: '#FF780D' };
}

export function draftFromPreset(base: ThemeId): CustomThemeDraft {
  const meta = getThemeDef(base);
  return { name: `${meta.name} remix`, base, mode: meta.mode, surface: meta.bg, accent: meta.accent };
}

/* ---------------------------- storage validation -------------------------- */

export function sanitizeCustomThemes(raw: unknown): CustomThemeDef[] {
  if (!Array.isArray(raw)) return [];
  const out: CustomThemeDef[] = [];
  const seen = new Set<string>();
  for (const item of raw) {
    if (typeof item !== 'object' || item === null) continue;
    const r = item as Record<string, unknown>;
    const id = typeof r.id === 'string' && /^[a-z0-9-]{1,48}$/.test(r.id) ? r.id : null;
    const name = typeof r.name === 'string' ? r.name.trim().slice(0, CUSTOM_NAME_MAX) : '';
    const base = isThemeId(r.base) ? r.base : null;
    const mode = r.mode === 'light' || r.mode === 'dark' ? r.mode : null;
    const surface = normHex(r.surface);
    const accent = normHex(r.accent);
    if (!id || !name || !base || !mode || !surface || !accent || seen.has(id)) continue;
    seen.add(id);
    out.push({
      id,
      name,
      base,
      mode,
      surface,
      accent,
      createdAt: typeof r.createdAt === 'string' ? r.createdAt : new Date(0).toISOString(),
      updatedAt: typeof r.updatedAt === 'string' ? r.updatedAt : new Date(0).toISOString(),
    });
    if (out.length >= MAX_CUSTOM_THEMES) break;
  }
  return out;
}

export interface ThemeFileResult {
  ok: boolean;
  draft?: CustomThemeDraft;
  error?: string;
}

/** Parse a shared community theme JSON file. Accepts {version, name, base, mode, surface, accent}. */
export function parseThemeFile(raw: unknown): ThemeFileResult {
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) return { ok: false, error: 'Theme file must be a JSON object.' };
  const r = raw as Record<string, unknown>;
  if (r.version !== undefined && r.version !== 1) return { ok: false, error: 'Unsupported theme file version (expected 1).' };
  const name = typeof r.name === 'string' ? r.name.trim().slice(0, CUSTOM_NAME_MAX) : '';
  if (!name) return { ok: false, error: 'Theme file needs a name (1–32 characters).' };
  if (!isThemeId(r.base)) return { ok: false, error: 'Theme file base must be one of the eight preset ids.' };
  if (r.mode !== 'dark' && r.mode !== 'light') return { ok: false, error: 'Theme file mode must be "dark" or "light".' };
  const surface = normHex(r.surface);
  if (!surface) return { ok: false, error: 'Theme file surface must be a hex colour like #101113.' };
  const accent = normHex(r.accent);
  if (!accent) return { ok: false, error: 'Theme file accent must be a hex colour like #FF780D.' };
  return { ok: true, draft: { name, base: r.base, mode: r.mode, surface, accent } };
}

export function exportThemeFile(def: Pick<CustomThemeDef, 'name' | 'base' | 'mode' | 'surface' | 'accent'>): string {
  return JSON.stringify({ version: 1, name: def.name, base: def.base, mode: def.mode, surface: def.surface, accent: def.accent }, null, 2) + '\n';
}
