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

/** The site's JSONL trace marker in the header line. */
export const JSONL_TRACE = 'rig-telemetry';

/** The first line of a rig-telemetry take, or null for any other file. */
export function jsonlHeader(text: string): any | null {
  const end = text.indexOf('\n');
  const line = (end < 0 ? text : text.slice(0, end)).replace(/\r$/, '').trim();
  if (!line.startsWith('{')) return null;
  try {
    const head = JSON.parse(line);
    return head && typeof head === 'object' && head.trace === JSONL_TRACE ? head : null;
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
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (quoted) {
      if (ch === '"' && line[i + 1] === '"') {
        cell += '"';
        i++;
      } else if (ch === '"') {
        quoted = false;
      } else {
        cell += ch;
      }
    } else if (ch === '"') {
      quoted = true;
    } else if (ch === ',') {
      out.push(cell);
      cell = '';
    } else {
      cell += ch;
    }
  }
  out.push(cell);
  return out;
}

export function numberText(value: number): string {
  const rounded = Math.round(value * 1e6) / 1e6;
  return String(rounded === 0 ? 0 : rounded);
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

  const names = CANONICAL_COLUMNS.filter((target) => source[target] !== undefined);
  for (const target of Object.keys(source)) if (!names.includes(target as any)) names.push(target as any);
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
  private readonly csvSignature: string[];
  private readonly jsonVersion?: number;
  private readonly csvWriteByCanonical = new Map<string, [string, number]>();

  constructor(options: AdapterOptions) {
    this.id = options.id;
    this.version = options.version;
    this.label = options.label;
    this.writeCsvSource = options.writeCsvSource;
    this.writeJsonFields = options.writeJsonFields;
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
    const field = this.writeJsonFields.find((f) => f.name === name);
    return field ? field.key : name;
  }

  /** Reverse map: an external name to the canonical field it supplies. */
  mapExternalName(external: string, encoding: 'csv' | 'jsonl'): string | undefined {
    if (encoding === 'csv') return READ_CSV_SOURCE[external]?.[0];
    return READ_JSON_FIELDS.find((f) => f.key === external)?.name;
  }

  /** True when this adapter recognizes the text as its own version. */
  detect(text: string): boolean {
    const head = jsonlHeader(text);
    if (head) {
      if (this.jsonVersion !== undefined) return head.version === this.jsonVersion;
      const fields: string[] = Array.isArray(head.fields) ? head.fields.map(String) : [];
      const own = this.writeJsonFields.map((f) => f.key);
      return own.some((key) => fields.includes(key));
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
  resolveJsonFields(head: any, lines: string[]): JsonField[] {
    const declared: string[] = Array.isArray(head.fields) ? head.fields.map((key: unknown) => String(key)) : [];
    let probe: unknown = null;
    if (!declared.length) {
      try {
        probe = JSON.parse(lines[1] || '');
      } catch {
        probe = null;
      }
    }
    const carries = (key: string): boolean =>
      declared.length ? declared.includes(key) : Boolean(probe && typeof probe === 'object' && key in probe);
    return resolveJsonFields(carries);
  }

  /** Read any supported text (CSV or JSONL, either naming set) into canonical. */
  read(text: string, sourceName?: string): CanonicalTake {
    const lines = String(text).split(/\r?\n/).filter((line) => line.trim() !== '');
    if (!lines.length) throw new Error((sourceName || 'take') + ' is empty');
    if (jsonlHeader(text)) return this.readJsonl(text, lines, sourceName);
    return this.readCsv(lines, sourceName);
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
    const count = lines.length - 1;
    const out: CanonicalColumns = {};
    for (const column of columns) out[column.name] = new Array<Cell>(count).fill('');
    for (let i = 0; i < count; i++) {
      const cells = splitRow(lines[i + 1]);
      for (const column of columns) {
        out[column.name][i] = cellFromText(cells[column.index] ?? '', column.scale);
      }
    }
    return { columns: out, n: count, sourceName };
  }

  private readJsonl(text: string, lines: string[], sourceName?: string): CanonicalTake {
    const head = jsonlHeader(text);
    if (!head) throw new Error((sourceName || 'take') + ' is not a telemetry JSONL');
    const fields = this.resolveJsonFields(head, lines);
    const declared: string[] = Array.isArray(head.fields) ? head.fields.map((key: unknown) => String(key)) : [];
    let probeKeys: string[] = [];
    if (!declared.length) {
      try {
        const probe = JSON.parse(lines[1] || '');
        if (probe && typeof probe === 'object') probeKeys = Object.keys(probe);
      } catch {
        probeKeys = [];
      }
    }
    for (const key of declared.length ? declared : probeKeys) {
      if (!key.startsWith('info.') || fields.some((field) => field.name === key)) continue;
      fields.push({ key, name: key, scale: 1 });
    }
    const missing = REQUIRED_COLUMNS.filter((name) => !fields.some((field) => field.name === name));
    if (missing.length) {
      throw new Error((sourceName || 'take') + ' is not a telemetry JSONL (missing ' + missing.join(', ') + ')');
    }
    const samples: Record<string, unknown>[] = [];
    for (let i = 1; i < lines.length; i++) {
      const line = lines[i];
      if (!line) continue;
      try {
        const parsed = JSON.parse(line);
        if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) samples.push(parsed);
      } catch {
        // malformed sample skipped
      }
    }
    const out: CanonicalColumns = {};
    for (const field of fields) out[field.name] = [];
    for (const sample of samples) {
      for (const field of fields) out[field.name].push(jsonlCell(sample, field));
    }
    return { columns: out, n: samples.length, sourceName };
  }

  /** Write canonical columns in this adapter's native shape. */
  write(take: CanonicalTake, encoding: 'csv' | 'jsonl'): string {
    if (encoding === 'jsonl') return this.writeJsonl(take);
    return this.writeCsv(take);
  }

  private columnNames(take: CanonicalTake): string[] {
    const names = CANONICAL_COLUMNS.filter((name) => take.columns[name]);
    for (const name of Object.keys(take.columns)) if (!names.includes(name as any)) names.push(name as any);
    return names;
  }

  private writeCsv(take: CanonicalTake): string {
    const names = this.columnNames(take);
    const head = names.map((name) => this.mapName(name, 'csv'));
    const quote = (value: unknown): string => {
      const text = String(value ?? '');
      return /[",\n]/.test(text) ? '"' + text.replace(/"/g, '""') + '"' : text;
    };
    const lines = [head.map(quote).join(',')];
    for (let i = 0; i < take.n; i++) {
      lines.push(
        names
          .map((name) => {
            const [, scale] = this.csvWriteByCanonical.get(name) ?? [name, 1];
            const value = take.columns[name]?.[i];
            const out = typeof value === 'number' && scale !== 1 ? value / scale : value;
            return typeof out === 'number' ? numberText(out) : quote(out);
          })
          .join(','),
      );
    }
    return lines.join('\r\n') + '\r\n';
  }

  private writeJsonl(take: CanonicalTake): string {
    const names = this.columnNames(take);
    const fields: JsonField[] = names.map((name) => {
      const field = this.writeJsonFields.find((f) => f.name === name && f.axis === undefined) ??
        this.writeJsonFields.find((f) => f.name === name);
      return field ?? { key: name, name, scale: 1 };
    });
    const header = {
      trace: JSONL_TRACE,
      version: this.version,
      fields: [...new Set(fields.map((f) => (f.axis === undefined ? f.key : f.key)))],
    };
    const lines = [JSON.stringify(header)];
    for (let i = 0; i < take.n; i++) {
      const sample: Record<string, unknown> = {};
      const arrays = new Map<string, { axis: number; value: unknown }[]>();
      for (const field of fields) {
        const raw = take.columns[field.name]?.[i];
        const value = typeof raw === 'number' && field.scale !== 1 ? raw / field.scale : raw;
        if (field.axis !== undefined) {
          const list = arrays.get(field.key) ?? [];
          list.push({ axis: field.axis, value });
          arrays.set(field.key, list);
        } else {
          sample[field.key] = value;
        }
      }
      for (const [key, list] of arrays) {
        const arr = new Array(Math.max(...list.map((item) => item.axis)) + 1).fill(null);
        for (const item of list) arr[item.axis] = item.value;
        sample[key] = arr;
      }
      lines.push(JSON.stringify(sample));
    }
    return lines.join('\n') + '\n';
  }
}
