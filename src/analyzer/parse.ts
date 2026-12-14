// Reading a take into columns, and turning one into the run object everything
// else works on. Two input shapes are accepted: the Blackbox feed's own columns
// and another logger's session export, which lib/compat-in converts first.
import { toColumns } from '../lib/compat-in';

export const NEED = ['time_s', 'speed_mps', 'pos_x', 'pos_y'];

export function compatText(text) {
  return toColumns(text);
}

/** Parse, and if that fails try the compat conversion once. */
export function parse(text: string, name: string, seen?: any): any {
  try {
    return readColumns(text, name);
  } catch (error) {
    const other = compatText(text);
    if (!other) throw error;
    if (seen) seen.text = other;
    return readColumns(other, name);
  }
}

export function readColumns(text: string, name: string): any {
  const rows = text.split(/\r?\n/).filter((l) => l);
  const head = (rows[0] || '').split(',');
  const miss = NEED.filter((c) => !head.includes(c));
  if (miss.length) throw new Error(name + ' is not a telemetry CSV (missing ' + miss.join(', ') + ')');
  const cols: any[] = head.map(() => []);
  for (let i = 1; i < rows.length; i++) {
    const v = rows[i].split(',');
    if (v.length !== head.length) continue;
    for (let j = 0; j < head.length; j++) {
      const s = v[j];
      cols[j].push(s === 'true' ? 1 : s === 'false' ? 0 : s !== '' && !isNaN(+s) ? +s : s);
    }
  }
  const c: any = {};
  head.forEach((h, j) => (c[h] = cols[j]));
  if (c.time_s.length < 2) throw new Error(name + ' has no driving data');
  return c;
}

export function makeRun(rec: any): any {
  // A file from another logger is converted once, and the converted text is
  // what gets kept: a saved backup or shared report must not need the loader.
  const seen: any = {};
  const c = parse(rec.text, rec.name, seen),
    n = c.time_s.length;
  if (seen.text) rec = Object.assign({}, rec, { text: seen.text });
  const r: any = {
    id: rec.id,
    name: rec.name,
    text: rec.text,
    setup: rec.setup || {},
    notes: rec.notes || '',
    routeName: rec.routeName || '',
    fin: rec.fin || null,
    excl: rec.excl || [],
    c,
    n,
    car: c.car_model ? String(c.car_model[0]) : 'Unknown car',
  };
  // Cumulative distance, ignoring gaps over 25 m so a teleport does not count.
  r.d = new Array(n).fill(0);
  for (let i = 1; i < n; i++) {
    const s = Math.hypot(c['pos_x'][i] - c['pos_x'][i - 1], c['pos_y'][i] - c['pos_y'][i - 1]);
    r.d[i] = r.d[i - 1] + (s < 25 ? s : 0);
  }
  // FIX 1 (parse): a recorder that starts mid-launch has no standstill prefix.
  // The old findIndex() then returns 0 and the run looks like a standing start,
  // so a clipped lap is scored as the fastest lap of the route.
  const sp = c.speed_mps;
  let at = 0;
  while (at < n && !(sp[at] > 0.5)) at++;
  r.i0 = Math.min(at, n - 1);
  r.restSamples = r.i0; // samples spent at a standstill before the run
  r.partialStart = r.i0 === 0 && sp[0] > 1.5; // already rolling on the first sample
  r.standing = !r.partialStart && r.restSamples >= 5;
  return r;
}

/** The subset of a run that is persisted: derived data is rebuilt on load. */
export const record = (r: any): any => ({
  id: r.id,
  name: r.name,
  text: r.text,
  setup: r.setup,
  notes: r.notes,
  routeName: r.routeName,
  fin: r.fin,
  excl: r.excl,
});
