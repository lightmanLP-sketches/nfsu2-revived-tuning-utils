// Reading a take into columns, and turning one into the run object everything
// else works on. Three input shapes are accepted: the Blackbox feed's own
// columns, another logger's session export, and the site's `rig-telemetry`
// JSONL. All are read straight from the file — `lib/compat-in` resolves the
// header names and their scales, so a take no longer has to be rewritten into a
// site export first. `toColumns` is still there for the export button, where a
// converted *file* is what is wanted.
import {
  CANONICAL_COLUMNS,
  JSONL_FIELDS,
  jsonlHeader,
  resolveColumns,
  REQUIRED_COLUMNS,
  toColumns,
  type JsonField,
} from '../lib/compat-in';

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

/** `parse`, reading the file in slices; the fallback is a single conversion. */
export async function parseInSlices(
  text: string,
  name: string,
  seen: { text?: string },
  pause: () => Promise<void>,
): Promise<Columns> {
  try {
    return await readColumnsInSlices(text, name, pause);
  } catch (error) {
    const other = compatText(text);
    if (!other) throw error;
    seen.text = other;
    return readColumns(other, name);
  }
}

/**
 * A file open for reading: the header resolved once, then the rows a slice at a
 * time, so a long take can be read without holding the page (or the game the
 * userscript runs next to) for the whole file.
 */
export interface Reader {
  /** the take's columns; complete only once `finish()` has handed them over */
  columns: Columns;
  /** rows still to read, the header excluded */
  remaining: number;
  /** read up to `rows` more rows; true while rows are left */
  step(rows: number): boolean;
  /** the finished take, or the error the file deserves */
  finish(): Columns;
}

/**
 * Open a take for reading.
 *
 * A row is walked by commas and only a cell of a kept column is ever turned
 * into a string, so the ~30 feed columns the analyzer has no use for cost
 * nothing. Each value is converted once (`Number`, not `isNaN(+s)` and then
 * `+s`, which parsed every cell twice), and it is pushed through a
 * pre-resolved handle rather than looked up by name per cell.
 */
export function openReader(text: string, name: string): Reader {
  if (jsonlHeader(text)) return openJsonlReader(text, name);
  const head = text.slice(0, text.indexOf('\n')).split(',');
  const width = head.length;
  // The one place the shapes are reconciled: canonical name, the cell it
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
    sinks[column.index] = { values: take[column.name], scale: column.scale };
  }
  const times = take.time_s;
  const lines = text.split('\n');
  let next = 1;

  /** read one whole line, or drop what a malformed one pushed */
  function readLine(line: string): void {
    const len = line.length;
    // the reader splits on \n, so a \r\n file leaves the \r on every line
    if (len && line.charCodeAt(len - 1) === 13) line = line.slice(0, len - 1);
    const base = times.length;
    let from = 0;
    let complete = false;
    for (let j = 0; j < width; j++) {
      const comma = line.indexOf(',', from);
      const end = comma < 0 ? len : comma;
      const sink = sinks[j];
      if (sink !== null) sink.values.push(value(end === from ? '' : line.slice(from, end), sink.scale));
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

  return {
    columns: take,
    get remaining() {
      return lines.length - next;
    },
    step(rows: number) {
      const until = Math.min(lines.length, next + rows);
      for (; next < until; next++) {
        const line = lines[next];
        if (line) readLine(line);
      }
      return next < lines.length;
    },
    finish() {
      if (times.length < 2) throw new Error(name + ' has no driving data');
      return take;
    },
  };
}

/**
 * The same reader for the site's `rig-telemetry` JSONL: the header's `fields`
 * decide which canonical columns the file carries, then each line becomes one
 * sample. Unknown keys and malformed lines are skipped, as a CSV row with the
 * wrong cell count is.
 */
function openJsonlReader(text: string, name: string): Reader {
  const lines = text.split('\n');
  const head = jsonlHeader(text);
  if (!head) throw new Error(name + ' is not a telemetry JSONL');

  const declared: string[] = Array.isArray(head.fields) ? head.fields.map((key: any) => String(key)) : [];
  // A header without a field list is still readable: the first sample's keys
  // say what the file carries.
  let probe: any = null;
  if (!declared.length) {
    try {
      probe = JSON.parse(lines[1] || '');
    } catch {
      probe = null;
    }
  }
  const carries = (key: string): boolean =>
    declared.length ? declared.includes(key) : Boolean(probe && typeof probe === 'object' && key in probe);

  // Resolve one field per canonical column, letting the first present spelling
  // win, then keep the columns in the canonical export order.
  const first = new Map<string, JsonField>();
  for (const field of JSONL_FIELDS) {
    if (!carries(field.key) || first.has(field.name)) continue;
    first.set(field.name, field);
  }
  const miss = NEED.filter((column) => !first.has(column));
  if (miss.length) throw new Error(name + ' is not a telemetry JSONL (missing ' + miss.join(', ') + ')');

  const take: Columns = {};
  const handles: { field: JsonField; values: Cell[] }[] = [];
  for (const column of CANONICAL_COLUMNS) {
    const field = first.get(column);
    if (!field) continue;
    take[column] = [];
    handles.push({ field, values: take[column] });
  }

  const times = take.time_s;
  let next = 1;
  const total = lines.length;

  function readLine(line: string): void {
    let sample: any;
    try {
      sample = JSON.parse(line);
    } catch {
      return;
    }
    if (!sample || typeof sample !== 'object' || Array.isArray(sample)) return;
    for (const handle of handles) handle.values.push(jsonlCell(sample, handle.field));
  }

  return {
    columns: take,
    get remaining() {
      return total - next;
    },
    step(rows: number) {
      const until = Math.min(total, next + rows);
      for (; next < until; next++) {
        const line = lines[next];
        if (line) readLine(line.charCodeAt(line.length - 1) === 13 ? line.slice(0, -1) : line);
      }
      return next < total;
    },
    finish() {
      if (times.length < 2) throw new Error(name + ' has no driving data');
      return take;
    },
  };
}

/** A JSONL sample key in canonical units; missing and non-finite values are blank. */
function jsonlCell(sample: any, field: JsonField): Cell {
  let raw = sample[field.key];
  if (field.axis !== undefined) {
    raw = Array.isArray(raw)
      ? raw[field.axis]
      : raw && typeof raw === 'object'
        ? (raw[field.axis] ?? raw[String(field.axis)])
        : undefined;
  }
  if (raw === undefined || raw === null) return '';
  if (typeof raw === 'number') return Number.isFinite(raw) ? (field.scale === 1 ? raw : raw * field.scale) : '';
  if (typeof raw === 'boolean') return raw ? 1 : 0;
  if (typeof raw === 'string') {
    if (field.name === 'car_model') return raw;
    const n = Number(raw);
    return raw.trim() !== '' && n === n ? (field.scale === 1 ? n : n * field.scale) : raw;
  }
  // The raw trace recorder writes `car_model` as the game's byte array, which
  // JSON turns into an object of indexes.
  if (field.name === 'car_model') return byteText(raw);
  return '';
}

/** The printable prefix of a byte array or an object keyed by index. */
function byteText(value: any): string {
  const bytes = Array.isArray(value)
    ? value
    : value && typeof value === 'object'
      ? Object.keys(value)
          .sort((a, b) => Number(a) - Number(b))
          .map((key) => value[key])
      : [];
  let out = '';
  for (const byte of bytes) {
    if (typeof byte !== 'number' || byte < 32 || byte >= 127) break;
    out += String.fromCharCode(byte);
  }
  return out;
}

/** Read a whole take now. `openReader` is the same read, in the caller's slices. */
export function readColumns(text: string, name: string): Columns {
  const reader = openReader(text, name);
  while (reader.step(Infinity));
  return reader.finish();
}

/** How many rows one slice reads: a few milliseconds of work per frame. */
export const SLICE = 4096;

/**
 * Read a take in slices, handing the thread back between them, so loading a
 * queue of takes paints the busy line, keeps a tab responsive and lets the game
 * the userscript sits next to keep running. Returns the same columns as
 * `readColumns`, in the same order, from the same reader.
 */
export async function readColumnsInSlices(
  text: string,
  name: string,
  pause: () => Promise<void>,
): Promise<Columns> {
  const reader = openReader(text, name);
  while (reader.step(SLICE)) await pause();
  return reader.finish();
}

export function makeRun(rec: any): any {
  // A file in a shape the plain reader cannot follow is converted once, and the
  // converted text is what gets kept: a saved backup or shared report must not
  // need the loader. A feed take is read as it is, so its own text is kept.
  const seen: { text?: string } = {};
  return buildRun(rec, parse(rec.text, rec.name, seen), seen);
}

/** `makeRun`, reading the take in slices. */
export async function makeRunInSlices(rec: any, pause: () => Promise<void>): Promise<any> {
  const seen: { text?: string } = {};
  return buildRun(rec, await parseInSlices(rec.text, rec.name, seen, pause), seen);
}

/** A parsed take turned into the run the rest of the analyzer works on. */
function buildRun(rec: any, columns: Columns, seen: { text?: string }): any {
  // The reader keeps a few text columns (surfaces, names) beside the numbers;
  // everything that computes reads a numeric column.
  const c = columns as Record<string, number[]>,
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
