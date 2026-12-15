import { useId, useRef, useState } from 'react';
import { useElementWidth } from '../../hooks/useMediaQuery';
import { monotonePath, niceMax } from '../../hooks/chart';
import { fmtCompact, fmtInt } from '../../lib/format';

/* ------------------------------- Sparkline -------------------------------- */

interface SparklineProps {
  values: number[];
  height?: number;
  tone?: 'accent' | 'muted' | 'danger';
  className?: string;
}

export function Sparkline({ values, height = 44, tone = 'accent', className = '' }: SparklineProps) {
  const ref = useRef<HTMLDivElement>(null);
  const width = useElementWidth(ref, 140);
  const gid = useId().replace(/:/g, '');
  const n = values.length;
  const padX = 4;
  const padY = 6;
  const innerW = Math.max(10, width - padX * 2);
  const innerH = Math.max(10, height - padY * 2);
  const maxValue = Math.max(...values, 0);
  const allZero = maxValue === 0;
  const max = allZero ? 1 : maxValue * 1.08;
  const xs = values.map((_, i) => (n <= 1 ? padX + innerW / 2 : padX + (i * innerW) / (n - 1)));
  const ys = values.map((v) => padY + innerH - (v / max) * innerH);
  const line = monotonePath(xs.map((x, i) => ({ x, y: ys[i] })));
  const area = n > 0 ? `${line} L ${xs[n - 1]} ${height - padY} L ${xs[0]} ${height - padY} Z` : '';
  const stroke = tone === 'muted' ? 'var(--faint)' : tone === 'danger' ? 'var(--danger)' : 'var(--chart-line)';

  return (
    <div ref={ref} className={`sparkline ${className}`} style={{ height }} aria-hidden="true">
      {n > 0 && (
        <svg width={width} height={height} viewBox={`0 0 ${width} ${height}`}>
          <defs>
            <linearGradient id={`spark-${gid}`} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" style={{ stopColor: allZero ? 'transparent' : 'var(--spark-fill-top)' }} />
              <stop offset="100%" style={{ stopColor: 'transparent' }} />
            </linearGradient>
          </defs>
          {!allZero && <path d={area} fill={`url(#spark-${gid})`} />}
          <path
            d={line}
            fill="none"
            stroke={allZero ? 'var(--faint)' : stroke}
            strokeWidth={2.2}
            strokeLinecap="round"
            strokeLinejoin="round"
            strokeDasharray={allZero ? '4 5' : undefined}
            opacity={allZero ? 0.7 : 1}
          />
        </svg>
      )}
    </div>
  );
}

/* --------------------------------- Donut ---------------------------------- */

interface DonutProps {
  active: number;
  idle: number;
  size?: number;
  thickness?: number;
  centerLabel?: string;
}

export function Donut({ active, idle, size = 196, thickness = 22, centerLabel = 'Workers' }: DonutProps) {
  const total = active + idle;
  const safeSize = Math.max(size, 40);
  const r = Math.max(1, (safeSize - thickness) / 2);
  const c = 2 * Math.PI * r;
  const activeLen = total > 0 ? (active / total) * c : 0;
  void size;
  const gap = total > 0 && active > 0 && idle > 0 ? 2.5 : 0;
  return (
    <div className="donut" style={{ width: size, height: size }} role="img" aria-label={`${total} ${centerLabel}: ${active} active, ${idle} idle`}>
      <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} aria-hidden="true">
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="var(--track)" strokeWidth={thickness} />
        {active > 0 && (
          <circle
            cx={size / 2}
            cy={size / 2}
            r={r}
            fill="none"
            stroke="var(--chart-line)"
            strokeWidth={thickness}
            strokeLinecap="round"
            strokeDasharray={`${Math.max(0, activeLen - gap)} ${c}`}
            transform={`rotate(-90 ${size / 2} ${size / 2})`}
          />
        )}
      </svg>
      <div className="donut-center">
        <div className="donut-value">{total}</div>
        <div className="donut-label">{centerLabel}</div>
      </div>
    </div>
  );
}

/* ------------------------------- Bar chart -------------------------------- */

export interface BarDatum {
  key: string;
  label: string;
  value: number;
  tooltipLabel?: string;
}

interface BarChartProps {
  data: BarDatum[];
  height?: number;
  formatValue?: (n: number) => string;
  ariaLabel: string;
  tone?: 'accent' | 'warning';
  highlightLast?: boolean;
  showYAxis?: boolean;
  unit?: string;
}

export function BarChart({
  data,
  height = 190,
  formatValue = fmtCompact,
  ariaLabel,
  tone = 'accent',
  highlightLast = true,
  showYAxis = true,
  unit = '',
}: BarChartProps) {
  const ref = useRef<HTMLDivElement>(null);
  const width = useElementWidth(ref, 300);
  const [hover, setHover] = useState<number | null>(null);
  const padL = showYAxis ? 38 : 6;
  const padR = 6;
  const padT = 18;
  const padB = 24;
  const innerW = Math.max(40, width - padL - padR);
  const innerH = Math.max(30, height - padT - padB);
  const baseY = padT + innerH;
  const n = data.length;
  const maxValue = Math.max(...data.map((d) => d.value), 0);
  const { max, ticks } = niceMax(maxValue, 4);
  const band = n > 0 ? innerW / n : innerW;
  const barW = Math.min(26, Math.max(6, band * 0.58));
  const hoverDatum = hover != null ? data[hover] : null;
  const hoverLeft = hover != null ? Math.min(Math.max(padL + band * hover + band / 2, 60), width - 60) : 0;

  return (
    <div ref={ref} className="chart bar-chart" role="img" aria-label={ariaLabel}>
      <svg width={width} height={height} viewBox={`0 0 ${width} ${height}`} aria-hidden="true" onPointerLeave={() => setHover(null)}>
        {showYAxis &&
          ticks.map((t) => {
            const y = padT + innerH - (t / max) * innerH;
            return (
              <g key={t}>
                <line x1={padL} x2={width - padR} y1={y} y2={y} stroke="var(--chart-grid)" strokeWidth={1} />
                <text x={padL - 8} y={y + 4} textAnchor="end" className="chart-tick" fontSize={11.5}>
                  {formatValue(t)}
                </text>
              </g>
            );
          })}
        {data.map((d, i) => {
          const h = maxValue === 0 ? 0 : Math.max(d.value > 0 ? 2 : 0, (d.value / max) * innerH);
          const x = padL + band * i + (band - barW) / 2;
          const y = baseY - h;
          const isLast = i === n - 1;
          const emphasize = highlightLast ? isLast : false;
          const dim = hover != null && hover !== i;
          return (
            <g key={d.key} opacity={dim ? 0.55 : 1} onPointerEnter={() => setHover(i)} onPointerDown={() => setHover(i)}>
              {/* generous hit area */}
              <rect x={padL + band * i} y={padT} width={band} height={innerH} fill="transparent" />
              {h > 0 && (
                <rect
                  x={x}
                  y={y}
                  width={barW}
                  height={h}
                  rx={Math.min(4, barW / 2)}
                  fill={tone === 'warning' ? (emphasize ? 'var(--warning)' : 'var(--warning-bar)') : emphasize ? 'var(--accent)' : 'var(--accent-bar)'}
                />
              )}
              <text x={padL + band * i + band / 2} y={height - 6} textAnchor="middle" className="chart-x-label" fontSize={11.5}>
                {d.label}
              </text>
            </g>
          );
        })}
        <line x1={padL} x2={width - padR} y1={baseY} y2={baseY} stroke="var(--chart-grid)" strokeWidth={1} />
      </svg>
      {hoverDatum && (
        <div className="chart-tip chart-tip-sm" style={{ left: hoverLeft, top: 2 }}>
          <div className="chart-tip-day">{hoverDatum.tooltipLabel ?? hoverDatum.label}</div>
          <div className="chart-tip-value">
            {fmtInt(hoverDatum.value)} {unit}
          </div>
        </div>
      )}
      <table className="sr-only">
        <caption>{ariaLabel}</caption>
        <tbody>
          {data.map((d) => (
            <tr key={d.key}>
              <th scope="row">{d.tooltipLabel ?? d.label}</th>
              <td>{fmtInt(d.value)} {unit}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

/* --------------------------- Incident timeline ---------------------------- */

export interface TimelineDatum {
  key: string;
  axisLabel: string;
  tooltipLabel: string;
  value: number;
}

interface TimelineChartProps {
  data: TimelineDatum[];
  height?: number;
  ariaLabel: string;
  unit?: string;
}

export function TimelineChart({ data, height = 214, ariaLabel, unit = 'errors' }: TimelineChartProps) {
  const ref = useRef<HTMLDivElement>(null);
  const width = useElementWidth(ref, 620);
  const [hover, setHover] = useState<number | null>(null);
  const padL = 34;
  const padR = 10;
  const padT = 12;
  const padB = 26;
  const innerW = Math.max(60, width - padL - padR);
  const innerH = Math.max(40, height - padT - padB);
  const baseY = padT + innerH;
  const n = data.length;
  const maxValue = Math.max(...data.map((d) => d.value), 0);
  const { max, ticks } = niceMax(maxValue, 5);
  const band = n > 0 ? innerW / n : innerW;
  const barW = Math.max(1.5, Math.min(6, band * 0.6));
  const labelEvery = Math.max(1, Math.ceil(n / 7));
  const hoverDatum = hover != null ? data[hover] : null;
  const hoverLeft = hover != null ? Math.min(Math.max(padL + band * hover + band / 2, 70), width - 70) : 0;

  return (
    <div ref={ref} className="chart timeline-chart" role="img" aria-label={ariaLabel}>
      <svg
        width={width}
        height={height}
        viewBox={`0 0 ${width} ${height}`}
        aria-hidden="true"
        onPointerMove={(e) => {
          const rect = e.currentTarget.getBoundingClientRect();
          const px = ((e.clientX - rect.left) / (rect.width || 1)) * width - padL;
          const idx = Math.floor(px / band);
          setHover(idx >= 0 && idx < n ? idx : null);
        }}
        onPointerDown={(e) => {
          const rect = e.currentTarget.getBoundingClientRect();
          const px = ((e.clientX - rect.left) / (rect.width || 1)) * width - padL;
          const idx = Math.floor(px / band);
          setHover(idx >= 0 && idx < n ? idx : null);
        }}
        onPointerLeave={() => setHover(null)}
      >
        {ticks.map((t) => {
          const y = padT + innerH - (t / max) * innerH;
          return (
            <g key={t}>
              <line x1={padL} x2={width - padR} y1={y} y2={y} stroke="var(--chart-grid)" strokeWidth={1} />
              <text x={padL - 8} y={y + 4} textAnchor="end" className="chart-tick" fontSize={11.5}>
                {Math.round(t)}
              </text>
            </g>
          );
        })}
        {data.map((d, i) => {
          const h = maxValue === 0 ? 0 : (d.value / max) * innerH;
          const x = padL + band * i + (band - barW) / 2;
          const isHover = hover === i;
          return (
            <rect
              key={d.key}
              x={x}
              y={baseY - Math.max(h, d.value > 0 ? 1.5 : 0)}
              width={barW}
              height={Math.max(h, d.value > 0 ? 1.5 : 0)}
              fill={isHover ? 'var(--danger-strong, var(--danger))' : 'var(--danger-bar)'}
              opacity={isHover ? 1 : 0.9}
            />
          );
        })}
        {data.map((d, i) =>
          i % labelEvery === 0 ? (
            <text key={d.key + '-x'} x={padL + band * i + band / 2} y={height - 6} textAnchor="middle" className="chart-x-label" fontSize={11.5}>
              {d.axisLabel}
            </text>
          ) : null,
        )}
        <line x1={padL} x2={width - padR} y1={baseY} y2={baseY} stroke="var(--chart-grid)" strokeWidth={1} />
      </svg>
      {hoverDatum && (
        <div className="chart-tip chart-tip-sm" style={{ left: hoverLeft, top: 0 }}>
          <div className="chart-tip-day">{hoverDatum.tooltipLabel}</div>
          <div className="chart-tip-value">
            {hoverDatum.value} {unit}
          </div>
        </div>
      )}
    </div>
  );
}
