import { useRef, useState } from 'react';
import { Check, Download, Monitor, Pencil, Plus, Trash2, Upload } from 'lucide-react';
import { useApp } from '../state/AppContext';
import { THEMES, getThemeDef } from '../lib/themes';
import type { ThemePref } from '../lib/types';
import { cx } from './ui/Ui';
import { ConfirmDialog } from './ui/Modal';
import { ThemeStudio } from './ThemeStudio';
import {
  MAX_CUSTOM_THEMES,
  buildCustomPalette,
  exportThemeFile,
  parseThemeFile,
  type CustomThemeDef,
} from '../lib/customThemes';
import { downloadTextFile } from '../hooks/download';
import { slugify } from '../lib/format';

function PreviewArt({ bg, panel, accent, text, muted, border }: { bg: string; panel: string; accent: string; text: string; muted: string; border: string }) {
  return (
    <span className="theme-preview" style={{ background: bg, borderColor: border }} aria-hidden="true">
      <span className="theme-pv-side" style={{ background: panel, borderColor: border }}>
        <span className="theme-pv-side-dot" style={{ background: accent }} />
        <span className="theme-pv-side-dot is-dim" style={{ background: muted }} />
        <span className="theme-pv-side-dot is-dim" style={{ background: muted }} />
      </span>
      <span className="theme-pv-main">
        <span className="theme-pv-bar" style={{ background: accent }} />
        <span className="theme-pv-card" style={{ background: panel, borderColor: border }}>
          <span className="theme-pv-line" style={{ background: text }} />
          <span className="theme-pv-line is-short" style={{ background: muted }} />
        </span>
        <span className="theme-pv-card is-row" style={{ background: panel, borderColor: border }}>
          <span className="theme-pv-dot" style={{ background: accent }} />
          <span className="theme-pv-line is-short" style={{ background: muted }} />
        </span>
      </span>
    </span>
  );
}

/**
 * Theme picker used in Settings (full preview cards + custom theme studio) and
 * in compact places (profile menu popover, phone menu sheet). Every preset is
 * a complete palette; custom themes are saved locally and can be exported or
 * imported as JSON files.
 */
export function ThemePicker({ compact = false }: { compact?: boolean }) {
  const { themePref, setThemePref, customThemes, saveCustomTheme, deleteCustomTheme, pushToast } = useApp();
  const [studioOpen, setStudioOpen] = useState(false);
  const [editId, setEditId] = useState<string | null>(null);
  const [deleteId, setDeleteId] = useState<string | null>(null);
  const importRef = useRef<HTMLInputElement>(null);

  const choose = (pref: ThemePref) => setThemePref(pref);

  const openCreate = () => {
    setEditId(null);
    setStudioOpen(true);
  };

  const handleImport = async (file: File | null | undefined) => {
    if (!file) return;
    try {
      if (file.size > 32 * 1024) throw new Error('Theme file is larger than 32 KB.');
      const raw: unknown = JSON.parse(await file.text());
      const parsed = parseThemeFile(raw);
      if (!parsed.ok || !parsed.draft) {
        pushToast(parsed.error ?? 'Theme file could not be read', 'error');
        return;
      }
      if (customThemes.length >= MAX_CUSTOM_THEMES) {
        pushToast(`Custom theme limit reached (${MAX_CUSTOM_THEMES}). Delete one first.`, 'warning');
        return;
      }
      const def = saveCustomTheme(parsed.draft, null);
      pushToast(`Imported theme "${def.name}" and applied it`, 'success');
    } catch (err) {
      pushToast(err instanceof Error ? err.message : 'Theme file is not valid JSON', 'error');
    } finally {
      if (importRef.current) importRef.current.value = '';
    }
  };

  const exportCustom = (def: CustomThemeDef) => {
    const name = (slugify(def.name) || 'pulse') + '-theme.json';
    downloadTextFile(name, exportThemeFile(def), 'application/json');
    pushToast(`Exported ${name}`, 'success');
  };

  const confirmDelete = () => {
    if (!deleteId) return;
    const target = customThemes.find((t) => t.id === deleteId);
    deleteCustomTheme(deleteId);
    setDeleteId(null);
    pushToast(`Deleted custom theme "${target?.name ?? 'theme'}"`, 'info');
  };

  if (compact) {
    const previews = customThemes.map((def) => ({ def, pal: buildCustomPalette(def) }));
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
        {previews.map(({ def, pal }) => {
          const selected = themePref === `custom:${def.id}`;
          return (
            <button
              key={def.id}
              type="button"
              className={cx('theme-swatch-btn', selected && 'is-active')}
              aria-pressed={selected}
              aria-label={`${def.name} custom theme (${def.mode})`}
              title={`${def.name} — custom theme based on ${getThemeDef(def.base).name}`}
              onClick={() => choose(`custom:${def.id}`)}
            >
              <span
                className="theme-swatch"
                style={{
                  background: `linear-gradient(135deg, ${pal.bg} 0 46%, ${pal.accent} 46% 100%)`,
                  borderColor: def.mode === 'dark' ? pal.border : 'rgba(0, 0, 0, 0.16)',
                }}
                aria-hidden="true"
              >
                {selected && <Check size={13} />}
              </span>
              <span className="theme-swatch-name">{def.name}</span>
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
    <>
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
            <span className="theme-preview-system-icon">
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
              <PreviewArt bg={t.bg} panel={t.panel} accent={t.accent} text={t.text} muted={t.muted} border={t.border} />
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

      <div className="theme-custom-section">
        <div className="theme-custom-head">
          <div className="theme-custom-heading">
            <span className="theme-custom-title">Your custom themes</span>
            <span className="theme-custom-sub">
              {customThemes.length}/{MAX_CUSTOM_THEMES} saved in this browser · pick a preset, surface tone and accent
            </span>
          </div>
          <div className="theme-custom-actions">
            <button type="button" className="btn btn-secondary btn-sm" onClick={openCreate} disabled={customThemes.length >= MAX_CUSTOM_THEMES}>
              <Plus size={15} aria-hidden="true" />
              <span className="btn-label">New theme</span>
            </button>
            <button type="button" className="btn btn-secondary btn-sm" onClick={() => importRef.current?.click()}>
              <Upload size={15} aria-hidden="true" />
              <span className="btn-label">Import JSON</span>
            </button>
            <input
              ref={importRef}
              type="file"
              accept=".json,application/json"
              className="sr-only"
              aria-label="Import custom theme JSON"
              onChange={(e) => void handleImport(e.target.files?.[0])}
            />
          </div>
        </div>

        {customThemes.length > 0 && (
          <div className="theme-custom-grid">
            {customThemes.map((def) => {
              const pal = buildCustomPalette(def);
              const selected = themePref === `custom:${def.id}`;
              return (
                <div key={def.id} className={cx('theme-custom-card', selected && 'is-active')}>
                  <button
                    type="button"
                    className="theme-card-main"
                    aria-pressed={selected}
                    onClick={() => choose(`custom:${def.id}`)}
                  >
                    <PreviewArt bg={pal.bg} panel={pal.panel} accent={pal.accent} text={pal.text} muted={pal.muted} border={pal.border} />
                    <span className="theme-card-text">
                      <span className="theme-card-name">{def.name}</span>
                      <span className="theme-card-sub">
                        {getThemeDef(def.base).name} base · {def.mode === 'dark' ? 'dark' : 'light'} · custom
                      </span>
                    </span>
                    <span className="theme-card-mode">{def.mode === 'dark' ? 'Dark' : 'Light'}</span>
                    {selected && (
                      <span className="theme-check" aria-hidden="true">
                        <Check size={13} />
                      </span>
                    )}
                  </button>
                  <div className="theme-card-tools">
                    <button
                      type="button"
                      className="theme-tool"
                      aria-label={`Edit ${def.name}`}
                      title="Edit theme"
                      onClick={() => {
                        setEditId(def.id);
                        setStudioOpen(true);
                      }}
                    >
                      <Pencil size={14} aria-hidden="true" />
                    </button>
                    <button type="button" className="theme-tool" aria-label={`Export ${def.name}`} title="Export theme JSON" onClick={() => exportCustom(def)}>
                      <Download size={14} aria-hidden="true" />
                    </button>
                    <button type="button" className="theme-tool is-danger" aria-label={`Delete ${def.name}`} title="Delete theme" onClick={() => setDeleteId(def.id)}>
                      <Trash2 size={14} aria-hidden="true" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
        {customThemes.length === 0 && (
          <button type="button" className="theme-custom-empty" onClick={openCreate}>
            <span className="theme-custom-empty-icon" aria-hidden="true">
              <Plus size={18} />
            </span>
            <span>
              <strong>Create your first custom theme</strong>
              <span>Choose a preset, a surface tone and any accent colour. Saved locally; export or import as JSON to share.</span>
            </span>
          </button>
        )}
      </div>

      <ThemeStudio open={studioOpen} editId={editId} onClose={() => setStudioOpen(false)} />
      <ConfirmDialog
        open={Boolean(deleteId)}
        title="Delete this custom theme?"
        description="It will be removed from this browser. If it is active, Pulse switches back to Midnight. This cannot be undone."
        confirmLabel="Delete theme"
        tone="danger"
        onCancel={() => setDeleteId(null)}
        onConfirm={confirmDelete}
      />
    </>
  );
}
