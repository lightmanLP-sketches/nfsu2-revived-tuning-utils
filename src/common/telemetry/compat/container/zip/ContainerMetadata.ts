// Metadata (meta.json) of the compressed telemetry ZIP: format identity,
// version, syntax and the metadata columns kept outside the frame table.
import type { TelemetryCell } from '../../format/schema/TelemetrySchema';
import { isInfoColumn } from '../../format/blackbox/InfoColumns';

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
