import { Check, Monitor } from 'lucide-react';
import { useApp } from '../state/AppContext';
import { THEMES } from '../lib/themes';
import type { ThemePref } from '../lib/types';
import { cx } from './ui/Ui';

/**
 * Theme picker used in Settings (full preview cards) and in compact places
 * (profile menu popover, phone menu sheet). Every preset is a complete palette;
 * System follows the device between Midnight and Daylight.
 */
export function ThemePicker({ compact = false }: { compact?: boolean }) {
  const { themePref, setThemePref, themeId } = useApp();

  const choose = (pref: ThemePref) => setThemePref(pref);

  if (compact) {
    return (
      <div className="theme-picker is-compact" role="group" aria-label="Theme">
        {THEMES.map((t) => {
          const selected = themePref === t.id;
          return (
            <button
              key={t.id}
              type="button"
              className={cx('theme-swatch-btn', selected && 'is-active')}
              aria-pressed={selected}
              aria-label={`${t.name} theme (${t.mode})`}
              title={`${t.name} — ${t.tagline}`}
              onClick={() => choose(t.id)}
            >
              <span
                className="theme-swatch"
                style={{
                  background: `linear-gradient(135deg, ${t.bg} 0 46%, ${t.accent} 46% 100%)`,
                  borderColor: t.mode === 'dark' ? t.border : 'rgba(0, 0, 0, 0.16)',
                }}
                aria-hidden="true"
              >
                {selected && <Check size={13} />}
              </span>
              <span className="theme-swatch-name">{t.name}</span>
            </button>
          );
        })}
        <button
          type="button"
          className={cx('theme-swatch-btn', themePref === 'system' && 'is-active')}
          aria-pressed={themePref === 'system'}
          aria-label="System theme (follows device light or dark)"
          title="System — follows device light / dark"
          onClick={() => choose('system')}
        >
          <span className="theme-swatch theme-swatch-split" aria-hidden="true">
            <span className="is-dark" />
            <span className="is-light" />
            {themePref === 'system' && <Check size={13} />}
          </span>
          <span className="theme-swatch-name">System</span>
        </button>
      </div>
    );
  }

  return (
    <div className="theme-picker" role="group" aria-label="Theme">
      <button
        type="button"
        className={cx('theme-card theme-card-system', themePref === 'system' && 'is-active')}
        aria-pressed={themePref === 'system'}
        onClick={() => choose('system')}
      >
        <span className="theme-preview theme-preview-system" aria-hidden="true">
          <span className="theme-pv-half is-dark" />
          <span className="theme-pv-half is-light" />
          <span className="theme-preview-system-icon" data-mode={themeId === 'dark' || themeId === 'light' ? themeId : undefined}>
            <Monitor size={17} />
          </span>
        </span>
        <span className="theme-card-text">
          <span className="theme-card-name">System</span>
          <span className="theme-card-sub">Follows device: Midnight at night, Daylight by day</span>
        </span>
        <span className="theme-card-mode">Auto</span>
        {themePref === 'system' && (
          <span className="theme-check" aria-hidden="true">
            <Check size={13} />
          </span>
        )}
      </button>

      {THEMES.map((t) => {
        const selected = themePref === t.id;
        return (
          <button
            key={t.id}
            type="button"
            className={cx('theme-card', selected && 'is-active')}
            aria-pressed={selected}
            onClick={() => choose(t.id)}
          >
            <span className="theme-preview" style={{ background: t.bg, borderColor: t.border }} aria-hidden="true">
              <span className="theme-pv-side" style={{ background: t.panel, borderColor: t.border }}>
                <span className="theme-pv-side-dot" style={{ background: t.accent }} />
                <span className="theme-pv-side-dot is-dim" style={{ background: t.muted }} />
                <span className="theme-pv-side-dot is-dim" style={{ background: t.muted }} />
              </span>
              <span className="theme-pv-main">
                <span className="theme-pv-bar" style={{ background: t.accent }} />
                <span className="theme-pv-card" style={{ background: t.panel, borderColor: t.border }}>
                  <span className="theme-pv-line" style={{ background: t.text }} />
                  <span className="theme-pv-line is-short" style={{ background: t.muted }} />
                </span>
                <span className="theme-pv-card is-row" style={{ background: t.panel, borderColor: t.border }}>
                  <span className="theme-pv-dot" style={{ background: t.accent }} />
                  <span className="theme-pv-line is-short" style={{ background: t.muted }} />
                </span>
              </span>
            </span>
            <span className="theme-card-text">
              <span className="theme-card-name">{t.name}</span>
              <span className="theme-card-sub">{t.tagline}</span>
            </span>
            <span className="theme-card-mode">{t.mode === 'dark' ? 'Dark' : 'Light'}</span>
            {selected && (
              <span className="theme-check" aria-hidden="true">
                <Check size={13} />
              </span>
            )}
          </button>
        );
      })}
    </div>
  );
}
