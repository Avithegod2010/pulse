import { useEffect, useId, useMemo, useRef, useState } from 'react';
import { Rocket } from 'lucide-react';
import { useElementWidth } from '../../hooks/useMediaQuery';
import { monotonePath, nearestIndex, niceMax } from '../../hooks/chart';
import { fmtCompact, fmtInt } from '../../lib/format';

export interface AreaChartPoint {
  key: string;
  label: string;
  value: number;
  errors?: number;
  note?: string | null;
}

interface AreaChartProps {
  points: AreaChartPoint[];
  height?: number;
  unit?: string;
  unitPlural?: string;
  valueFormatter?: (n: number) => string;
  ariaLabel: string;
  compact?: boolean;
  emptyMessage?: string;
  /** Whether the peak day is highlighted before any hover, focus or tap. */
  defaultActive?: 'peak' | 'none';
  /** Key of a pinned / selected day (e.g. from a parent detail panel). */
  selectedKey?: string | null;
  /** Called when the user taps or clicks a day (or presses Enter on a focused point). */
  onSelect?: (key: string) => void;
}

export function AreaChart({
  points,
  height = 240,
  unitPlural = 'requests',
  valueFormatter = fmtCompact,
  ariaLabel,
  compact = false,
  emptyMessage = 'No activity in this range',
  defaultActive = 'peak',
  selectedKey = null,
  onSelect,
}: AreaChartProps) {
  const wrapRef = useRef<HTMLDivElement>(null);
  const width = useElementWidth(wrapRef, 620);
  const gid = useId().replace(/:/g, '');
  const [active, setActive] = useState<number | null>(defaultActive === 'peak' ? 0 : null);
  const n = points.length;

  // Default the active day to the peak; keep it valid when the range changes.
  const peakIndex = useMemo(() => {
    let best = 0;
    points.forEach((p, i) => {
      if (p.value > points[best].value) best = i;
    });
    return best;
  }, [points]);

  useEffect(() => {
    setActive((prev) => (prev != null && prev >= n ? Math.max(0, n - 1) : prev));
  }, [n]);

  useEffect(() => {
    setActive(defaultActive === 'peak' ? peakIndex : null);
  }, [peakIndex, defaultActive]);

  const compactMode = compact || width < 420;
  const padL = compactMode ? 30 : 44;
  const padR = compactMode ? 12 : 16;
  const padT = 30;
  const padB = 28;
  const innerW = Math.max(40, width - padL - padR);
  const innerH = Math.max(40, height - padT - padB);
  const baseY = padT + innerH;

  const maxValue = Math.max(...points.map((p) => p.value), 0);
  const { max, ticks } = niceMax(maxValue, 4);
  const allZero = maxValue === 0;

  const inset = n > 1 && !compactMode ? 14 : n > 1 ? 8 : 0;
  const xs = points.map((_, i) => (n === 1 ? padL + innerW / 2 : padL + inset + (i * (innerW - inset * 2)) / (n - 1)));
  const ys = points.map((p) => padT + innerH - (p.value / max) * innerH);

  const linePath = useMemo(() => monotonePath(xs.map((x, i) => ({ x, y: ys[i] }))), [xs, ys]);
  const areaPath = n > 0 ? `${linePath} L ${xs[n - 1]} ${baseY} L ${xs[0]} ${baseY} Z` : '';

  const activeSafe: number | null = active != null && active >= 0 && active < n ? active : null;
  const activePoint = activeSafe != null ? points[activeSafe] : null;
  const activeX = activeSafe != null ? xs[activeSafe] : padL;
  const activeY = activeSafe != null ? ys[activeSafe] : baseY;
  const tooltipHalf = 92;
  const placeRight = activeX + tooltipHalf + 6 <= width - tooltipHalf;
  const tooltipLeft = Math.min(Math.max(activeX + (placeRight ? tooltipHalf + 20 : -tooltipHalf - 20), tooltipHalf + 4), Math.max(tooltipHalf + 4, width - tooltipHalf - 4));

  const pickFromClientX = (clientX: number, rect: DOMRect): number => {
    const px = ((clientX - rect.left) / (rect.width || 1)) * width;
    const idx = nearestIndex(xs, px);
    setActive(idx);
    return idx;
  };

  const selectFromClientX = (clientX: number, rect: DOMRect) => {
    const idx = pickFromClientX(clientX, rect);
    const point = points[idx];
    if (point && onSelect) onSelect(point.key);
  };

  const onKeyDown = (e: React.KeyboardEvent) => {
    if (n === 0) return;
    const cur = activeSafe ?? peakIndex;
    if (e.key === 'ArrowRight') {
      e.preventDefault();
      setActive(Math.min(n - 1, cur + 1));
    } else if (e.key === 'ArrowLeft') {
      e.preventDefault();
      setActive(Math.max(0, cur - 1));
    } else if (e.key === 'Home') {
      e.preventDefault();
      setActive(0);
    } else if (e.key === 'End') {
      e.preventDefault();
      setActive(n - 1);
    } else if (e.key === 'Enter' || e.key === ' ') {
      if (onSelect && activePoint) {
        e.preventDefault();
        onSelect(activePoint.key);
      }
    }
  };

  if (n === 0) {
    return <div className="chart-empty">{emptyMessage}</div>;
  }

  const unitWord = unitPlural;
  const description = activePoint
    ? `${ariaLabel}. ${activePoint.label}: ${fmtInt(activePoint.value)} ${unitWord}${activePoint.errors != null ? `, ${activePoint.errors} errors` : ''}${activePoint.note ? ', ' + activePoint.note : ''}. Use left and right arrow keys to change the day${onSelect ? ' and press Enter to pin it' : ''}.`
    : `${ariaLabel}. ${n} days, ${fmtInt(points.reduce((acc, p) => acc + p.value, 0))} ${unitWord} in total, peak ${fmtInt(maxValue)} on ${points[peakIndex].label}. Hover, focus or use arrow keys to inspect a day.`;

  return (
    <div className="chart" ref={wrapRef}>
      <div
        className="chart-focus"
        role="img"
        aria-label={description}
        tabIndex={0}
        onKeyDown={onKeyDown}
      >
        <svg
          width={width}
          height={height}
          viewBox={`0 0 ${width} ${height}`}
          aria-hidden="true"
          onPointerMove={(e) => pickFromClientX(e.clientX, e.currentTarget.getBoundingClientRect())}
          onPointerDown={(e) => selectFromClientX(e.clientX, e.currentTarget.getBoundingClientRect())}
        >
          <defs>
            <linearGradient id={`area-${gid}`} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" style={{ stopColor: 'var(--chart-fill-top)' }} />
              <stop offset="100%" style={{ stopColor: 'var(--chart-fill-bottom)' }} />
            </linearGradient>
          </defs>

          {/* horizontal grid + y labels */}
          {ticks.map((t) => {
            const y = padT + innerH - (t / max) * innerH;
            return (
              <g key={t}>
                <line x1={padL} x2={width - padR} y1={y} y2={y} stroke="var(--chart-grid)" strokeWidth={1} />
                <text x={padL - 8} y={y + 4} textAnchor="end" className="chart-tick" fontSize={compactMode ? 11 : 12.5}>
                  {fmtCompact(t)}
                </text>
              </g>
            );
          })}
          <line x1={padL} x2={width - padR} y1={baseY} y2={baseY} stroke="var(--chart-grid)" strokeWidth={1} />

          {/* area + line */}
          {!allZero && <path d={areaPath} fill={`url(#area-${gid})`} />}
          <path
            d={linePath}
            fill="none"
            stroke={allZero ? 'var(--faint)' : 'var(--chart-line)'}
            strokeWidth={allZero ? 2 : 3}
            strokeLinecap="round"
            strokeLinejoin="round"
            strokeDasharray={allZero ? '5 6' : undefined}
          />

          {/* crosshair for the active point */}
          {!allZero && activeSafe != null && (
            <line
              x1={activeX}
              x2={activeX}
              y1={activeY + 8}
              y2={baseY}
              stroke="var(--chart-crosshair)"
              strokeWidth={1.2}
              strokeDasharray="3 4"
            />
          )}

          {/* points + value labels */}
          {points.map((p, i) => {
            const x = xs[i];
            const y = ys[i];
            const isActive = activeSafe != null && i === activeSafe;
            const isSelected = selectedKey != null && selectedKey === p.key;
            const labelX = Math.min(Math.max(x, padL + 16), width - padR - 16);
            return (
              <g key={p.key} className={isSelected ? 'chart-point is-selected' : 'chart-point'}>
                <circle
                  cx={x}
                  cy={y}
                  r={isSelected ? 6 : isActive ? 5.5 : 4.2}
                  fill="var(--panel)"
                  stroke="var(--chart-line)"
                  strokeWidth={isSelected ? 3.6 : isActive ? 3 : 2.4}
                />
                {isSelected && !allZero && <circle cx={x} cy={y} r={12} fill="var(--accent)" opacity={0.2} stroke="var(--accent)" strokeWidth={1.2} />}
                {isActive && !isSelected && !allZero && <circle cx={x} cy={y} r={10} fill="var(--accent)" opacity={0.16} />}
                {!compactMode && (
                  <text x={labelX} y={Math.max(14, y - 12)} textAnchor="middle" className="chart-point-label" fontSize={12.5}>
                    {valueFormatter(p.value)}
                  </text>
                )}
                <text
                  x={x}
                  y={height - 7}
                  textAnchor="middle"
                  className={`chart-x-label${isActive ? ' is-active' : ''}`}
                  fontSize={compactMode ? 11 : 12.5}
                >
                  {p.label}
                </text>
              </g>
            );
          })}

          {allZero && (
            <text x={padL + innerW / 2} y={padT + innerH / 2} textAnchor="middle" className="chart-empty-inline" fontSize={13}>
              {emptyMessage}
            </text>
          )}
        </svg>
      </div>

      {activePoint && (
        <div className={`chart-tip${!allZero && placeRight ? ' is-right' : ''}`} style={{ left: tooltipLeft, top: Math.max(4, activeY - 14) }} role="presentation">
          <div className="chart-tip-day">{activePoint.label}</div>
          <div className="chart-tip-value">
            {fmtInt(activePoint.value)} {unitWord}
          </div>
          {activePoint.errors != null && activePoint.errors > 0 && (
            <div className="chart-tip-err">
              {fmtInt(activePoint.errors)} {activePoint.errors === 1 ? 'error' : 'errors'}
            </div>
          )}
          {activePoint.note && (
            <div className="chart-tip-note">
              <Rocket size={14} aria-hidden="true" />
              <span>{activePoint.note}</span>
            </div>
          )}
        </div>
      )}

      <table className="sr-only">
        <caption>{ariaLabel}</caption>
        <thead>
          <tr>
            <th scope="col">Day</th>
            <th scope="col">{unitPlural}</th>
            <th scope="col">Errors</th>
          </tr>
        </thead>
        <tbody>
          {points.map((p) => (
            <tr key={p.key}>
              <th scope="row">{p.label}</th>
              <td>{fmtInt(p.value)}</td>
              <td>{p.errors ?? 0}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
