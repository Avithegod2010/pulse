/* Pure geometry helpers for the custom SVG charts. */

export interface Pt {
  x: number;
  y: number;
}

/** Round a maximum up to a "nice" axis bound. */
export function niceMax(maxValue: number, tickCount = 4): { max: number; ticks: number[] } {
  if (!Number.isFinite(maxValue) || maxValue <= 0) {
    return { max: tickCount, ticks: Array.from({ length: tickCount + 1 }, (_, i) => i) };
  }
  const rough = maxValue / tickCount;
  const pow = Math.pow(10, Math.floor(Math.log10(rough)));
  const candidates = [1, 2, 2.5, 5, 10].map((m) => m * pow);
  const step = candidates.find((c) => c >= rough) ?? 10 * pow;
  const max = step * tickCount;
  const ticks = Array.from({ length: tickCount + 1 }, (_, i) => i * step);
  return { max, ticks };
}

/** Monotone cubic interpolation (Fritsch–Carlson) for smooth, non-overshooting curves. */
export function monotonePath(points: Pt[]): string {
  const n = points.length;
  if (n === 0) return '';
  if (n === 1) return `M ${points[0].x} ${points[0].y}`;
  if (n === 2) return `M ${points[0].x} ${points[0].y} L ${points[1].x} ${points[1].y}`;

  const dx: number[] = [];
  const dy: number[] = [];
  const slope: number[] = [];
  for (let i = 0; i < n - 1; i++) {
    dx.push(points[i + 1].x - points[i].x);
    dy.push(points[i + 1].y - points[i].y);
    slope.push(dy[i] / (dx[i] || 1));
  }
  const tangent: number[] = new Array(n).fill(0);
  tangent[0] = slope[0];
  tangent[n - 1] = slope[n - 2];
  for (let i = 1; i < n - 1; i++) {
    if (slope[i - 1] * slope[i] <= 0) {
      tangent[i] = 0;
    } else {
      const w1 = 2 * dx[i] + dx[i - 1];
      const w2 = dx[i] + 2 * dx[i - 1];
      tangent[i] = (w1 + w2) / (w1 / slope[i - 1] + w2 / slope[i]);
    }
  }
  let d = `M ${round(points[0].x)} ${round(points[0].y)}`;
  for (let i = 0; i < n - 1; i++) {
    const x1 = points[i].x;
    const y1 = points[i].y;
    const x2 = points[i + 1].x;
    const y2 = points[i + 1].y;
    const h = dx[i] / 3;
    const c1x = x1 + h;
    const c1y = y1 + tangent[i] * h;
    const c2x = x2 - h;
    const c2y = y2 - tangent[i + 1] * h;
    d += ` C ${round(c1x)} ${round(c1y)}, ${round(c2x)} ${round(c2y)}, ${round(x2)} ${round(y2)}`;
  }
  return d;
}

function round(v: number): number {
  return Math.round(v * 100) / 100;
}

/** Find the nearest point index for a pointer x position. */
export function nearestIndex(xs: number[], x: number): number {
  let best = 0;
  let bestDist = Infinity;
  xs.forEach((px, i) => {
    const d = Math.abs(px - x);
    if (d < bestDist) {
      bestDist = d;
      best = i;
    }
  });
  return best;
}
