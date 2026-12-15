import { useEffect, useMemo, useState } from 'react';
import { Check, Palette, RotateCcw, Save, X } from 'lucide-react';
import { useApp } from '../state/AppContext';
import { Modal } from './ui/Modal';
import { Button, cx } from './ui/Ui';
import { PulseMark } from './icons/Glyphs';
import { THEMES, getThemeDef, isThemeId } from '../lib/themes';
import {
  ACCENT_SWATCHES,
  CUSTOM_NAME_MAX,
  SURFACE_TONES,
  buildCustomPalette,
  defaultDraft,
  draftFromPreset,
  type CustomThemeDef,
  type CustomThemeDraft,
} from '../lib/customThemes';
import type { ResolvedTheme, ThemeId } from '../lib/types';

interface ThemeStudioProps {
  open: boolean;
  /** When set, edit that custom theme; otherwise create a new one. */
  editId: string | null;
  onClose: () => void;
}

function draftFor(edit: CustomThemeDef | null): CustomThemeDraft {
  if (!edit) return defaultDraft();
  return { name: edit.name, base: edit.base, mode: edit.mode, surface: edit.surface, accent: edit.accent };
}

export function ThemeStudio({ open, editId, onClose }: ThemeStudioProps) {
  const { customThemes, saveCustomTheme, pushToast } = useApp();
  const editing = editId ? customThemes.find((t) => t.id === editId) ?? null : null;
  const [draft, setDraft] = useState<CustomThemeDraft>(() => draftFor(editing));

  useEffect(() => {
    if (open) setDraft(draftFor(editId ? customThemes.find((t) => t.id === editId) ?? null : null));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, editId]);

  const palette = useMemo(() => buildCustomPalette(draft), [draft]);

  const choosePreset = (base: ThemeId) => {
    const preset = draftFromPreset(base);
    setDraft((d) => ({ ...d, base: preset.base, mode: preset.mode, surface: preset.surface, accent: preset.accent }));
  };

  const chooseMode = (mode: ResolvedTheme) => {
    setDraft((d) => {
      const baseMode = isThemeId(d.base) ? getThemeDef(d.base).mode : mode;
      const nextBase: ThemeId = baseMode === mode ? d.base : mode === 'dark' ? 'dark' : 'light';
      const surfaceAllowed = SURFACE_TONES[mode].some((t) => t.hex.toUpperCase() === d.surface.toUpperCase());
      return { ...d, mode, base: nextBase, surface: surfaceAllowed ? d.surface : SURFACE_TONES[mode][0].hex };
    });
  };

  const resetToBase = () => {
    const preset = draftFromPreset(draft.base);
    setDraft((d) => ({ ...d, mode: preset.mode, surface: preset.surface, accent: preset.accent }));
  };

  const save = () => {
    const def = saveCustomTheme(draft, editId);
    pushToast(editing ? `Updated custom theme "${def.name}"` : `Saved custom theme "${def.name}" and applied it`, 'success');
    onClose();
  };

  const preset = getThemeDef(draft.base);
  const atLimit = !editing && customThemes.length >= 12;

  return (
    <Modal open={open} onClose={onClose} labelledBy="theme-studio-title" className="studio-panel">
      <div className="studio-head">
        <div className="studio-title-wrap">
          <span className="studio-icon" aria-hidden="true">
            <Palette size={19} />
          </span>
          <div>
            <h2 id="theme-studio-title" className="modal-title">
              {editing ? 'Edit custom theme' : 'Create a custom theme'}
            </h2>
            <p className="studio-sub">Start from a preset, choose a surface tone and accent — Pulse builds a complete palette for you.</p>
          </div>
        </div>
        <button type="button" className="icon-btn" aria-label="Close theme studio" onClick={onClose}>
          <X size={18} aria-hidden="true" />
        </button>
      </div>

      <div className="studio-body">
        <div className="studio-form">
          <label className="studio-field">
            <span className="studio-label">Theme name</span>
            <input
              className="input studio-input"
              type="text"
              maxLength={CUSTOM_NAME_MAX}
              value={draft.name}
              placeholder="e.g. Midnight Lagoon"
              onChange={(e) => setDraft((d) => ({ ...d, name: e.target.value }))}
              aria-label="Theme name"
            />
          </label>

          <div className="studio-group">
            <span className="studio-label">Start from preset</span>
            <div className="studio-presets" role="group" aria-label="Start from preset">
              {THEMES.map((t) => (
                <button
                  key={t.id}
                  type="button"
                  className={cx('studio-chip', draft.base === t.id && 'is-active')}
                  aria-pressed={draft.base === t.id}
                  title={t.name + ' — ' + t.tagline}
                  onClick={() => choosePreset(t.id)}
                >
                  <span className="studio-chip-dot" style={{ background: `linear-gradient(135deg, ${t.bg} 0 48%, ${t.accent} 48% 100%)` }} aria-hidden="true" />
                  {t.name}
                </button>
              ))}
            </div>
          </div>

          <div className="studio-row">
            <div className="studio-group">
              <span className="studio-label">Mode</span>
              <div className="studio-mode" role="group" aria-label="Theme mode">
                {(['dark', 'light'] as ResolvedTheme[]).map((m) => (
                  <button
                    key={m}
                    type="button"
                    className={cx('studio-mode-btn', draft.mode === m && 'is-active')}
                    aria-pressed={draft.mode === m}
                    onClick={() => chooseMode(m)}
                  >
                    {m === 'dark' ? 'Dark' : 'Light'}
                  </button>
                ))}
              </div>
            </div>
            <button type="button" className="link-btn studio-reset" onClick={resetToBase}>
              <RotateCcw size={13} aria-hidden="true" /> Reset to {preset.name}
            </button>
          </div>

          <div className="studio-group">
            <span className="studio-label">Surface tone</span>
            <div className="studio-swatches" role="group" aria-label="Surface tone">
              {SURFACE_TONES[draft.mode].map((s) => (
                <button
                  key={s.hex}
                  type="button"
                  className={cx('studio-swatch', draft.surface.toUpperCase() === s.hex && 'is-active')}
                  aria-pressed={draft.surface.toUpperCase() === s.hex}
                  aria-label={s.name}
                  title={s.name + ' ' + s.hex}
                  onClick={() => setDraft((d) => ({ ...d, surface: s.hex }))}
                >
                  <span className="studio-swatch-chip" style={{ background: s.hex }} aria-hidden="true" />
                  <span className="studio-swatch-name">{s.name}</span>
                </button>
              ))}
              <label className="studio-color-pick" title="Pick any surface colour">
                <input
                  type="color"
                  aria-label="Custom surface colour"
                  value={/^#[0-9A-Fa-f]{6}$/.test(draft.surface) ? draft.surface : '#101113'}
                  onChange={(e) => setDraft((d) => ({ ...d, surface: e.target.value.toUpperCase() }))}
                />
                <span>Any colour</span>
              </label>
            </div>
          </div>

          <div className="studio-group">
            <span className="studio-label">Accent colour</span>
            <div className="studio-swatches" role="group" aria-label="Accent colour">
              {ACCENT_SWATCHES.map((hex) => (
                <button
                  key={hex}
                  type="button"
                  className={cx('studio-accent', draft.accent.toUpperCase() === hex && 'is-active')}
                  aria-pressed={draft.accent.toUpperCase() === hex}
                  aria-label={'Accent ' + hex}
                  title={hex}
                  onClick={() => setDraft((d) => ({ ...d, accent: hex }))}
                >
                  <span style={{ background: hex }} aria-hidden="true" />
                </button>
              ))}
              <label className="studio-color-pick" title="Pick any accent colour">
                <input
                  type="color"
                  aria-label="Custom accent colour"
                  value={/^#[0-9A-Fa-f]{6}$/.test(draft.accent) ? draft.accent : '#FF780D'}
                  onChange={(e) => setDraft((d) => ({ ...d, accent: e.target.value.toUpperCase() }))}
                />
                <span>Any colour</span>
              </label>
            </div>
          </div>
        </div>

        <div className="studio-preview-wrap" aria-label="Live theme preview">
          <span className="studio-label">Live preview</span>
          <div
            className="studio-preview"
            style={{
              background: palette.bg,
              borderColor: palette.border,
              color: palette.text,
            }}
          >
            <div className="studio-preview-top" style={{ borderColor: palette.border }}>
              <span className="studio-preview-brand" style={{ color: palette.accent }}>
                <PulseMark size={22} />
                <span>Pulse</span>
              </span>
              <span className="studio-preview-pill" style={{ background: palette.panel2, borderColor: palette.border, color: palette.muted }}>
                {draft.mode === 'dark' ? 'Dark' : 'Light'}
              </span>
            </div>
            <div className="studio-preview-body">
              <div className="studio-preview-h" style={{ color: palette.text }}>
                Overview
              </div>
              <div className="studio-preview-sub" style={{ color: palette.muted }}>
                {draft.name.trim() || 'Your theme'}
              </div>
              <div className="studio-preview-card" style={{ background: palette.panel, borderColor: palette.border }}>
                <div className="studio-preview-stat">
                  <span style={{ color: palette.text }}>93,630</span>
                  <span style={{ color: palette.muted }}>Requests</span>
                </div>
                <div className="studio-preview-bars" aria-hidden="true">
                  {[38, 62, 48, 82, 56, 72].map((h, i) => (
                    <span key={i} style={{ height: h + '%', background: i === 3 ? palette.accent : palette.panel2, borderColor: palette.border }} />
                  ))}
                </div>
              </div>
              <div className="studio-preview-row">
                <span className="studio-preview-btn" style={{ background: palette.accent, color: palette.accentContrast }}>
                  Primary
                </span>
                <span className="studio-preview-ghost" style={{ borderColor: palette.border, color: palette.accentText }}>
                  Accent text
                </span>
              </div>
              <div className="studio-preview-alert" style={{ background: palette.panel2, borderColor: palette.border }}>
                <span className="studio-preview-dot" style={{ background: palette.accent }} aria-hidden="true" />
                <span style={{ color: palette.text }}>KV writes</span>
                <span style={{ color: palette.accentText }}>82%</span>
              </div>
            </div>
          </div>
          <p className="studio-hint">Contrast of text, muted helper copy and accent links is adjusted automatically for readability.</p>
        </div>
      </div>

      {atLimit && <p className="studio-limit">You have 12 custom themes saved. Delete one to create another.</p>}

      <div className="modal-actions studio-actions">
        <Button variant="secondary" onClick={onClose}>
          Cancel
        </Button>
        <Button variant="primary" icon={editing ? <Check size={16} aria-hidden="true" /> : <Save size={16} aria-hidden="true" />} disabled={atLimit || draft.name.trim().length === 0} onClick={save}>
          {editing ? 'Update theme' : 'Save & apply'}
        </Button>
      </div>
    </Modal>
  );
}
