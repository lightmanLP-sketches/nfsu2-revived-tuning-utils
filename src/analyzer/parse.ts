// Reading a take into columns, and turning one into the run object everything
// else works on. Two input shapes are accepted: the Blackbox feed's own columns
// and another logger's session export. Both are read straight from the file —
// `lib/compat-in` resolves the header names and their scales, so a feed take no
// longer has to be rewritten into a site export first. `toColumns` is still
// there for the export button, where a converted *file* is what is wanted.
import { resolveColumns, REQUIRED_COLUMNS, toColumns } from '../lib/compat-in';

export const NEED = REQUIRED_COLUMNS;

/** One CSV cell, as the rest of the analyzer reads it: number, 1/0, or text. */
function cell(s: string) {
  if (s === 'true') return 1;
  if (s === 'false') return 0;
  return s !== '' && !isNaN(+s) ? +s : s;
}

export function compatText(text) {
  return toColumns(text);
}

/** Parse, and if that fails try the quote-aware compat reader once. */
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
  // The one place the two CSV shapes are reconciled: canonical name, the cell it
  // lives in, and the scale that turns it into metres, seconds, m/s, radians.
  const { columns } = resolveColumns(head);
  const known = new Set(columns.map((c) => c.name));
  const miss = NEED.filter((c) => !known.has(c));
  if (miss.length) throw new Error(name + ' is not a telemetry CSV (missing ' + miss.join(', ') + ')');
  const c: any = {};
  for (const column of columns) c[column.name] = [];
  // A header no shape knows is kept by its own name with the plain cell
  // conversion, which is how a file that is already canonical has always read.
  const used = new Set(columns.map((column) => column.index));
  const extra: number[] = [];
  head.forEach((h, j) => {
    const key = h.trim();
    if (used.has(j) || c[key] !== undefined || key === '') return;
    c[key] = [];
    extra.push(j);
  });
  const keep = head.length;
  for (let i = 1; i < rows.length; i++) {
    const v = rows[i].split(',');
    if (v.length !== keep) continue;
    for (const column of columns) {
      const x = cell(v[column.index]);
      c[column.name].push(column.scale === 1 || typeof x !== 'number' ? x : x * column.scale);
    }
    for (const j of extra) c[head[j].trim()].push(cell(v[j]));
  }
  if (c.time_s.length < 2) throw new Error(name + ' has no driving data');
  return c;
}

export function makeRun(rec: any): any {
  // A file in a shape the plain reader cannot follow is converted once, and the
  // converted text is what gets kept: a saved backup or shared report must not
  // need the loader. A feed take is read as it is, so its own text is kept.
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
