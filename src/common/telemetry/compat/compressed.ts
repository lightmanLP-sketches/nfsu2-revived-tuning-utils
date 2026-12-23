// Compressed telemetry format: a standard ZIP container with two files:
//   meta.json         format version, take/car metadata and info.* snapshots
//   telemetry.parquet canonical frames as Apache Parquet
// Real, widely supported formats only; lossless round-trip to canonical.
import { strFromU8, strToU8, unzipSync, zipSync } from 'fflate';
import { parquetReadObjects } from 'hyparquet';
import { parquetWriteBuffer } from 'hyparquet-writer';
import {
  CANONICAL_COLUMNS,
  REQUIRED_COLUMNS,
  type CanonicalColumns,
  type CanonicalTake,
  type Cell,
} from './canonical';
import { FormatAdapter, jsonlHeader } from './adapter';

export const COMPRESSED_FORMAT = 'nfsu2-telemetry';
export const COMPRESSED_VERSION = 3;
export const COMPRESSED_SYNTAX = 'v3-blackbox';
export const META_ENTRY = 'meta.json';
export const PARQUET_ENTRY = 'telemetry.parquet';

interface CompressedMeta {
  format: string;
  version: number;
  syntax?: string;
  rows: number;
  /** derived from canonical columns that do not belong in the frame table */
  meta_columns: Record<string, Cell[]>;
  /** optional take/car facts (kept as JSON, separate from frames) */
  car_info?: Record<string, unknown>;
}

/** Columns stored in meta.json rather than the Parquet frame table. */
export function isMetaColumn(name: string): boolean {
  return name === 'recorded_at' || name === 'best_lap' || name.startsWith('info.');
}

function toParquetCell(value: Cell | null | undefined): number | string | null {
  if (value === undefined || value === null || value === '') return null;
  return value;
}

function fromParquetCell(value: unknown): Cell {
  if (value === null || value === undefined) return '';
  if (typeof value === 'number' || typeof value === 'string') return value;
  if (typeof value === 'boolean') return value ? 1 : 0;
  if (typeof value === 'bigint') return Number(value);
  return String(value);
}

function columnType(data: (Cell | null)[]): 'DOUBLE' | 'STRING' {
  let sawNumber = false;
  for (const value of data) {
    if (value === null || value === '') continue;
    if (typeof value === 'number' && Number.isFinite(value)) {
      sawNumber = true;
      continue;
    }
    return 'STRING';
  }
  return sawNumber ? 'DOUBLE' : 'STRING';
}

/** Write canonical columns as a standard Parquet buffer. */
export function writeParquet(take: CanonicalTake, names?: string[]): ArrayBuffer {
  const cols = names ?? Object.keys(take.columns);
  const columnData = cols
    .filter((name) => take.columns[name] && !isMetaColumn(name))
    .map((name) => {
      const data = take.columns[name].map(toParquetCell);
      const type = columnType(data);
      return {
        name,
        data: type === 'DOUBLE' ? data.map((v) => (v === null ? null : Number(v))) : data.map((v) => (v === null ? null : String(v))),
        type,
      };
    });
  if (!columnData.length) throw new Error('compressed take has no frame columns');
  return parquetWriteBuffer({
    columnData,
    kvMetadata: [
      { key: 'nfsu2.format', value: COMPRESSED_FORMAT },
      { key: 'nfsu2.version', value: String(COMPRESSED_VERSION) },
    ],
    rowGroupSize: [1000, 100000],
  });
}

/** Read a standard Parquet buffer back into canonical columns. */
export async function readParquet(bytes: ArrayBuffer): Promise<CanonicalColumns> {
  const rows = (await parquetReadObjects({ file: bytes })) as Record<string, unknown>[];
  const out: CanonicalColumns = {};
  for (const row of rows) {
    for (const name of Object.keys(row)) {
      if (!out[name]) out[name] = [];
      out[name].push(fromParquetCell(row[name]));
    }
  }
  return out;
}

/** Serialize a take into the ZIP container (meta.json + telemetry.parquet). */
export function writeZip(take: CanonicalTake): Uint8Array {
  const metaColumns: Record<string, Cell[]> = {};
  for (const name of Object.keys(take.columns)) {
    if (isMetaColumn(name)) metaColumns[name] = take.columns[name].slice();
  }
  const meta: CompressedMeta = {
    format: COMPRESSED_FORMAT,
    version: COMPRESSED_VERSION,
    syntax: COMPRESSED_SYNTAX,
    rows: take.n,
    meta_columns: metaColumns,
  };
  const parquet = new Uint8Array(writeParquet(take));
  return zipSync(
    {
      [META_ENTRY]: strToU8(JSON.stringify(meta)),
      [PARQUET_ENTRY]: parquet,
    },
    { level: 6 },
  );
}

async function parseZip(files: Record<string, Uint8Array>): Promise<CanonicalTake> {
  const metaBytes = files[META_ENTRY];
  const parquetBytes = files[PARQUET_ENTRY];
  if (!metaBytes || !parquetBytes) throw new Error('compressed take is missing meta.json or telemetry.parquet');
  const meta = JSON.parse(strFromU8(metaBytes)) as CompressedMeta;
  if (meta.format !== COMPRESSED_FORMAT) throw new Error('unknown compressed telemetry format: ' + meta.format);
  const buffer = parquetBytes.buffer.slice(parquetBytes.byteOffset, parquetBytes.byteOffset + parquetBytes.byteLength) as ArrayBuffer;
  const frames = await readParquet(buffer);
  const columns: CanonicalColumns = {};
  // order: canonical first, then any extra columns (meta columns rebuild last)
  for (const name of CANONICAL_COLUMNS) {
    if (isMetaColumn(name)) continue;
    if (frames[name]) columns[name] = frames[name];
  }
  for (const name of Object.keys(frames)) {
    if (!columns[name] && !isMetaColumn(name)) columns[name] = frames[name];
  }
  for (const [name, values] of Object.entries(meta.meta_columns ?? {})) columns[name] = values;
  const missing = REQUIRED_COLUMNS.filter((name) => !columns[name]);
  if (missing.length) throw new Error('compressed telemetry is missing ' + missing.join(', '));
  const rowCount = typeof meta.rows === 'number' ? meta.rows : columns.time_s.length;
  return { columns, n: rowCount };
}

/** Parse a ZIP container back into a canonical take. */
export async function readZip(input: Uint8Array | ArrayBuffer): Promise<CanonicalTake> {
  const bytes = input instanceof Uint8Array ? input : new Uint8Array(input);
  return parseZip(unzipSync(bytes));
}

/**
 * Read a ZIP file if it is our compressed telemetry (meta.json + telemetry.parquet);
 * return null for any other ZIP (for example an analyzer settings backup).
 */
export async function readZipIfCompressed(input: Uint8Array | ArrayBuffer): Promise<CanonicalTake | null> {
  if (!isZip(input)) return null;
  let files: Record<string, Uint8Array>;
  try {
    files = unzipSync(input instanceof Uint8Array ? input : new Uint8Array(input));
  } catch {
    return null;
  }
  if (!files[META_ENTRY] || !files[PARQUET_ENTRY]) return null;
  return parseZip(files);
}

/** Text adapter over the binary ZIP container, for the format registry/UI. */
export class CompressedAdapter extends FormatAdapter {
  constructor() {
    super({
      id: 'compressed',
      version: COMPRESSED_VERSION,
      label: 'Compressed telemetry (ZIP: meta.json + telemetry.parquet)',
      writeCsvSource: {},
      writeJsonFields: [],
      csvSignature: [],
    });
  }

  detect(text: string): boolean {
    // binary zip cannot be detected from a text snapshot; the caller uses isZip.
    return false;
  }
}

export const compressedAdapter = new CompressedAdapter();

/** True when the bytes start with the ZIP local file header (PK\x03\x04). */
export function isZip(bytes: Uint8Array | ArrayBuffer): boolean {
  const view = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
  return view.length >= 4 && view[0] === 0x50 && view[1] === 0x4b && view[2] === 0x03 && view[3] === 0x04;
}

export { jsonlHeader };
