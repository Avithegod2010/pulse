import type { MeterView } from './derive';
import { addDays, fmtCompact, fmtDayFull, utcDateOf } from './format';

/**
 * Simple, explainable forecasts for usage meters.
 *
 * - Daily meters: a least-squares linear trend across the observation window
 *   projects the next day. When the slope is rising, the projection is extended
 *   to estimate when the daily limit would be crossed.
 * - Monthly meters (Builds): the average daily pace is extended across the
 *   days left in the billing month.
 *
 * Forecasts are only produced when the meter has a real limit and daily trend
 * data. Storage totals, status-only meters and imported snapshots without
 * limits return an honest unavailable result.
 */
export interface MeterForecast {
  available: boolean;
  tone: 'ok' | 'warning' | 'critical' | 'muted';
  headline: string;
  detail: string;
  basis: string;
  projected: number | null;
  projectedPercent: number | null;
  hitDate: string | null;
}

function unavailable(headline: string, detail: string, basis = 'No forecast produced.'): MeterForecast {
  return { available: false, tone: 'muted', headline, detail, basis, projected: null, projectedPercent: null, hitDate: null };
}

function linearTrend(values: number[]): { slope: number; intercept: number } {
  const n = values.length;
  if (n === 0) return { slope: 0, intercept: 0 };
  if (n === 1) return { slope: 0, intercept: values[0] };
  const meanX = (n - 1) / 2;
  const meanY = values.reduce((a, b) => a + b, 0) / n;
  let num = 0;
  let den = 0;
  for (let i = 0; i < n; i++) {
    num += (i - meanX) * (values[i] - meanY);
    den += (i - meanX) ** 2;
  }
  const slope = den === 0 ? 0 : num / den;
  return { slope, intercept: meanY - slope * meanX };
}

function pctText(n: number): string {
  return (Math.round(n * 10) / 10).toFixed(1) + '%';
}

export function forecastMeter(meter: MeterView, windowEndDate?: string): MeterForecast {
  if (meter.state === 'critical' && meter.percent == null) {
    return unavailable(
      'Limit reached',
      meter.id === 'builds'
        ? 'The snapshot reports the build minutes limit has been reached; exact minutes and a trend are not included.'
        : 'The snapshot reports this meter has reached its limit.',
      'Status flag only — no projection needed.',
    );
  }
  if (meter.periodKind === 'total' || meter.periodKind === 'status' || meter.periodKind === 'window') {
    return unavailable(
      'Forecast unavailable',
      meter.periodKind === 'total'
        ? 'Storage is a point-in-time total with no daily history to project.'
        : meter.periodKind === 'status'
          ? 'This source only reports a status flag, not daily values.'
          : 'Snapshot totals do not include limits or a daily cycle to project.',
    );
  }
  if (meter.state === 'missing' || meter.state === 'disabled' || meter.state === 'partial') {
    return unavailable('Forecast unavailable', 'This meter is not fully covered by the current data source, so no projection is made.');
  }
  if (meter.used == null || meter.limit == null || meter.limit <= 0) {
    return unavailable('Forecast unavailable', 'No limit is provided for this meter in the current source, so there is nothing to project against.');
  }
  if (!meter.trendAvailable || meter.trend.length === 0) {
    return unavailable('Forecast unavailable', 'No daily trend is available for this meter.');
  }

  const values = meter.trend.map((p) => p.value);
  const n = values.length;
  const sum = values.reduce((a, b) => a + b, 0);
  const avg = sum / n;
  const lastDate = utcDateOf(meter.trend[n - 1].date);
  const cycleDate = meter.cycleDate ? utcDateOf(meter.cycleDate) : windowEndDate && windowEndDate < lastDate ? windowEndDate : lastDate;
  const allZero = maxValue(values) === 0;
  if (allZero) {
    return {
      available: true,
      tone: 'ok',
      headline: 'No usage to project',
      detail: 'Every day in this window recorded zero — nothing is trending toward the limit.',
      basis: 'Based on ' + n + ' daily points, all verified zero.',
      projected: 0,
      projectedPercent: 0,
      hitDate: null,
    };
  }

  const { slope, intercept } = linearTrend(values);
  const projectedNext = Math.max(0, Math.round(slope * n + intercept));

  if (meter.periodKind === 'daily') {
    const projectedPct = (projectedNext / meter.limit) * 100;
    const atLimitNow = meter.percent != null && meter.percent >= 100;
    let tone: MeterForecast['tone'] = atLimitNow || projectedNext >= meter.limit ? 'critical' : projectedPct >= 80 ? 'warning' : 'ok';
    let hitDate: string | null = null;
    let hitText: string;
    const nextDate = addDays(cycleDate, 1);
    if (atLimitNow) {
      hitText = 'This cycle has already reached the daily limit.';
      hitDate = cycleDate;
    } else if (projectedNext >= meter.limit) {
      hitDate = nextDate;
      hitText = 'At this trend, the next day would pass the daily limit.';
    } else if (slope > 0.5) {
      const days = Math.ceil((meter.limit - projectedNext) / slope);
      if (days > 365) {
        hitText = 'At this trend the daily limit is more than a year away.';
      } else {
        hitDate = addDays(nextDate, days);
        hitText = 'At this rate you would reach the daily limit around ' + fmtDayFull(hitDate) + ' (' + days + ' ' + (days === 1 ? 'day' : 'days') + ' after the projected day).';
      }
    } else {
      hitText = 'At this trend the daily limit is not expected to be crossed.';
    }
    const headline = projectedNext >= meter.limit || atLimitNow ? 'On pace to reach the limit' : 'Next day projected at ' + pctText(projectedPct) + ' of the limit';
    return {
      available: true,
      tone,
      headline,
      detail: 'Next day projects ' + fmtCompact(projectedNext) + ' of ' + fmtCompact(meter.limit) + ' ' + meter.unit + ' (' + pctText(projectedPct) + '). ' + hitText,
      basis: 'Linear trend across ' + n + ' daily points (average ' + fmtCompact(Math.round(avg)) + ' ' + meter.unit + '/day; slope ' + (slope >= 0 ? '+' : '') + (Math.round(slope * 10) / 10) + '/day).',
      projected: projectedNext,
      projectedPercent: Math.round(projectedPct * 10) / 10,
      hitDate,
    };
  }

  // Monthly meter (e.g. Workers Builds).
  const resetIso = meter.resetAt ?? null;
  let daysLeft = 0;
  if (resetIso) {
    const resetMs = Date.parse(resetIso);
    const cycleMs = Date.parse(cycleDate + 'T00:00:00.000Z');
    daysLeft = Math.max(0, Math.ceil((resetMs - cycleMs) / 86400000));
  }
  const projectedMonth = Math.round(meter.used + avg * daysLeft);
  const projectedPct = (projectedMonth / meter.limit) * 100;
  let hitDate: string | null = null;
  let tone: MeterForecast['tone'] = projectedPct >= 100 ? 'critical' : projectedPct >= 80 ? 'warning' : 'ok';
  let hitText: string;
  if (meter.used >= meter.limit) {
    hitDate = cycleDate;
    hitText = 'The monthly limit has already been reached.';
    tone = 'critical';
  } else if (avg <= 0) {
    hitText = 'No usage in the trend window, so the limit is not expected to be reached.';
  } else if (projectedMonth >= meter.limit) {
    const days = Math.max(1, Math.ceil((meter.limit - meter.used) / avg));
    hitDate = addDays(cycleDate, days);
    hitText = 'At this rate you would reach the monthly limit around ' + fmtDayFull(hitDate) + '.';
  } else {
    hitText = 'On this pace the month is projected to finish under the limit (' + pctText(projectedPct) + ').';
  }
  return {
    available: true,
    tone,
    headline: projectedMonth >= meter.limit ? 'On pace to reach the monthly limit' : 'Month projected at ' + pctText(projectedPct) + ' of the limit',
    detail: 'Projected month-end total ' + fmtCompact(projectedMonth) + ' of ' + fmtCompact(meter.limit) + ' ' + meter.unit + ' with ' + daysLeft + ' ' + (daysLeft === 1 ? 'day' : 'days') + ' left in the cycle. ' + hitText,
    basis: 'Average pace across ' + n + ' daily points (' + fmtCompact(Math.round(avg * 10) / 10) + ' ' + meter.unit + '/day) extended to the reset date.',
    projected: projectedMonth,
    projectedPercent: Math.round(projectedPct * 10) / 10,
    hitDate,
  };
}

function maxValue(values: number[]): number {
  let m = 0;
  for (const v of values) if (v > m) m = v;
  return m;
}
