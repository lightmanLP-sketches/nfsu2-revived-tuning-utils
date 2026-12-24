// The compat adapter abstraction: one class closes reading, writing and name
// mapping for a telemetry version into the canonical type. Every adapter reads
// and writes both CSV and JSONL and accepts both official naming sets (site CSV
// snake_case and rig-telemetry JSONL keys) plus legacy Blackbox feed names.
import {
  CANONICAL_COLUMNS,
  REQUIRED_COLUMNS,
  type CanonicalColumns,
  type CanonicalTake,
  type Cell,
  type Column,
  type JsonField,
  type PreferTable,
  type ResolvedColumns,
  type SourceTable,
} from './canonical';
import { SITE_CSV_SOURCE } from './site-csv';
import { JSONL_FIELDS } from './site-jsonl';
import { BLACKBOX_SOURCE } from './v1-blackbox';
import { CooperativeWork } from '../../async/CooperativeWork';

/** The site's JSONL trace marker in the header line. */
export const JSONL_TRACE = 'rig-telemetry';

/** Parsed rig-telemetry JSONL header line. */
export interface JsonlHeader {
  trace: string;
  version?: number;
  fields?: string[];
  [key: string]: unknown;
}

/** The first line of a rig-telemetry take, or null for any other file. */
export function jsonlHeader(text: string): JsonlHeader | null {
  const end = text.indexOf('\n');
  const line = (end < 0 ? text : text.slice(0, end)).replace(/\r$/, '').trim();
  if (!line.startsWith('{')) return null;
  try {
    const parsed: unknown = JSON.parse(line);
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return null;
    const head = parsed as Record<string, unknown>;
    if (head.trace !== JSONL_TRACE) return null;
    return {
      ...head,
      trace: JSONL_TRACE,
      version: typeof head.version === 'number' ? head.version : undefined,
      fields: Array.isArray(head.fields) ? head.fields.map(String) : undefined,
    };
  } catch {
    return null;
  }
}

/** True when the take is the site's JSONL export, not a CSV. */
export function isJsonl(text: string): boolean {
  return jsonlHeader(text) !== null;
}

/** Quote-aware CSV split, so a name or text with a comma survives. */
export function splitRow(line: string): string[] {
  const out: string[] = [];
  let cell = '';
  let quoted = false;
  for (let charIndex = 0; charIndex < line.length; charIndex++) {
    const character = line[charIndex];
    if (quoted) {
      if (character === '"' && line[charIndex + 1] === '"') {
        cell += '"';
        charIndex++;
      } else if (character === '"') {
        quoted = false;
      } else {
        cell += character;
      }
    } else if (character === '"') {
      quoted = true;
    } else if (character === ',') {
      out.push(cell);
      cell = '';
    } else {
      cell += character;
    }
  }
  out.push(cell);
  return out;
}

export function numberText(value: number): string {
  const rounded = Math.round(value * 1e6) / 1e6;
  return String(rounded === 0 ? 0 : rounded);
}

function quoteCsvCell(value: unknown): string {
  const text = String(value ?? '');
  return /[",\n]/.test(text) ? '"' + text.replace(/"/g, '""') + '"' : text;
}

/** JSONL fields for the flat site CSV spellings (`time_s`, `pos_x`, ...). */
function flatJsonFields(): JsonField[] {
  const out: JsonField[] = [];
  for (const [key, [name, scale]] of Object.entries(SITE_CSV_SOURCE)) {
    out.push({ key, name, scale });
  }
  return out;
}

/** JSONL fields for the legacy Blackbox feed spellings. */
function legacyJsonFields(): JsonField[] {
  const out: JsonField[] = [];
  for (const [key, [name, scale]] of Object.entries(BLACKBOX_SOURCE)) {
    out.push({ key, name, scale });
  }
  return out;
}

/** The union of name sets every adapter accepts when reading. */
export const READ_CSV_SOURCE: SourceTable = {
  ...SITE_CSV_SOURCE,
  ...BLACKBOX_SOURCE,
  // JSONL scalar names also valid as CSV headers
  ...Object.fromEntries(
    JSONL_FIELDS.filter((field) => field.axis === undefined).map((field) => [
      field.key,
      [field.name, field.scale],
    ]),
  ),
};

/** Preferred spelling where two external names feed one canonical column. */
export const READ_PREFER: PreferTable = {
  speed_mps: ['speed_mps', 'speed'],
  time_s: ['time_s', 'time'],
  distance_m: ['distance_m', 'distance'],
  lap_time_s: ['lap_time_s', 'lap_time', 'race.lastLap'],
  progress: ['progress', 'race_progress', 'race.progress'],
  steer_deg: ['steer_deg', 'steer_angle', 'steerAngle'],
  slip_deg: ['slip_deg', 'slip_angle', 'slipAngle'],
};

/** JSONL read fields: JSONL spelling first, then flat site, then legacy. */
export const READ_JSON_FIELDS: JsonField[] = [
  ...JSONL_FIELDS,
  ...flatJsonFields(),
  ...legacyJsonFields(),
];

/** Resolve a CSV header into canonical columns. */
export function resolveCsvColumns(
  head: string[],
  sourceTable: SourceTable = READ_CSV_SOURCE,
  prefer: PreferTable = READ_PREFER,
): ResolvedColumns {
  const index: Record<string, number> = {};
  head.forEach((name, at) => {
    index[name.trim()] = at;
  });

  const source: Record<string, string> = {};
  for (const name of Object.keys(sourceTable)) {
    if (index[name] === undefined) continue;
    const target = sourceTable[name][0];
    if (source[target] === undefined) source[target] = name;
  }
  for (const target of Object.keys(prefer)) {
    for (const name of prefer[target]) {
      if (index[name] !== undefined) {
        source[target] = name;
        break;
      }
    }
  }

  const names: string[] = CANONICAL_COLUMNS.filter((target) => source[target] !== undefined);
  for (const target of Object.keys(source)) if (!names.includes(target)) names.push(target);
  const columns: Column[] = names.map((target) => ({
    name: target,
    index: index[source[target]],
    scale: sourceTable[source[target]]?.[1] ?? 1,
  }));
  return { index, source, columns };
}

/** Resolve the JSONL fields a take carries into canonical columns. */
export function resolveJsonFields(carries: (key: string) => boolean, fields: JsonField[] = READ_JSON_FIELDS): JsonField[] {
  const first = new Map<string, JsonField>();
  for (const field of fields) {
    if (!carries(field.key) || first.has(field.name)) continue;
    first.set(field.name, field);
  }
  return [...first.values()];
}

function cellFromText(text: string, scale: number): Cell {
  const trimmed = text.trim();
  if (trimmed === '') return '';
  const value = Number(trimmed);
  if (Number.isFinite(value)) return scale === 1 ? value : value * scale;
  return trimmed === 'true' ? 1 : trimmed === 'false' ? 0 : text;
}

function byteText(value: unknown): string {
  const bytes: unknown[] = Array.isArray(value)
    ? value
    : value && typeof value === 'object'
      ? Object.keys(value)
          .sort((left, right) => Number(left) - Number(right))
          .map((key) => (value as Record<string, unknown>)[key])
      : [];
  let out = '';
  for (const byte of bytes) {
    if (typeof byte !== 'number' || byte < 32 || byte >= 127) break;
    out += String.fromCharCode(byte);
  }
  return out;
}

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
    const number = Number(raw);
    return raw.trim() !== '' && Number.isFinite(number) ? (field.scale === 1 ? number : number * field.scale) : raw;
  }
  if (field.name === 'car_model') return byteText(raw);
  return '';
}

/** What a version adapter fixes: its identity and its native write shape. */
export interface AdapterOptions {
  id: string;
  version: number;
  label: string;
  /** external names used when writing CSV */
  writeCsvSource: SourceTable;
  /** external keys used when writing JSONL */
  writeJsonFields: JsonField[];
  /** header signature for detecting this version's own CSV */
  csvSignature?: string[];
  /** header predicate for detecting this version's own JSONL */
  jsonVersion?: number;
}

/**
 * Base adapter: the universal read/write behavior plus name mapping. A concrete
 * version only supplies its identity and native write tables.
 */
export class FormatAdapter {
  readonly id: string;
  readonly version: number;
  readonly label: string;
  private readonly writeCsvSource: SourceTable;
  private readonly writeJsonFields: JsonField[];
  private readonly jsonFieldByCanonical = new Map<string, JsonField>();
  private readonly csvSignature: string[];
  private readonly jsonVersion?: number;
  private readonly csvWriteByCanonical = new Map<string, [string, number]>();

  constructor(options: AdapterOptions) {
    this.id = options.id;
    this.version = options.version;
    this.label = options.label;
    this.writeCsvSource = options.writeCsvSource;
    this.writeJsonFields = options.writeJsonFields;
    for (const field of options.writeJsonFields) {
      if (!this.jsonFieldByCanonical.has(field.name)) this.jsonFieldByCanonical.set(field.name, field);
    }
    this.csvSignature = options.csvSignature ?? [];
    this.jsonVersion = options.jsonVersion;
    for (const [external, [canonical, scale]] of Object.entries(options.writeCsvSource)) {
      const previous = this.csvWriteByCanonical.get(canonical);
      if (!previous || (previous[1] !== 1 && scale === 1)) {
        this.csvWriteByCanonical.set(canonical, [external, scale]);
      }
    }
  }

  /** Map an internal canonical name to this version's external writing name. */
  mapName(name: string, encoding: 'csv' | 'jsonl'): string {
    if (encoding === 'csv') {
      return this.csvWriteByCanonical.get(name)?.[0] ?? name;
    }
    return this.jsonFieldByCanonical.get(name)?.key ?? name;
  }

  /** Reverse map: an external name to the canonical field it supplies. */
  mapExternalName(external: string, encoding: 'csv' | 'jsonl'): string | undefined {
    if (encoding === 'csv') return READ_CSV_SOURCE[external]?.[0];
    return READ_JSON_FIELDS.find((field) => field.key === external)?.name;
  }

  /** True when this adapter recognizes the text as its own version. */
  detect(text: string): boolean {
    const head = jsonlHeader(text);
    if (head) {
      if (this.jsonVersion !== undefined) return head.version === this.jsonVersion;
      const fields = head.fields ?? [];
      const ownKeys = this.writeJsonFields.map((field) => field.key);
      return ownKeys.some((key) => fields.includes(key));
    }
    if (!this.csvSignature.length) return false;
    const nl = text.indexOf('\n');
    const first = (nl < 0 ? text : text.slice(0, nl)).replace(/\r$/, '');
    const headCells = splitRow(first).map((v) => v.trim());
    return this.csvSignature.every((name) => headCells.includes(name));
  }

  /** Resolve a CSV header for this adapter's read path. */
  resolveCsvColumns(head: string[]): ResolvedColumns {
    return resolveCsvColumns(head);
  }

  /** Resolve the JSONL fields carried by a take. */
  resolveJsonFields(head: JsonlHeader, lines: string[]): JsonField[] {
    const declared = head.fields ?? [];
    let sampleKeys: string[] = [];
    if (!declared.length) {
      try {
        const probe: unknown = JSON.parse(lines[1] || '');
        if (probe && typeof probe === 'object' && !Array.isArray(probe)) sampleKeys = Object.keys(probe);
      } catch {
        sampleKeys = [];
      }
    }
    const carries = (key: string): boolean =>
      declared.length ? declared.includes(key) : sampleKeys.includes(key);
    return resolveJsonFields(carries);
  }

  /** Read any supported text (CSV or JSONL, either naming set) into canonical. */
  read(text: string, sourceName?: string): CanonicalTake {
    const lines = String(text).split(/\r?\n/).filter((line) => line.trim() !== '');
    if (!lines.length) throw new Error((sourceName || 'take') + ' is empty');
    if (jsonlHeader(text)) return this.readJsonl(text, lines, sourceName);
    return this.readCsv(lines, sourceName);
  }

  /** Cooperative read used by page-side saves so long takes keep the game responsive. */
  async readAsync(
    text: string,
    sourceName?: string,
    work: CooperativeWork = new CooperativeWork(),
  ): Promise<CanonicalTake> {
    const lines = String(text).split(/\r?\n/).filter((line) => line.trim() !== '');
    if (!lines.length) throw new Error((sourceName || 'take') + ' is empty');
    await work.checkpoint();
    if (jsonlHeader(text)) return this.readJsonlAsync(text, lines, sourceName, work);
    return this.readCsvAsync(lines, sourceName, work);
  }

  private async readCsvAsync(lines: string[], sourceName: string | undefined, work: CooperativeWork): Promise<CanonicalTake> {
    if (lines.length < 2) throw new Error((sourceName || 'take') + ' has no driving data');
    const head = splitRow(lines[0]).map((name) => name.trim());
    const { source, columns } = resolveCsvColumns(head);
    for (let index = 0; index < head.length; index++) {
      const name = head[index];
      if (!name.startsWith('info.') || columns.some((column) => column.name === name)) continue;
      columns.push({ name, index, scale: 1 });
      source[name] = name;
    }
    const missing = REQUIRED_COLUMNS.filter((name) => !source[name]);
    if (missing.length) {
      throw new Error((sourceName || 'take') + ' is not a telemetry CSV (missing ' + missing.join(', ') + ')');
    }
    const rowCount = lines.length - 1;
    const columnsByName: CanonicalColumns = {};
    for (const column of columns) columnsByName[column.name] = new Array<Cell>(rowCount).fill('');
    for (let rowIndex = 0; rowIndex < rowCount; rowIndex++) {
      const cells = splitRow(lines[rowIndex + 1]);
      for (const column of columns) {
        columnsByName[column.name][rowIndex] = cellFromText(cells[column.index] ?? '', column.scale);
      }
      if ((rowIndex & 0x3F) === 0) await work.checkpoint();
    }
    await work.checkpoint(true);
    return { columns: columnsByName, n: rowCount, sourceName };
  }

  private async readJsonlAsync(
    text: string,
    lines: string[],
    sourceName: string | undefined,
    work: CooperativeWork,
  ): Promise<CanonicalTake> {
    const head = jsonlHeader(text);
    if (!head) throw new Error((sourceName || 'take') + ' is not a telemetry JSONL');
    const fields = this.resolveJsonFields(head, lines);
    const declared = head.fields ?? [];
    let sampleKeys: string[] = [];
    if (!declared.length) {
      try {
        const probe: unknown = JSON.parse(lines[1] || '');
        if (probe && typeof probe === 'object' && !Array.isArray(probe)) sampleKeys = Object.keys(probe);
      } catch {
        sampleKeys = [];
      }
    }
    for (const key of declared.length ? declared : sampleKeys) {
      if (!key.startsWith('info.') || fields.some((field) => field.name === key)) continue;
      fields.push({ key, name: key, scale: 1 });
    }
    const missing = REQUIRED_COLUMNS.filter((name) => !fields.some((field) => field.name === name));
    if (missing.length) {
      throw new Error((sourceName || 'take') + ' is not a telemetry JSONL (missing ' + missing.join(', ') + ')');
    }
    const samples: Record<string, unknown>[] = [];
    for (let lineIndex = 1; lineIndex < lines.length; lineIndex++) {
      const line = lines[lineIndex];
      if (!line) continue;
      try {
        const parsed: unknown = JSON.parse(line);
        if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
          samples.push(parsed as Record<string, unknown>);
        }
      } catch {
        // malformed sample skipped
      }
      if ((lineIndex & 0x3F) === 0) await work.checkpoint();
    }
    const columns: CanonicalColumns = {};
    for (const field of fields) columns[field.name] = [];
    for (let sampleIndex = 0; sampleIndex < samples.length; sampleIndex++) {
      const sample = samples[sampleIndex];
      for (const field of fields) columns[field.name].push(jsonlCell(sample, field));
      if ((sampleIndex & 0x3F) === 0) await work.checkpoint();
    }
    await work.checkpoint(true);
    return { columns, n: samples.length, sourceName };
  }

  private readCsv(lines: string[], sourceName?: string): CanonicalTake {
    if (lines.length < 2) throw new Error((sourceName || 'take') + ' has no driving data');
    const head = splitRow(lines[0]).map((name) => name.trim());
    const { source, columns } = resolveCsvColumns(head);
    // `info.*` car-fact columns are dynamic and kept by prefix.
    for (let index = 0; index < head.length; index++) {
      const name = head[index];
      if (!name.startsWith('info.') || columns.some((column) => column.name === name)) continue;
      columns.push({ name, index, scale: 1 });
      source[name] = name;
    }
    const missing = REQUIRED_COLUMNS.filter((name) => !source[name]);
    if (missing.length) {
      throw new Error((sourceName || 'take') + ' is not a telemetry CSV (missing ' + missing.join(', ') + ')');
    }
    const rowCount = lines.length - 1;
    const columnsByName: CanonicalColumns = {};
    for (const column of columns) columnsByName[column.name] = new Array<Cell>(rowCount).fill('');
    for (let rowIndex = 0; rowIndex < rowCount; rowIndex++) {
      const cells = splitRow(lines[rowIndex + 1]);
      for (const column of columns) {
        columnsByName[column.name][rowIndex] = cellFromText(cells[column.index] ?? '', column.scale);
      }
    }
    return { columns: columnsByName, n: rowCount, sourceName };
  }

  private readJsonl(text: string, lines: string[], sourceName?: string): CanonicalTake {
    const head = jsonlHeader(text);
    if (!head) throw new Error((sourceName || 'take') + ' is not a telemetry JSONL');
    const fields = this.resolveJsonFields(head, lines);
    const declared = head.fields ?? [];
    let sampleKeys: string[] = [];
    if (!declared.length) {
      try {
        const probe: unknown = JSON.parse(lines[1] || '');
        if (probe && typeof probe === 'object' && !Array.isArray(probe)) sampleKeys = Object.keys(probe);
      } catch {
        sampleKeys = [];
      }
    }
    for (const key of declared.length ? declared : sampleKeys) {
      if (!key.startsWith('info.') || fields.some((field) => field.name === key)) continue;
      fields.push({ key, name: key, scale: 1 });
    }
    const missing = REQUIRED_COLUMNS.filter((name) => !fields.some((field) => field.name === name));
    if (missing.length) {
      throw new Error((sourceName || 'take') + ' is not a telemetry JSONL (missing ' + missing.join(', ') + ')');
    }
    const samples: Record<string, unknown>[] = [];
    for (let lineIndex = 1; lineIndex < lines.length; lineIndex++) {
      const line = lines[lineIndex];
      if (!line) continue;
      try {
        const parsed: unknown = JSON.parse(line);
        if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
          samples.push(parsed as Record<string, unknown>);
        }
      } catch {
        // malformed sample skipped
      }
    }
    const columns: CanonicalColumns = {};
    for (const field of fields) columns[field.name] = [];
    for (const sample of samples) {
      for (const field of fields) columns[field.name].push(jsonlCell(sample, field));
    }
    return { columns, n: samples.length, sourceName };
  }

  /** Write canonical columns in this adapter's native shape. */
  write(take: CanonicalTake, encoding: 'csv' | 'jsonl'): string {
    if (encoding === 'jsonl') return this.writeJsonl(take);
    return this.writeCsv(take);
  }

  /** Cooperative write used by page-side saves so long takes keep the game responsive. */
  async writeAsync(
    take: CanonicalTake,
    encoding: 'csv' | 'jsonl',
    work: CooperativeWork = new CooperativeWork(),
  ): Promise<string> {
    if (encoding === 'jsonl') return this.writeJsonlAsync(take, work);
    return this.writeCsvAsync(take, work);
  }

  private columnNames(take: CanonicalTake): string[] {
    const names: string[] = CANONICAL_COLUMNS.filter((name) => take.columns[name]);
    for (const name of Object.keys(take.columns)) if (!names.includes(name)) names.push(name);
    return names;
  }

  private csvRow(take: CanonicalTake, names: string[], rowIndex: number): string {
    return names
      .map((name) => {
        const [, scale] = this.csvWriteByCanonical.get(name) ?? [name, 1];
        const value = take.columns[name]?.[rowIndex];
        const out = typeof value === 'number' && scale !== 1 ? value / scale : value;
        return typeof out === 'number' ? numberText(out) : quoteCsvCell(out);
      })
      .join(',');
  }

  private writeCsv(take: CanonicalTake): string {
    const names = this.columnNames(take);
    const head = names.map((name) => this.mapName(name, 'csv'));
    const lines = [head.map(quoteCsvCell).join(',')];
    for (let rowIndex = 0; rowIndex < take.n; rowIndex++) {
      lines.push(this.csvRow(take, names, rowIndex));
    }
    return lines.join('\r\n') + '\r\n';
  }

  private async writeCsvAsync(take: CanonicalTake, work: CooperativeWork): Promise<string> {
    const names = this.columnNames(take);
    const head = names.map((name) => this.mapName(name, 'csv'));
    const lines = [head.map(quoteCsvCell).join(',')];
    for (let rowIndex = 0; rowIndex < take.n; rowIndex++) {
      lines.push(this.csvRow(take, names, rowIndex));
      if ((rowIndex & 0xFF) === 0) await work.checkpoint();
    }
    await work.checkpoint(true);
    return lines.join('\r\n') + '\r\n';
  }

  private jsonlWritePlan(take: CanonicalTake): { header: JsonlHeader; fields: JsonField[] } {
    const names = this.columnNames(take);
    const fields: JsonField[] = names.map((name) => {
      const field = this.writeJsonFields.find((item) => item.name === name && item.axis === undefined)
        ?? this.writeJsonFields.find((item) => item.name === name);
      return field ?? { key: name, name, scale: 1 };
    });
    const header: JsonlHeader = {
      trace: JSONL_TRACE,
      version: this.version,
      fields: [...new Set(fields.map((field) => field.key))],
    };
    return { header, fields };
  }

  private jsonlSample(take: CanonicalTake, fields: JsonField[], rowIndex: number): Record<string, unknown> {
    const sample: Record<string, unknown> = {};
    const arrays = new Map<string, { axis: number; value: unknown }[]>();
    for (const field of fields) {
      const raw = take.columns[field.name]?.[rowIndex];
      const value = typeof raw === 'number' && field.scale !== 1 ? raw / field.scale : raw;
      if (field.axis !== undefined) {
        const values = arrays.get(field.key) ?? [];
        values.push({ axis: field.axis, value });
        arrays.set(field.key, values);
      } else {
        sample[field.key] = value;
      }
    }
    for (const [key, values] of arrays) {
      const array = new Array(Math.max(...values.map((item) => item.axis)) + 1).fill(null);
      for (const item of values) array[item.axis] = item.value;
      sample[key] = array;
    }
    return sample;
  }

  private writeJsonl(take: CanonicalTake): string {
    const { header, fields } = this.jsonlWritePlan(take);
    const lines = [JSON.stringify(header)];
    for (let rowIndex = 0; rowIndex < take.n; rowIndex++) {
      lines.push(JSON.stringify(this.jsonlSample(take, fields, rowIndex)));
    }
    return lines.join('\n') + '\n';
  }

  private async writeJsonlAsync(take: CanonicalTake, work: CooperativeWork): Promise<string> {
    const { header, fields } = this.jsonlWritePlan(take);
    const lines = [JSON.stringify(header)];
    for (let rowIndex = 0; rowIndex < take.n; rowIndex++) {
      lines.push(JSON.stringify(this.jsonlSample(take, fields, rowIndex)));
      if ((rowIndex & 0xFF) === 0) await work.checkpoint();
    }
    await work.checkpoint(true);
    return lines.join('\n') + '\n';
  }
}
