// Small pure formatters. Nothing here touches app state: the two that depend on
// the unit setting take it as an argument, so the caller decides which units the
// analyzer is in.

export const esc = (s) =>
  String(s).replace(/[&<>"]/g, (m) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[m]);

export const mean = (a) => (a.length ? a.reduce((s, v) => s + v, 0) / a.length : null);

export const med = (a) => {
  if (!a.length) return null;
  const b = [...a].sort((x, y) => x - y);
  return b[b.length >> 1];
};

export const pctl = (a, p) => {
  if (!a.length) return 0;
  const b = [...a].sort((x, y) => x - y);
  return b[Math.min(b.length - 1, Math.floor(p * b.length))];
};

/** Seconds as "12.34 s" or "1:02.34", and a dash for anything not measured. */
export const fmtT = (s) => {
  if (s == null || !isFinite(s)) return '–';
  if (s < 60) return s.toFixed(2) + ' s';
  const m = Math.floor(s / 60 + 1e-9);
  let r = (s - m * 60).toFixed(2);
  return m + ':' + r.padStart(5, '0');
};

export const num = (v, d = 1) => (v == null || !isFinite(v) ? '–' : v.toFixed(d));

/** Metres per second in the unit the operator picked. */
export const spd = (v, units) => (v == null ? null : units === 'mph' ? v * 0.621371 : v);

export const unit = (units) => (units === 'mph' ? 'mph' : 'km/h');

export const km = (m) => (m / 1000).toFixed(2);
