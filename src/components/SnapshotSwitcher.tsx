import { useRef, useState } from 'react';
import { ArrowRight, Check, ChevronDown, Database, HardDrive } from 'lucide-react';
import { useApp } from '../state/AppContext';
import { useDismiss } from '../hooks/useDismiss';
import { navigate } from '../router';
import { cx } from './ui/Ui';
import { fmtIstShort, fmtRangeLabel, utcDateOf } from '../lib/format';

/**
 * Header data-source switcher. Appears once at least one snapshot is saved:
 * lists the built-in demo and the snapshot library as a captured-at timeline so
 * any saved snapshot can be activated in one tap from any screen.
 */
export function SnapshotSwitcher({ compact = false }: { compact?: boolean }) {
  const { snapshots, activeSnapshotId, activateSnapshot, resetToDemo } = useApp();
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  useDismiss(ref, open, () => setOpen(false));

  if (snapshots.length === 0) return null;

  const active = snapshots.find((s) => s.id === activeSnapshotId) ?? null;
  const label = active ? active.name : 'Demo data';
  const ordered = [...snapshots].sort((a, b) => Date.parse(b.importedAt) - Date.parse(a.importedAt));

  const go = (href: string) => {
    setOpen(false);
    navigate(href);
  };

  return (
    <div className={cx('popover-anchor snapshot-anchor', compact && 'is-compact')} ref={ref}>
      <button
        type="button"
        className="snapshot-switch-btn"
        aria-expanded={open}
        aria-haspopup="dialog"
        aria-label={`Data source: ${label}. Switch snapshot`}
        title={`Data source: ${label} — switch snapshot`}
        onClick={() => setOpen((v) => !v)}
      >
        <Database size={15} aria-hidden="true" />
        <span className="snapshot-switch-label">{label}</span>
        <ChevronDown size={14} aria-hidden="true" className="snapshot-switch-chev" />
      </button>
      {open && (
        <div className="popover snapshot-popover" role="dialog" aria-label="Switch data source">
          <div className="snapshot-pop-head">
            <div>
              <div className="popover-title">Data source</div>
              <div className="popover-sub">Captured snapshots stay in this browser</div>
            </div>
            <span className="count-pill">{snapshots.length}</span>
          </div>
          <div className="snapshot-timeline">
            <button
              type="button"
              className={cx('snapshot-timeline-item', !activeSnapshotId && 'is-active')}
              aria-pressed={!activeSnapshotId}
              onClick={() => {
                if (activeSnapshotId) resetToDemo();
                setOpen(false);
              }}
            >
              <span className="snapshot-timeline-dot" aria-hidden="true">
                <HardDrive size={12} />
              </span>
              <span className="snapshot-timeline-text">
                <span className="snapshot-timeline-name">Demo data</span>
                <span className="snapshot-timeline-sub">Built-in synthetic · offline</span>
              </span>
              {!activeSnapshotId && <Check size={15} aria-hidden="true" className="snapshot-timeline-check" />}
            </button>
            {ordered.map((s) => {
              const selected = s.id === activeSnapshotId;
              return (
                <button
                  key={s.id}
                  type="button"
                  className={cx('snapshot-timeline-item', selected && 'is-active')}
                  aria-pressed={selected}
                  onClick={() => {
                    if (!selected) activateSnapshot(s.id);
                    setOpen(false);
                  }}
                >
                  <span className="snapshot-timeline-dot" aria-hidden="true" />
                  <span className="snapshot-timeline-text">
                    <span className="snapshot-timeline-name">{s.name}</span>
                    <span className="snapshot-timeline-sub">
                      {fmtRangeLabel(utcDateOf(s.snapshot.start), utcDateOf(s.snapshot.end))} · captured {fmtIstShort(s.importedAt)} IST
                    </span>
                  </span>
                  {selected && <Check size={15} aria-hidden="true" className="snapshot-timeline-check" />}
                </button>
              );
            })}
          </div>
          <button type="button" className="popover-link snapshot-manage-link" onClick={() => go('#/connections')}>
            Manage snapshots &amp; import
            <ArrowRight size={14} aria-hidden="true" />
          </button>
        </div>
      )}
    </div>
  );
}
