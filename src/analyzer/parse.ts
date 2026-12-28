// Reading a take into columns, and turning one into the run object everything
// else works on. Three input shapes are accepted: the Blackbox feed's own
// columns, another logger's session export, and the site's built-in Telemetry recorder `rig-telemetry`
// JSONL. All are read straight from the file — `common/telemetry/compat-in` resolves the
// header names and their scales, so a take no longer has to be rewritten into a
// built-in site Telemetry recorder export first. `toColumns` is still there for the export button, where a
// converted *file* is what is wanted.
import {
  CANONICAL_COLUMNS,
  JSONL_FIELDS,
  jsonlHeader,
  resolveColumns,
  REQUIRED_COLUMNS,
  V4_COLUMNS,
  toColumns,
  type JsonField,
} from '@nfsu2/common/telemetry/compat-in';
import { profiler } from '@nfsu2/common/diag/Profiler';
import {
  applyCalibration,
  applyCalibrationInSlices,
  blankNumericToNull,
  blankNumericToNullInSlices,
  fillOlderTakesInSlices,
  inputKind,
  inputRanges,
  isInfoColumn,
  fillOlderTakes,
  resolveInfoColumns,
  type Calibration,
} from './feed-columns';
import { takeBestLap, takeCarInfos, takeDriver, takeRecordedAt } from './car-info';
import { takeTrackOutline } from './track-outline';
import { canonicalInfoColumn, infoColumnName } from '@nfsu2/common/telemetry/compat/format/blackbox/InfoColumns';
import { DEF } from './settings/defaults';
import { LOST, lostGround, lostGroundInSlices } from './analysis/lost-ground';
import type { CellValue, Run, RunColumns, StoredRun } from './model';
import { SoaTableBuilder } from '@nfsu2/common/telemetry/soa/TelemetryTable';
import type { TelemetryColumns, TelemetryTake } from '@nfsu2/common/telemetry/compat/format/schema/TelemetrySchema';

export const NEED = REQUIRED_COLUMNS;
const DEFAULT_CALIBRATION = DEF as Calibration;

/** The columns the analyzer keeps: the canonical schema plus v4 additions. */
const KEEP = new Set([...CANONICAL_COLUMNS, ...V4_COLUMNS]);

/** One value in a column: a number, a flag as 1/0, or the cell's text. */
export type Cell = CellValue;
/** A take, by canonical column name: dense numeric columns are Float64Array SoA. */
export type Columns = TelemetryColumns;

/** Where one kept column's values go, resolved once per file. */
interface Sink {
  index: number;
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

/** A take rewritten in the site's built-in Telemetry recorder CSV columns, for the export button. */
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
  /** read up to `rows` more rows; true while rows are left */
  step(rows: number): boolean;
  /** the finished take, or the error the file deserves */
  finish(): Columns;
  /** the same, pausing between the columns */
  finishInSlices(pause: () => Promise<void>): Promise<Columns>;
}

const LINES_MEASURED = 40;
const ROWS_SPARE = 1.05;

/** About how many rows a take has, by the length of its first ones. */
function rowsExpected(text: string): number {
  // the first line is the header; the ones after it are short for a take that begins at a standstill
  const begin = text.indexOf('\n') + 1;
  let end = begin;
  let lines = 0;
  while (begin && lines < LINES_MEASURED) {
    const lineBreak = text.indexOf('\n', end);
    if (lineBreak < 0) break;
    end = lineBreak + 1;
    lines++;
  }
  return lines ? Math.ceil((text.length / ((end - begin) / lines)) * ROWS_SPARE) : 0;
}

/** The lines of a text one after the other: splitting a long take at once copies all of it in one go. */
class LineReader {
  /** where the next line begins; past the end when there is none */
  private at = 0;

  constructor(private readonly text: string) {}

  get isDone(): boolean {
    return this.at > this.text.length;
  }

  next(): string {
    const lineBreak = this.text.indexOf('\n', this.at);
    const end = lineBreak < 0 ? this.text.length : lineBreak;
    const line = this.text.slice(this.at, end);
    this.at = end + 1;
    return line;
  }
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
/** Quote-aware CSV split; quoted commas stay inside one cell. */
function splitCsvLine(line: string): string[] {
  const out: string[] = [];
  let cell = '';
  let quoted = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (quoted) {
      if (ch === '"' && line[i + 1] === '"') {
        cell += '"';
        i++;
      } else if (ch === '"') quoted = false;
      else cell += ch;
    } else if (ch === '"') quoted = true;
    else if (ch === ',') {
      out.push(cell);
      cell = '';
    } else cell += ch;
  }
  out.push(cell);
  return out;
}

export function openReader(text: string, name: string): Reader {
  if (jsonlHeader(text)) return openJsonlReader(text, name);
  const nl = text.indexOf('\n');
  const first = (nl < 0 ? text : text.slice(0, nl)).replace(/\r$/, '');
  const head = splitCsvLine(first).map((v) => v.trim());
  const width = head.length;
  // The one place the shapes are reconciled: canonical name, the cell it
  // lives in, and the scale that turns it into metres, seconds, m/s, radians.
  const { columns } = resolveColumns(head);
  const known = new Set(columns.map((column) => column.name));
  const miss = NEED.filter((column) => !known.has(column));
  if (miss.length) throw new Error(name + ' is not a Blackbox recording or a race sheet: it is missing ' + miss.join(', '));

  const builder = new SoaTableBuilder(rowsExpected(text));
  const sinks: (Sink | null)[] = new Array(width).fill(null);
  // Compat resolves every recording/feed column to canonical snake_case names.
  // Only dynamic car-fact `info_*` columns are added beside them.
  const seenName = new Set<string>();
  for (const column of [...columns, ...resolveInfoColumns(head)]) {
    if (seenName.has(column.name)) continue;
    if (!KEEP.has(column.name) && !isInfoColumn(column.name)) continue;
    seenName.add(column.name);
    sinks[column.index] = { index: builder.addColumn(column.name), scale: column.scale };
  }
  const lines = new LineReader(text);
  lines.next();
  let finished: Columns | null = null;

  /** read one whole line, or drop a malformed row from every kept column */
  function readLine(line: string): void {
    const len = line.length;
    // the reader splits on \n, so a \r\n file leaves the \r on every line
    if (len && line.charCodeAt(len - 1) === 13) line = line.slice(0, len - 1);
    builder.beginRow();
    let complete = false;
    if (line.includes('"')) {
      const cells = splitCsvLine(line);
      complete = cells.length === width;
      for (let j = 0; j < width; j++) {
        const sink = sinks[j];
        if (sink !== null) builder.setValue(sink.index, value(cells[j] ?? '', sink.scale));
      }
    } else {
      let from = 0;
      for (let j = 0; j < width; j++) {
        const comma = line.indexOf(',', from);
        const end = comma < 0 ? len : comma;
        const sink = sinks[j];
        if (sink !== null) builder.setValue(sink.index, value(end === from ? '' : line.slice(from, end), sink.scale));
        if (comma < 0) {
          // the line ended on this cell: the row is whole only if it was the last one
          complete = j === width - 1;
          break;
        }
        from = comma + 1;
      }
    }
    if (complete) builder.endRow();
    else builder.abortRow();
  }

  return {
    get columns(): Columns {
      return finished ?? {};
    },
    step(rows: number) {
      for (let row = 0; row < rows && !lines.isDone; row++) {
        const line = lines.next();
        if (line) readLine(line);
      }
      return !lines.isDone;
    },
    finish() {
      if (builder.length < 2) throw new Error(name + ' has no driving data');
      finished = builder.build(name).columns;
      return finished;
    },
    async finishInSlices(pause) {
      if (builder.length < 2) throw new Error(name + ' has no driving data');
      finished = (await builder.buildAsync(name, { checkpoint: pause })).columns;
      return finished;
    },
  };
}

/**
 * The same reader for the built-in site Telemetry recorder `rig-telemetry` JSONL: the header's `fields`
 * decide which canonical columns the file carries, then each line becomes one
 * sample. Unknown keys and malformed lines are skipped, as a CSV row with the
 * wrong cell count is.
 */
function openJsonlReader(text: string, name: string): Reader {
  const lines = new LineReader(text);
  lines.next();
  const head = jsonlHeader(text);
  if (!head) throw new Error(name + ' is not a telemetry JSONL');

  const declared: string[] = Array.isArray(head.fields) ? head.fields.map((key: unknown) => String(key)) : [];
  // A header without a field list is still readable: the first sample's keys
  // say what the file carries.
  let probe: unknown = null;
  if (!declared.length) {
    try {
      const first = new LineReader(text);
      first.next();
      probe = JSON.parse(first.next());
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

  const builder = new SoaTableBuilder(rowsExpected(text));
  const handles: { field: JsonField; index: number }[] = [];
  const seenColumns = new Set<string>();
  for (const column of [...CANONICAL_COLUMNS, ...V4_COLUMNS]) {
    const field = first.get(column);
    if (!field || seenColumns.has(column)) continue;
    seenColumns.add(column);
    handles.push({ field, index: builder.addColumn(column) });
  }

  // Dynamic `info_*` columns and the official header `carInfo` block.
  const headerFacts: Record<string, Cell> = {};
  if (head.carInfo && typeof head.carInfo === 'object' && !Array.isArray(head.carInfo)) {
    const camelToSnake: Record<string, string> = {
      rearShare: 'rear_share', topSpeed: 'top_speed', gearRatios: 'gear_ratios',
      reverseRatio: 'reverse_ratio', finalDrive: 'final_drive', nitrousMax: 'nitrous_max',
      boostMax: 'boost_max',
    };
    const allowed = new Set(['drivetrain', 'rear_share', 'mass', 'power', 'top_speed', 'gears',
      'gear_ratios', 'reverse_ratio', 'final_drive', 'nitrous_max', 'boost_max', 'dyno']);
    const walk = (value: unknown, parts: string[]): void => {
      if (Array.isArray(value)) {
        value.forEach((item, index) => walk(item, [...parts, String(index)]));
        return;
      }
      if (value && typeof value === 'object') {
        const record = value as Record<string, unknown>;
        for (const key of Object.keys(record)) walk(record[key], [...parts, key]);
        return;
      }
      const mapped = parts.map((part, index) => (index === 0 ? camelToSnake[part] ?? part : part));
      const name = mapped[0];
      if (!allowed.has(name)) return;
      if (name === 'dyno' && mapped.length === 2) {
        const key = infoColumnName('dyno.' + mapped[1]);
        headerFacts[key] = typeof value === 'boolean' ? (value ? 'true' : 'false') : String(value);
        return;
      }
      if (name === 'dyno') return;
      const key = infoColumnName(mapped.join('.'));
      headerFacts[key] = typeof value === 'number' ? value : String(value);
    };
    walk(head.carInfo, []);
  }
  const sampleKeys = declared.length ? declared : probe && typeof probe === 'object' ? Object.keys(probe) : [];
  const infoKeys = new Map<string, string>();
  for (const key of sampleKeys) {
    const canonical = canonicalInfoColumn(key);
    if (canonical && !infoKeys.has(canonical)) infoKeys.set(canonical, key);
  }
  for (const key of Object.keys(headerFacts)) if (!infoKeys.has(key)) infoKeys.set(key, key);
  for (const [name, sourceKey] of infoKeys) {
    if (seenColumns.has(name)) continue;
    seenColumns.add(name);
    handles.push({ field: { key: sourceKey, name, scale: 1 }, index: builder.addColumn(name) });
  }

  let row = 0;
  let finished: Columns | null = null;

  function readLine(line: string): void {
    let parsed: unknown;
    try {
      parsed = JSON.parse(line);
    } catch {
      return;
    }
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return;
    const sample = parsed as Record<string, unknown>;
    builder.beginRow();
    for (const handle of handles) {
      if (row === 0 && handle.field.name in headerFacts) {
        builder.setValue(handle.index, headerFacts[handle.field.name]);
      } else {
        builder.setValue(handle.index, jsonlCell(sample, handle.field));
      }
    }
    builder.endRow();
    row++;
  }

  return {
    get columns(): Columns {
      return finished ?? {};
    },
    step(rows: number) {
      for (let read = 0; read < rows && !lines.isDone; read++) {
        const line = lines.next();
        if (line) readLine(line.charCodeAt(line.length - 1) === 13 ? line.slice(0, -1) : line);
      }
      return !lines.isDone;
    },
    finish() {
      if (builder.length < 2) throw new Error(name + ' has no driving data');
      finished = builder.build(name).columns;
      return finished;
    },
    async finishInSlices(pause) {
      if (builder.length < 2) throw new Error(name + ' has no driving data');
      finished = (await builder.buildAsync(name, { checkpoint: pause })).columns;
      return finished;
    },
  };
}

/** A JSONL sample key in canonical units; missing and non-finite values are blank. */
function jsonlCell(sample: Record<string, unknown>, field: JsonField): Cell {
  let raw: unknown = sample[field.key];
  if (field.axis !== undefined) {
    raw = Array.isArray(raw)
      ? raw[field.axis]
      : raw && typeof raw === 'object'
        ? ((raw as Record<string, unknown>)[field.axis] ?? (raw as Record<string, unknown>)[String(field.axis)])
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
function byteText(value: unknown): string {
  const bytes: unknown[] = Array.isArray(value)
    ? value
    : value && typeof value === 'object'
      ? Object.keys(value)
          .sort((a, b) => Number(a) - Number(b))
          .map((key) => (value as Record<string, unknown>)[key])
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

/** How many rows are read before asking whether it is time for a pause: well under a millisecond's work each. */
export const SLICE = 64;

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
  return reader.finishInSlices(pause);
}

export function makeRun(rec: StoredRun, calibration: Calibration = DEFAULT_CALIBRATION, source?: TelemetryTake): Run {
  if (source) return makeRunFromTake(rec, source, calibration);
  // A file in a shape the plain reader cannot follow is converted once, and the
  // converted text is what gets kept: a saved backup or shared report must not
  // need the loader. A feed take is read as it is, so its own text is kept.
  const seen: { text?: string } = {};
  return buildRun(rec, parse(rec.text, rec.name, seen), seen, calibration);
}

function validateTake(rec: StoredRun, take: TelemetryTake): void {
  if (!take || !take.columns || !take.n) throw new Error((rec.name || 'take') + ' has no driving data');
  for (const name of NEED) {
    const column = take.columns[name];
    if (!column || column.length < 2) {
      throw new Error((rec.name || 'take') + ' is missing ' + name);
    }
  }
}

/**
 * A zero-copy analyzer copy of a live take: the record is shallow-copied and
 * only columns that buildRun mutates are copied later (copy-on-write in the
 * transforms), so dense recorder arrays are never cloned just to view a run.
 */
function analyzerColumns(take: TelemetryTake): Columns {
  return { ...take.columns } as Columns;
}

/** Build a run straight from a live take's canonical columns, without CSV text. */
export function makeRunFromTake(rec: StoredRun, take: TelemetryTake, calibration: Calibration = DEFAULT_CALIBRATION): Run {
  validateTake(rec, take);
  const run = buildRun(rec, analyzerColumns(take), {}, calibration, { infoRows: take.infoRows });
  run.sourceTake = take;
  return run;
}

/** Cumulative distance along the track, in slices: gaps over 25 m and lost ground are left out. */
async function distancesInSlices(
  c: RunColumns,
  n: number,
  offTrack: Uint8Array | null,
  pause: () => Promise<void>,
): Promise<number[]> {
  const d = new Array<number>(n).fill(0);
  for (let i = 1; i < n; i++) {
    if (i > 0 && (i & 0x7ff) === 0) await pause();
    const step = Math.hypot(c.pos_x[i] - c.pos_x[i - 1], c.pos_y[i] - c.pos_y[i - 1]);
    d[i] = d[i - 1] + (step < 25 && offTrack?.[i] !== LOST ? step : 0);
  }
  return d;
}

/**
 * Column passes and Run construction in slices, shared by CSV takes and live
 * takes: yields between every chunk so neither the game nor the analyzer UI
 * freezes while a take is prepared.
 */
async function buildRunInSlices(
  rec: StoredRun,
  columns: Columns,
  seen: { text?: string },
  calibration: Calibration,
  options: { prepared?: boolean; infoRows?: number[] },
  pause: () => Promise<void>,
): Promise<Run> {
  const c = columns as unknown as RunColumns;
  if (!options.prepared) await blankNumericToNullInSlices(c, pause);
  await fillOlderTakesInSlices(c, pause);
  const ranges = inputRanges(c);
  await applyCalibrationInSlices(c, calibration, pause);
  const n = c.time_s.length;
  const offTrack = await lostGroundInSlices({ c, n } as unknown as Parameters<typeof lostGroundInSlices>[0], pause);
  const distances = await distancesInSlices(c, n, offTrack, pause);
  return buildRun(rec, columns, seen, calibration, {
    ...options,
    prepared: true,
    calibrated: true,
    ranges,
    offTrack,
    distances,
  });
}

/** Cooperative live-take path: yields between every analyzer column pass. */
export async function makeRunFromTakeInSlices(
  rec: StoredRun,
  take: TelemetryTake,
  calibration: Calibration = DEFAULT_CALIBRATION,
  pause: () => Promise<void> = async () => undefined,
): Promise<Run> {
  const prepare = async (): Promise<Run> => {
    validateTake(rec, take);
    const run = await buildRunInSlices(rec, analyzerColumns(take), {}, calibration, { infoRows: take.infoRows }, pause);
    run.sourceTake = take;
    return run;
  };
  return __PROFILE__ ? profiler.timeAsync('view.buildRun', prepare) : prepare();
}

/** `makeRun`, reading and building the take in slices. */
export async function makeRunInSlices(
  rec: StoredRun,
  pause: () => Promise<void>,
  calibration: Calibration = DEFAULT_CALIBRATION,
): Promise<Run> {
  const seen: { text?: string } = {};
  const columns = await parseInSlices(rec.text, rec.name, seen, pause);
  return buildRunInSlices(rec, columns, seen, calibration, {}, pause);
}

/** A parsed take turned into the run the rest of the analyzer works on. */
function buildRun(
  rec: StoredRun,
  columns: Columns,
  seen: { text?: string },
  fallback: Calibration = DEFAULT_CALIBRATION,
  options: {
    prepared?: boolean;
    calibrated?: boolean;
    infoRows?: number[];
    ranges?: Record<string, [number, number] | null>;
    offTrack?: Uint8Array | null;
    distances?: number[];
  } = {},
): Run {
  // The reader keeps a few text columns (surfaces, names) beside the numbers;
  // everything that computes reads a numeric column.
  const c = columns as unknown as RunColumns,
    n = c.time_s.length;
  if (seen.text) rec = Object.assign({}, rec, { text: seen.text });
  if (!options.prepared) {
    // Every feed column is written on every row; no blank/~ compression to undo.
    // Sparse numeric cells are "no value", not empty text.
    blankNumericToNull(c);
    fillOlderTakes(c);
  }
  // Optional car data (see car-info.ts): metadata first, then every car-fact
  // snapshot; `takeCarInfos` removes all info_* columns from c.
  const recorded_at = takeRecordedAt(c);
  const best_lap = takeBestLap(c);
  const driver = takeDriver(c);
  const outline = takeTrackOutline(c);
  const info_snapshots = takeCarInfos(c, options.infoRows);
  const info = info_snapshots[0]?.info ?? null;
  const ranges = options.ranges ?? inputRanges(c);
  const calibration: Calibration = (rec.calibration as Calibration | undefined) || fallback;
  if (!options.calibrated) applyCalibration(c, calibration);
  const r: Run = {
    id: rec.id,
    name: rec.name,
    text: rec.text,
    setup: rec.setup || {},
    notes: rec.notes || '',
    routeName: rec.routeName || '',
    fin: rec.fin ?? null,
    excl: rec.excl || [],
    why: rec.why || '',
    date: rec.date ?? null,
    trim: rec.trim ?? null,
    info,
    info_snapshots,
    outline,
    recorded_at,
    best_lap,
    driver,
    seen: ranges,
    input: inputKind(c),
    c,
    n,
    car: c.car_model ? String(c.car_model[0]) : 'Unknown car',
    when: null,
    d: [],
    offTrack: null,
    i0: 0,
    restSamples: 0,
    partialStart: false,
    standing: false,
  };
  const when = Date.parse(recorded_at || rec.date || '');
  r.when = isNaN(when) ? null : when;
  // Cumulative distance along the track: gaps over 25 m are left out, and so is what the car
  // did between leaving a place and being put back there, which is no way forward.
  r.offTrack = options.offTrack !== undefined ? options.offTrack : lostGround(r);
  if (options.distances) r.d = options.distances;
  else {
    r.d = new Array<number>(n).fill(0);
    for (let i = 1; i < n; i++) {
      const step = Math.hypot(c.pos_x[i] - c.pos_x[i - 1], c.pos_y[i] - c.pos_y[i - 1]);
      r.d[i] = r.d[i - 1] + (step < 25 && r.offTrack?.[i] !== LOST ? step : 0);
    }
  }
  // FIX 1 (parse): a recorder that starts mid-launch has no standstill prefix.
  // The old findIndex() then returns 0 and the run looks like a standing start,
  // so a clipped lap is scored as the fastest lap of the route.
  const speed = c.speed_mps;
  let start = 0;
  while (start < n && !(speed[start] > 0.5)) start++;
  r.i0 = Math.min(start, n - 1);
  r.restSamples = r.i0; // samples spent at a standstill before the run
  r.partialStart = r.i0 === 0 && speed[0] > 0.5; // already rolling on the first sample
  r.standing = !r.partialStart && r.restSamples >= 5;
  return r;
}

/** The subset of a run that is persisted: derived data is rebuilt on load. */
export const record = (r: Run): StoredRun => ({
  id: r.id,
  name: r.name,
  text: r.text,
  setup: r.setup,
  notes: r.notes,
  routeName: r.routeName,
  fin: r.fin,
  excl: r.excl,
  why: r.why,
  date: r.date,
  trim: r.trim,
});
