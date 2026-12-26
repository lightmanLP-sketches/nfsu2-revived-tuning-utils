// Small pure formatters. Nothing here touches app state: the two that depend on
// the unit setting take it as an argument, so the caller decides which units the
// analyzer is in.

import { formatClockTime } from '@nfsu2/common/telemetry/SectorObservation';

export const esc = (s: unknown): string =>
  String(s).replace(/[&<>"]/g, (m) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[m]);

export const mean = (a: ArrayLike<number>): number | null => {
  if (!a.length) return null;
  let total = 0;
  for (let i = 0; i < a.length; i++) total += a[i];
  return total / a.length;
};

export const med = (a: ArrayLike<number>): number | null => {
  if (!a.length) return null;
  const b = Array.from(a).sort((x, y) => x - y);
  const m = b.length >> 1;
  return b.length % 2 ? b[m] : (b[m - 1] + b[m]) / 2;
};

export const pctl = (a: ArrayLike<number>, p: number): number => {
  if (!a.length) return 0;
  const b = Array.from(a).sort((x, y) => x - y);
  return b[Math.min(b.length - 1, Math.floor(p * b.length))];
};

/** Seconds as "12.34 s" or "1:02.34", and a dash for anything not measured. */
export const fmtT = (s: number | null | undefined): string => {
  if (s == null || !isFinite(s)) return '–';
  const rounded = Math.round(s * 100) / 100;
  return formatClockTime(s) + (rounded < 60 ? ' s' : '');
};

export const num = (v: number | null | undefined, d = 1): string => (v == null || !isFinite(v) ? '–' : v.toFixed(d));

/** Kilometres per hour in the unit the operator picked. */
export const spd = (v: number | null | undefined, units: string): number | null => (v == null ? null : units === 'mph' ? v * 0.621371 : v);

export const unit = (units: string): string => (units === 'mph' ? 'mph' : 'km/h');

export const km = (m: number): string => (m / 1000).toFixed(2);

/** The smallest number in a list; Infinity without one. */
export const amin = (a: ArrayLike<number | string | null> | null | undefined): number =>
  -amax(a ? Array.from(a, (v) => (typeof v === 'number' ? -v : null)) : null);

/** Largest / smallest number in a list, however long (Math.max(...list) overflows a long take). */
export const amax = (a: ArrayLike<number | string | null> | null | undefined, lo = -Infinity): number => {
  let m = lo;
  if (a)
    for (let i = 0; i < a.length; i++) {
      const v = a[i];
      if (typeof v === 'number' && v > m) m = v;
    }
  return m;
};
