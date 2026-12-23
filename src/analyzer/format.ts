// Small pure formatters. Nothing here touches app state: the two that depend on
// the unit setting take it as an argument, so the caller decides which units the
// analyzer is in.

export const esc = (s: unknown): string =>
  String(s).replace(/[&<>"]/g, (m) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[m]);

export const mean = (a: readonly number[]): number | null =>
  a.length ? a.reduce((total, v) => total + v, 0) / a.length : null;

export const med = (a: readonly number[]): number | null => {
  if (!a.length) return null;
  const b = [...a].sort((x, y) => x - y);
  const m = b.length >> 1;
  return b.length % 2 ? b[m] : (b[m - 1] + b[m]) / 2;
};

export const pctl = (a: readonly number[], p: number): number => {
  if (!a.length) return 0;
  const b = [...a].sort((x, y) => x - y);
  return b[Math.min(b.length - 1, Math.floor(p * b.length))];
};

/** Seconds as "12.34 s" or "1:02.34", and a dash for anything not measured. */
export const fmtT = (s: number | null | undefined): string => {
  if (s == null || !isFinite(s)) return '–';
  const rounded = Math.round(s * 100) / 100;
  if (rounded < 60) return rounded.toFixed(2) + ' s';
  const m = Math.floor(rounded / 60);
  const r = (rounded - m * 60).toFixed(2);
  return m + ':' + r.padStart(5, '0');
};

export const num = (v: number | null | undefined, d = 1): string => (v == null || !isFinite(v) ? '–' : v.toFixed(d));

/** Kilometres per hour in the unit the operator picked. */
export const spd = (v: number | null | undefined, units: string): number | null => (v == null ? null : units === 'mph' ? v * 0.621371 : v);

export const unit = (units: string): string => (units === 'mph' ? 'mph' : 'km/h');

export const km = (m: number): string => (m / 1000).toFixed(2);

/** The smallest number in a list; Infinity without one. */
export const amin = (a: readonly (number | string | null)[] | null | undefined): number => -amax(a?.map((v) => (typeof v === 'number' ? -v : null)));

/** Largest / smallest number in a list, however long (Math.max(...list) overflows a long take). */
export const amax = (a: readonly (number | string | null)[] | null | undefined, lo = -Infinity): number => {
  let m = lo;
  if (a)
    for (let i = 0; i < a.length; i++) {
      const v = a[i];
      if (typeof v === 'number' && v > m) m = v;
    }
  return m;
};
