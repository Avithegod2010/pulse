import { useMemo, useRef, useState } from 'react';
import { CalendarDays, Check, ChevronDown } from 'lucide-react';
import { useDismiss } from '../hooks/useDismiss';
import { useApp } from '../state/AppContext';
import { fmtDayFull, fmtRangeLabel } from '../lib/format';
import { cx } from './ui/Ui';

/** Date-range control bounded by the snapshot's UTC observation window. */
export function RangeMenu() {
  const { model, setRange } = useApp();
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  useDismiss(ref, open, () => setOpen(false));
  const { window: win, range } = model;

  const presets = useMemo(() => {
    const days = win.days;
    const n = days.length;
    const list: { label: string; sub: string; startDate: string; endDate: string }[] = [];
    if (n === 0) return list;
    list.push({ label: 'Full window', sub: fmtRangeLabel(days[0], days[n - 1]), startDate: days[0], endDate: days[n - 1] });
    if (n >= 3) {
      list.push({ label: 'Last 3 days', sub: fmtRangeLabel(days[n - 3], days[n - 1]), startDate: days[n - 3], endDate: days[n - 1] });
      list.push({ label: 'First 3 days', sub: fmtRangeLabel(days[0], days[2]), startDate: days[0], endDate: days[2] });
    }
    let peak = 0;
    model.totals.fullRequestsDaily.forEach((v, i) => {
      if (v > model.totals.fullRequestsDaily[peak]) peak = i;
    });
    list.push({ label: 'Peak day', sub: fmtDayFull(days[peak]), startDate: days[peak], endDate: days[peak] });
    return list;
  }, [win.days, model.totals.fullRequestsDaily]);

  return (
    <div className="menu-anchor range-anchor" ref={ref}>
      <button
        type="button"
        className={cx('range-btn', open && 'is-open')}
        aria-haspopup="dialog"
        aria-expanded={open}
        aria-label={`Date range: ${range.label}. Change date range`}
        onClick={() => setOpen((v) => !v)}
      >
        <CalendarDays size={18} aria-hidden="true" />
        <span className="range-btn-label">{range.label}</span>
        <ChevronDown size={17} aria-hidden="true" className="range-chev" />
      </button>
      {open && (
        <div className="popover range-popover" role="dialog" aria-label="Choose date range">
          <div className="popover-label" style={{ marginTop: 0 }}>
            Presets
          </div>
          <div className="range-presets">
            {presets.map((p) => {
              const active = p.startDate === range.startDate && p.endDate === range.endDate;
              return (
                <button
                  key={p.label}
                  type="button"
                  className={cx('range-preset', active && 'is-active')}
                  onClick={() => {
                    setRange({ startDate: p.startDate, endDate: p.endDate });
                    setOpen(false);
                  }}
                >
                  <span className="range-preset-text">
                    <span className="range-preset-label">{p.label}</span>
                    <span className="range-preset-sub">{p.sub}</span>
                  </span>
                  {active && <Check size={15} aria-hidden="true" />}
                </button>
              );
            })}
          </div>
          <div className="popover-label">Custom range (UTC days)</div>
          <div className="range-custom">
            <label className="range-field">
              <span>From</span>
              <select
                className="range-select"
                aria-label="Range start day"
                value={range.startDate}
                onChange={(e) => {
                  const v = e.target.value;
                  setRange(v > range.endDate ? { startDate: v, endDate: v } : { startDate: v, endDate: range.endDate });
                }}
              >
                {win.days.map((d) => (
                  <option key={d} value={d}>
                    {fmtDayFull(d)}
                  </option>
                ))}
              </select>
            </label>
            <label className="range-field">
              <span>To</span>
              <select
                className="range-select"
                aria-label="Range end day"
                value={range.endDate}
                onChange={(e) => {
                  const v = e.target.value;
                  setRange(v < range.startDate ? { startDate: v, endDate: v } : { startDate: range.startDate, endDate: v });
                }}
              >
                {win.days.map((d) => (
                  <option key={d} value={d}>
                    {fmtDayFull(d)}
                  </option>
                ))}
              </select>
            </label>
          </div>
          <p className="range-note">Days are UTC calendar days from the snapshot window. Times are shown in IST.</p>
        </div>
      )}
    </div>
  );
}
