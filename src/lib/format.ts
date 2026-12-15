/* Formatting helpers. UTC periods are preserved in data; every human-facing
   timestamp is rendered in Asia/Kolkata (IST, UTC+05:30, no DST). */

const IST_OFFSET_MS = 330 * 60 * 1000;
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

function pad2(n: number): string {
  return n < 10 ? '0' + n : String(n);
}

function shifted(iso: string, offsetMs: number): Date {
  const ms = Date.parse(iso);
  return new Date((Number.isNaN(ms) ? 0 : ms) + offsetMs);
}

export function isValidTimestamp(iso: string | null | undefined): iso is string {
  return typeof iso === 'string' && !Number.isNaN(Date.parse(iso));
}

/* ----------------------------- IST rendering ----------------------------- */

export function fmtIstDate(iso: string): string {
  const d = shifted(iso, IST_OFFSET_MS);
  return `${MONTHS[d.getUTCMonth()]} ${d.getUTCDate()}, ${d.getUTCFullYear()}`;
}

export function fmtIstShort(iso: string): string {
  const d = shifted(iso, IST_OFFSET_MS);
  return `${MONTHS[d.getUTCMonth()]} ${d.getUTCDate()}, ${pad2(d.getUTCHours())}:${pad2(d.getUTCMinutes())}`;
}

export function fmtIstTime(iso: string, withSeconds = false): string {
  const d = shifted(iso, IST_OFFSET_MS);
  const base = `${pad2(d.getUTCHours())}:${pad2(d.getUTCMinutes())}`;
  return withSeconds ? `${base}:${pad2(d.getUTCSeconds())}` : base;
}

export function fmtIstDateTime(iso: string): string {
  return `${fmtIstDate(iso)}, ${fmtIstTime(iso)} IST`;
}

export function fmtIstDateTimeShort(iso: string): string {
  return `${fmtIstShort(iso)} IST`;
}

export function fmtIstWeekdayDate(iso: string): string {
  const d = shifted(iso, IST_OFFSET_MS);
  return `${WEEKDAYS[d.getUTCDay()]}, ${MONTHS[d.getUTCMonth()]} ${d.getUTCDate()}`;
}

export function fmtIstDayMonth(iso: string): string {
  const d = shifted(iso, IST_OFFSET_MS);
  return `${MONTHS[d.getUTCMonth()]} ${d.getUTCDate()}`;
}

export function fmtIstMonthDayTime(iso: string): string {
  const d = shifted(iso, IST_OFFSET_MS);
  return `${MONTHS[d.getUTCMonth()]} ${d.getUTCDate()}, ${pad2(d.getUTCHours())}:${pad2(d.getUTCMinutes())}`;
}

export function fmtIstWeekdayLong(iso: string): string {
  const d = shifted(iso, IST_OFFSET_MS);
  return WEEKDAYS[d.getUTCDay()];
}

/* ----------------------------- UTC rendering ----------------------------- */

export function fmtUtcDateTime(iso: string): string {
  const d = new Date(iso);
  return `${MONTHS[d.getUTCMonth()]} ${d.getUTCDate()}, ${d.getUTCFullYear()}, ${pad2(d.getUTCHours())}:${pad2(d.getUTCMinutes())} UTC`;
}

export function fmtUtcShort(iso: string): string {
  const d = new Date(iso);
  return `${MONTHS[d.getUTCMonth()]} ${d.getUTCDate()}, ${pad2(d.getUTCHours())}:${pad2(d.getUTCMinutes())} UTC`;
}

export function fmtUtcTime(iso: string): string {
  const d = new Date(iso);
  return `${pad2(d.getUTCHours())}:${pad2(d.getUTCMinutes())} UTC`;
}

export function fmtIstClock(iso: string): string {
  return `${fmtIstTime(iso)} IST`;
}

/* ----------------------------- UTC date maths ---------------------------- */

/** Convert a UTC ISO timestamp to its YYYY-MM-DD UTC calendar date. */
export function utcDateOf(iso: string): string {
  return new Date(iso).toISOString().slice(0, 10);
}

/** Inclusive list of UTC calendar days between two UTC ISO timestamps. */
export function enumerateDays(startIso: string, endIso: string): string[] {
  const out: string[] = [];
  const start = new Date(utcDateOf(startIso) + 'T00:00:00.000Z');
  const end = new Date(utcDateOf(endIso) + 'T00:00:00.000Z');
  if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime()) || start > end) return out;
  for (let t = start.getTime(); t <= end.getTime(); t += 86400000) {
    out.push(new Date(t).toISOString().slice(0, 10));
    if (out.length > 400) break;
  }
  return out;
}

export function addDays(dateStr: string, n: number): string {
  const d = new Date(dateStr + 'T00:00:00.000Z');
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}

/** Format a YYYY-MM-DD UTC date as "Dec 7". */
export function fmtDay(dateStr: string): string {
  const [y, m, d] = dateStr.split('-').map(Number);
  if (!y || !m || !d) return dateStr;
  return `${MONTHS[m - 1]} ${d}`;
}

/** Format a YYYY-MM-DD UTC date as "Mon, Dec 7". */
export function fmtDayWeekday(dateStr: string): string {
  const dt = new Date(dateStr + 'T00:00:00.000Z');
  return `${WEEKDAYS[dt.getUTCDay()]}, ${fmtDay(dateStr)}`;
}

export function fmtDayFull(dateStr: string): string {
  const [y, m, d] = dateStr.split('-').map(Number);
  if (!y || !m || !d) return dateStr;
  return `${MONTHS[m - 1]} ${d}, ${y}`;
}

/** "Dec 7 – 13" (or "Dec 7 – Jan 3" when months differ, "Dec 9" for one day). */
export function fmtRangeLabel(startDate: string, endDate: string): string {
  if (startDate === endDate) return fmtDay(startDate);
  const [sy, sm, sd] = startDate.split('-').map(Number);
  const [ey, em, ed] = endDate.split('-').map(Number);
  if (!sy || !ey) return `${startDate} – ${endDate}`;
  if (sy === ey && sm === em) return `${MONTHS[sm - 1]} ${sd} – ${ed}`;
  return `${MONTHS[sm - 1]} ${sd}, ${sy} – ${MONTHS[em - 1]} ${ed}`;
}

/** First UTC midnight after the given UTC date. */
export function nextUtcMidnightAfter(dateStr: string): string {
  return addDays(dateStr, 1) + 'T00:00:00.000Z';
}

/** First UTC midnight of the month following the given UTC date. */
export function nextMonthStartAfter(dateStr: string): string {
  const [y, m] = dateStr.split('-').map(Number);
  const ny = m === 12 ? y + 1 : y;
  const nm = m === 12 ? 1 : m + 1;
  return `${ny}-${pad2(nm)}-01T00:00:00.000Z`;
}

/** Whole days between now and an ISO timestamp (positive when in the past). */
export function daysSince(iso: string, now: Date = new Date()): number {
  const ms = now.getTime() - Date.parse(iso);
  return Math.floor(ms / 86400000);
}

/* ------------------------------ Numbers ---------------------------------- */

const INT_FMT = new Intl.NumberFormat('en-US');

export function fmtInt(n: number): string {
  return INT_FMT.format(Math.round(n));
}

/** Compact number with 3 significant digits: 16.1K, 93.6K, 2.74K, 100K, 1.2M. */
export function fmtCompact(n: number): string {
  const abs = Math.abs(n);
  if (abs < 1000) return trimNum(n, abs < 10 && abs % 1 !== 0 ? 1 : 0);
  const units: [number, string][] = [
    [1e9, 'B'],
    [1e6, 'M'],
    [1e3, 'K'],
  ];
  for (const [base, suffix] of units) {
    if (abs >= base) {
      const v = n / base;
      const av = Math.abs(v);
      const decimals = av >= 100 ? 0 : av >= 10 ? 1 : 2;
      return trimNum(v, decimals) + suffix;
    }
  }
  return fmtInt(n);
}

function trimNum(v: number, decimals: number): string {
  const s = v.toFixed(decimals);
  return s.includes('.') ? s.replace(/\.?0+$/, '') : s;
}

/** Percentage label: 82% · 16.1% · 2.8% · 0.04%. */
export function fmtPercent(p: number): string {
  if (!Number.isFinite(p)) return '—';
  const abs = Math.abs(p);
  if (p === 0) return '0%';
  if (abs >= 100) return `${Math.round(p)}%`;
  if (abs >= 1) return `${trimNum(p, 1)}%`;
  return `${trimNum(p, 2)}%`;
}

/** Percent value with fixed one decimal: "2.8%". */
export function fmtPercent1(p: number): string {
  if (!Number.isFinite(p)) return '—';
  return `${p.toFixed(1)}%`;
}

export function fmtBytesGB(bytes: number): string {
  const gb = bytes / 1024 ** 3;
  if (gb < 0.1) return `${Math.round(bytes / 1024 ** 2)} MB`;
  return `${trimNum(gb, 2)} GB`;
}

export function fmtGB(gb: number): string {
  if (gb === 0) return '0 GB';
  if (gb < 0.1) return `${Math.round(gb * 1024)} MB`;
  const rounded = Math.round(gb * 100) / 100;
  return `${trimNum(rounded, 2)} GB`;
}

export function fmtDuration(seconds: number | null): string {
  if (seconds == null) return '—';
  const m = Math.floor(seconds / 60);
  const s = Math.round(seconds % 60);
  if (m === 0) return `${s}s`;
  return `${m}m ${pad2(s)}s`;
}

export function pluralize(n: number, singular: string, plural?: string): string {
  return n === 1 ? singular : (plural ?? singular + 's');
}

export function clamp(n: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, n));
}

export function slugify(input: string): string {
  return input
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 64);
}

/** Human "in N days" style relative label between two UTC YYYY-MM-DD dates. */
export function relativeDayLabel(targetDate: string, fromDate: string): string {
  const diff = Math.round(
    (Date.parse(targetDate + 'T00:00:00.000Z') - Date.parse(fromDate + 'T00:00:00.000Z')) / 86400000,
  );
  if (diff <= 0) return 'today';
  if (diff === 1) return 'in 1 day';
  return `in ${diff} days`;
}
