// Reading a take into columns, and turning one into the run object everything
// else works on. Two input shapes are accepted: the Blackbox feed's own columns
// and another logger's session export. Both are read straight from the file —
// `lib/compat-in` resolves the header names and their scales, so a feed take no
// longer has to be rewritten into a site export first. `toColumns` is still
// there for the export button, where a converted *file* is what is wanted.
import { CANONICAL_COLUMNS, resolveColumns, REQUIRED_COLUMNS, toColumns } from '../lib/compat-in';

export const NEED = REQUIRED_COLUMNS;

/** The columns the analyzer keeps: the canonical set a converted file carries. */
const KEEP = new Set(CANONICAL_COLUMNS);

/** One value in a column: a number, a flag as 1/0, or the cell's text. */
export type Cell = number | string;
/** A take, by canonical column name. */
export type Columns = Record<string, Cell[]>;

/** Where one kept column's values go, resolved once per file. */
interface Sink {
  values: Cell[];
  /** multiplier into canonical units; 1 for most columns */
  scale: number;
}

/**
 * One CSV cell in canonical units. `Number()` is the test as well as the
 * conversion: a cell that is not numeric comes back as NaN, and the flag and
 * text cases are only looked at then.
 */
function value(s: string, scale: number): Cell {
  if (s === '') return '';
  const n = Number(s);
  if (n === n) return scale === 1 ? n : n * scale;
  return s === 'true' ? 1 : s === 'false' ? 0 : s;
}

/** A take rewritten as the site's session export, for the export button. */
export function compatText(text: string): string {
  return toColumns(text);
}

/** Parse, and if that fails try the quote-aware compat reader once. */
export function parse(text: string, name: string, seen?: { text?: string }): Columns {
  try {
    return readColumns(text, name);
  } catch (error) {
    const other = compatText(text);
    if (!other) throw error;
    if (seen) seen.text = other;
    return readColumns(other, name);
  }
}

/**
 * One pass over the file, straight into column arrays.
 *
 * A row is walked by commas and only a cell of a kept column is ever turned
 * into a string, so the ~30 feed columns the analyzer has no use for cost
 * nothing. Each value is converted once (`Number`, not `isNaN(+s)` and then
 * `+s`, which parsed every cell twice), and it is pushed through a
 * pre-resolved handle rather than looked up by name per cell.
 */
export function readColumns(text: string, name: string): Columns {
  const head = text.slice(0, text.indexOf('\n')).split(',');
  const width = head.length;
  // The one place the two CSV shapes are reconciled: canonical name, the cell it
  // lives in, and the scale that turns it into metres, seconds, m/s, radians.
  const { columns } = resolveColumns(head);
  const known = new Set(columns.map((column) => column.name));
  const miss = NEED.filter((column) => !known.has(column));
  if (miss.length) throw new Error(name + ' is not a telemetry CSV (missing ' + miss.join(', ') + ')');

  const take: Columns = {};
  const sinks: (Sink | null)[] = new Array(width).fill(null);
  for (const column of columns) {
    if (!KEEP.has(column.name)) continue;
    take[column.name] = [];
    sinks[column.index] = {
      values: take[column.name],
      scale: column.scale,
    };
  }

  const rows = text.split('\n');
  const times = take.time_s;
  for (let i = 1; i < rows.length; i++) {
    let line = rows[i];
    const len = line.length;
    if (!len) continue;
    // the reader splits on \n, so a \r\n file leaves the \r on every line
    if (line.charCodeAt(len - 1) === 13) line = line.slice(0, len - 1);

    const base = times.length;
    let from = 0;
    let complete = false;
    for (let j = 0; j < width; j++) {
      const comma = line.indexOf(',', from);
      const end = comma < 0 ? len : comma;
      const sink = sinks[j];
      if (sink !== null) {
        sink.values.push(value(end === from ? '' : line.slice(from, end), sink.scale));
      }
      if (comma < 0) {
        // the line ended on this cell: the row is whole only if it was the last one
        complete = j === width - 1;
        break;
      }
      from = comma + 1;
    }
    // A row with a cell missing or a cell too many is not a sample: drop what it
    // pushed, which leaves every column the same length, as the reader relied on.
    if (!complete)
      for (const column of columns) {
        const values = take[column.name];
        if (values && values.length > base) values.length = base;
      }
  }

  if (times.length < 2) throw new Error(name + ' has no driving data');
  return take;
}

export function makeRun(rec: any): any {
  // A file in a shape the plain reader cannot follow is converted once, and the
  // converted text is what gets kept: a saved backup or shared report must not
  // need the loader. A feed take is read as it is, so its own text is kept.
  const seen: { text?: string } = {};
  // The reader keeps a few text columns (surfaces, names) beside the numbers;
  // everything that computes reads a numeric column.
  const c = parse(rec.text, rec.name, seen) as Record<string, number[]>,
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
