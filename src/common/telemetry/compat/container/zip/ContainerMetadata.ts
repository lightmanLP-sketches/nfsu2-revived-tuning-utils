// Metadata (meta.json) of the compressed telemetry ZIP: format identity,
// version, syntax and the metadata columns kept outside the frame table.
import type { TelemetryCell } from '../../format/schema/TelemetrySchema';
import { isInfoColumn } from '../../format/blackbox/InfoColumns';
import { CooperativeWork } from '../../../../async/CooperativeWork';

export const COMPRESSED_FORMAT = 'nfsu2-telemetry';
export const COMPRESSED_V3_VERSION = 3;
export const COMPRESSED_V4_VERSION = 4;
export const COMPRESSED_V3_SYNTAX = 'v3-blackbox';
export const COMPRESSED_V4_SYNTAX = 'v4-blackbox';
export const META_ENTRY = 'meta.json';
export const PARQUET_ENTRY = 'telemetry.parquet';

export interface CompressedMeta {
  format: string;
  version: number;
  syntax?: string;
  rows: number;
  /** derived columns that do not belong in the frame table */
  meta_columns: Record<string, TelemetryCell[]>;
  /** optional take/car facts kept as JSON, separate from frames */
  car_info?: Record<string, unknown>;
}

/** Columns stored in meta.json rather than the Parquet frame table. */
export function isMetaColumn(name: string): boolean {
  return name === 'recorded_at' || name === 'best_lap' || isInfoColumn(name);
}

export function parseContainerMetadata(text: string): CompressedMeta {
  const meta = JSON.parse(text) as CompressedMeta;
  if (!meta || meta.format !== COMPRESSED_FORMAT) {
    throw new Error('unknown compressed telemetry format: ' + String(meta?.format));
  }
  return meta;
}

export function serializeContainerMetadata(meta: CompressedMeta): string {
  return JSON.stringify(meta);
}

const META_CHUNK_CELLS = 8192;

/** JSON-encode metadata in slices so large sparse info_* arrays do not block the game. */
export async function serializeContainerMetadataAsync(
  meta: CompressedMeta,
  work: CooperativeWork = new CooperativeWork(),
): Promise<string> {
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
