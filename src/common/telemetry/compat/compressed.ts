// Compressed telemetry format: a standard ZIP container with two files:
//   meta.json         format version, take/car metadata and info.* snapshots
//   telemetry.parquet canonical frames as Apache Parquet
// Real, widely supported formats only; lossless round-trip to canonical.
import { strFromU8, strToU8, unzipSync, zipSync, Zip, ZipDeflate } from 'fflate';
import { parquetReadObjects } from 'hyparquet';
import { ByteWriter, parquetWrite, parquetWriteBuffer, type ColumnSource } from 'hyparquet-writer';
import {
  CANONICAL_COLUMNS,
  REQUIRED_COLUMNS,
  type CanonicalColumns,
  type CanonicalTake,
  type Cell,
} from './canonical';
import { FormatAdapter, jsonlHeader } from './adapter';
import { CooperativeWork, encodeUtf8Async } from '../../async/CooperativeWork';

export const COMPRESSED_FORMAT = 'nfsu2-telemetry';
export const COMPRESSED_VERSION = 3;
export const COMPRESSED_SYNTAX = 'v3-blackbox';
export const META_ENTRY = 'meta.json';
export const PARQUET_ENTRY = 'telemetry.parquet';

const ZIP_LEVEL = 6;
const ZIP_CHUNK_BYTES = 64 * 1024;
const COLUMN_CHUNK_CELLS = 65536;
const META_CHUNK_CELLS = 8192;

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

class YieldingByteWriter extends ByteWriter {
  constructor(private readonly work: CooperativeWork) {
    super();
  }

  flush(): void | Promise<void> {
    return this.work.flush();
  }
}

async function columnTypeAsync(values: Cell[], work: CooperativeWork): Promise<'DOUBLE' | 'STRING'> {
  let sawNumber = false;
  for (let index = 0; index < values.length; index++) {
    const value = toParquetCell(values[index]);
    if (value !== null && value !== '') {
      if (typeof value === 'number' && Number.isFinite(value)) {
        sawNumber = true;
      } else {
        return 'STRING';
      }
    }
    if ((index & (COLUMN_CHUNK_CELLS - 1)) === 0) await work.checkpoint();
  }
  return sawNumber ? 'DOUBLE' : 'STRING';
}

async function writeParquetAsync(
  take: CanonicalTake,
  names: string[] | undefined,
  work: CooperativeWork,
): Promise<ArrayBuffer> {
  const cols = names ?? Object.keys(take.columns);
  const frameNames = cols.filter((name) => take.columns[name] && !isMetaColumn(name));
  const columnData: ColumnSource[] = [];
  for (const name of frameNames) {
    const values = take.columns[name];
    const type = await columnTypeAsync(values, work);
    const data = new Array<number | string | null>(values.length);
    for (let index = 0; index < values.length; index++) {
      const cell = toParquetCell(values[index]);
      data[index] = cell === null ? null : type === 'DOUBLE' ? Number(cell) : String(cell);
      if ((index & (COLUMN_CHUNK_CELLS - 1)) === 0) await work.checkpoint();
    }
    await work.checkpoint();
    columnData.push({ name, data, type });
  }
  if (!columnData.length) throw new Error('compressed take has no frame columns');
  const writer = new YieldingByteWriter(work);
  await parquetWrite({
    writer,
    columnData,
    kvMetadata: [
      { key: 'nfsu2.format', value: COMPRESSED_FORMAT },
      { key: 'nfsu2.version', value: String(COMPRESSED_VERSION) },
    ],
    rowGroupSize: [1000, 100000],
  });
  return writer.getBuffer() as ArrayBuffer;
}

async function serializeMetaAsync(meta: CompressedMeta, work: CooperativeWork): Promise<string> {
  const parts: string[] = ['{'];
  let firstField = true;
  for (const key of Object.keys(meta) as Array<keyof CompressedMeta>) {
    if (key === 'meta_columns') continue;
    const value = meta[key];
    if (value === undefined) continue;
    if (!firstField) parts.push(',');
    firstField = false;
    parts.push(JSON.stringify(key) + ':' + JSON.stringify(value));
    await work.checkpoint();
  }
  const metaColumns = meta.meta_columns;
  if (metaColumns !== undefined) {
    if (!firstField) parts.push(',');
    parts.push('"meta_columns":{');
    let firstColumn = true;
    for (const [name, values] of Object.entries(metaColumns)) {
      if (!firstColumn) parts.push(',');
      firstColumn = false;
      parts.push(JSON.stringify(name) + ':[');
      for (let offset = 0; offset < values.length; offset += META_CHUNK_CELLS) {
        work.throwIfCancelled();
        const encoded = JSON.stringify(values.slice(offset, offset + META_CHUNK_CELLS));
        const inner = encoded.slice(1, -1);
        if (offset > 0 && inner) parts.push(',');
        if (inner) parts.push(inner);
        await work.checkpoint();
      }
      parts.push(']');
      await work.checkpoint();
    }
    parts.push('}');
  }
  parts.push('}');
  return parts.join('');
}

async function serializeZipAsync(files: Record<string, Uint8Array>, work: CooperativeWork): Promise<Uint8Array> {
  const chunks: Uint8Array[] = [];
  let failure: Error | null = null;
  const archive = new Zip((error, data) => {
    if (error) {
      failure = error as Error;
      return;
    }
    if (data && data.length) chunks.push(data);
  });
  for (const [name, bytes] of Object.entries(files)) {
    work.throwIfCancelled();
    const entry = new ZipDeflate(name, { level: ZIP_LEVEL });
    archive.add(entry);
    if (failure) throw failure;
    if (!bytes.length) {
      entry.push(new Uint8Array(0), true);
    } else {
      for (let offset = 0; offset < bytes.length; offset += ZIP_CHUNK_BYTES) {
        work.throwIfCancelled();
        const end = Math.min(bytes.length, offset + ZIP_CHUNK_BYTES);
        entry.push(bytes.subarray(offset, end), end === bytes.length);
        if (failure) throw failure;
        await work.checkpoint();
      }
    }
    await work.checkpoint();
    if (failure) throw failure;
  }
  archive.end();
  if (failure) throw failure;
  let total = 0;
  for (const chunk of chunks) total += chunk.length;
  const output = new Uint8Array(total);
  let writeAt = 0;
  for (const chunk of chunks) {
    output.set(chunk, writeAt);
    writeAt += chunk.length;
    await work.checkpoint();
  }
  return output;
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
    { level: ZIP_LEVEL },
  );
}

/** Cooperative version of writeZip: yields between columns, Parquet pages and ZIP chunks. */
export async function writeZipAsync(
  take: CanonicalTake,
  work: CooperativeWork = new CooperativeWork(),
): Promise<Uint8Array> {
  const metaColumns: Record<string, Cell[]> = {};
  for (const name of Object.keys(take.columns)) {
    if (isMetaColumn(name)) metaColumns[name] = take.columns[name].slice();
    await work.checkpoint();
  }
  const meta: CompressedMeta = {
    format: COMPRESSED_FORMAT,
    version: COMPRESSED_VERSION,
    syntax: COMPRESSED_SYNTAX,
    rows: take.n,
    meta_columns: metaColumns,
  };
  const metaText = await serializeMetaAsync(meta, work);
  const metaBytes = await encodeUtf8Async(metaText, work);
  const parquet = new Uint8Array(await writeParquetAsync(take, undefined, work));
  await work.checkpoint();
  return serializeZipAsync(
    {
      [META_ENTRY]: metaBytes,
      [PARQUET_ENTRY]: parquet,
    },
    work,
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
