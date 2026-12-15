import type { ResolvedTheme, ThemeId, ThemePref } from './types';

/**
 * Complete theme presets. 'dark' and 'light' are the original Pulse identities
 * (Midnight / Daylight) defined in tokens.css; the remaining presets override
 * every semantic colour token in themes.css. Each preset is a full palette for
 * one mode, while System follows the device between Midnight and Daylight.
 */
export interface ThemeDef {
  id: ThemeId;
  name: string;
  tagline: string;
  mode: ResolvedTheme;
  /** Browser chrome / theme-color meta value. */
  themeColor: string;
  /* Preview swatches (mirrors the CSS tokens). */
  bg: string;
  panel: string;
  accent: string;
  text: string;
  muted: string;
  border: string;
}

export const THEMES: ThemeDef[] = [
  {
    id: 'dark',
    name: 'Midnight',
    tagline: 'Pulse orange on deep charcoal',
    mode: 'dark',
    themeColor: '#101113',
    bg: '#101113',
    panel: '#1B1C1F',
    accent: '#FF780D',
    text: '#FAF8F5',
    muted: '#ADB1BA',
    border: '#2F3034',
  },
  {
    id: 'light',
    name: 'Daylight',
    tagline: 'Warm paper with burnt orange',
    mode: 'light',
    themeColor: '#FFFCFA',
    bg: '#FFFCFA',
    panel: '#FFFFFF',
    accent: '#F26A0F',
    text: '#171719',
    muted: '#5E626C',
    border: '#E8E2DC',
  },
  {
    id: 'ocean',
    name: 'Ocean',
    tagline: 'Bright azure on deep navy',
    mode: 'dark',
    themeColor: '#07131C',
    bg: '#07131C',
    panel: '#0E2231',
    accent: '#22B8F0',
    text: '#F2F8FC',
    muted: '#A5BFD0',
    border: '#1E4158',
  },
  {
    id: 'forest',
    name: 'Forest',
    tagline: 'Fresh moss green on night pine',
    mode: 'dark',
    themeColor: '#0A130F',
    bg: '#0A130F',
    panel: '#112219',
    accent: '#86C95A',
    text: '#F1F7F2',
    muted: '#A6C1AE',
    border: '#244436',
  },
  {
    id: 'ember',
    name: 'Ember',
    tagline: 'Warm coral on fireplace dark',
    mode: 'dark',
    themeColor: '#140E0B',
    bg: '#140E0B',
    panel: '#211712',
    accent: '#FF6B4A',
    text: '#FBF5F0',
    muted: '#C9B4A7',
    border: '#3D2B21',
  },
  {
    id: 'plum',
    name: 'Plum',
    tagline: 'Orchid violet on aubergine',
    mode: 'dark',
    themeColor: '#100B17',
    bg: '#100B17',
    panel: '#1B1229',
    accent: '#C084FC',
    text: '#F8F3FC',
    muted: '#BBA8D0',
    border: '#35264A',
  },
  {
    id: 'sand',
    name: 'Sand',
    tagline: 'Deep teal on sun-warmed cream',
    mode: 'light',
    themeColor: '#FBF5EA',
    bg: '#FBF5EA',
    panel: '#FFFDF8',
    accent: '#0F766E',
    text: '#231B12',
    muted: '#6A5A48',
    border: '#E6D8C2',
  },
  {
    id: 'paper',
    name: 'Paper',
    tagline: 'Cobalt blue on cool newsprint',
    mode: 'light',
    themeColor: '#F6F7F9',
    bg: '#F6F7F9',
    panel: '#FFFFFF',
    accent: '#2563EB',
    text: '#15181D',
    muted: '#59616E',
    border: '#DDE1E8',
  },
];

export const DEFAULT_THEME: ThemeId = 'dark';

const THEME_BY_ID = new Map<ThemeId, ThemeDef>(THEMES.map((t) => [t.id, t]));

export function isThemeId(value: unknown): value is ThemeId {
  return typeof value === 'string' && THEME_BY_ID.has(value as ThemeId);
}

export function isThemePref(value: unknown): value is ThemePref {
  return value === 'system' || isThemeId(value);
}

/** The concrete theme id for a preference (System follows the device scheme). */
export function resolveThemeId(pref: ThemePref, systemDark: boolean): ThemeId {
  if (pref === 'system') return systemDark ? 'dark' : 'light';
  if (isThemeId(pref)) return pref;
  // Custom studio preferences are resolved by AppContext; fall back safely here.
  return systemDark ? 'dark' : 'light';
}

export function getThemeDef(id: ThemeId): ThemeDef {
  return THEME_BY_ID.get(id) ?? THEMES[0];
}
