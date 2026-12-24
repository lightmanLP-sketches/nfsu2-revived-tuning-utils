// Compat facade: every supported telemetry shape through container, format and
// pipeline layers. Old adapter exports are kept as thin compatibility wrappers.
import { FormatAdapter } from './CompatFormatAdapter';
import { blackboxV1CsvPipeline } from './pipeline/blackbox/v1/BlackboxV1CsvPipeline';
import { blackboxV1JsonlPipeline } from './pipeline/blackbox/v1/BlackboxV1JsonlPipeline';
import { blackboxV2CsvPipeline } from './pipeline/blackbox/v2/BlackboxV2CsvPipeline';
import { blackboxV2JsonlPipeline } from './pipeline/blackbox/v2/BlackboxV2JsonlPipeline';
import { blackboxV3CsvPipeline } from './pipeline/blackbox/v3/BlackboxV3CsvPipeline';
import { blackboxV3JsonlPipeline } from './pipeline/blackbox/v3/BlackboxV3JsonlPipeline';
import { blackboxV4CsvPipeline } from './pipeline/blackbox/v4/BlackboxV4CsvPipeline';
import { blackboxV4JsonlPipeline } from './pipeline/blackbox/v4/BlackboxV4JsonlPipeline';
import { siteTelemetryCsvV1Pipeline } from './pipeline/site/telemetry/csv/v1/SiteTelemetryCsvV1Pipeline';
import { siteTelemetryJsonlV7Pipeline } from './pipeline/site/telemetry/jsonl/v7/SiteTelemetryJsonlV7Pipeline';
import { sourceTableToJsonFields } from './format/FieldMapping';
import { READ_JSON_FIELDS, READ_CSV_SOURCE, READ_PREFER } from './format/ReadFieldSets';
import { BLACKBOX_SOURCE } from './format/blackbox/v1/BlackboxV1SourceTable';
import { V2_BLACKBOX_SOURCE, EXTRA_SOURCE_V2 } from './format/blackbox/v2/BlackboxV2SourceTable';
import { V3_BLACKBOX_SOURCE, BLACKBOX_EXTRAS_V3 } from './format/blackbox/v3/BlackboxV3SourceTable';
import { SITE_TELEMETRY_CSV_V1_SOURCE } from './format/site/telemetry/csv/v1/SiteTelemetryCsvV1SourceTable';
import { SITE_JSONL_V7 } from './format/site/telemetry/jsonl/SiteTelemetryJsonlFields';
import { V4_JSONL_WRITE_FIELDS } from './format/blackbox/v4/BlackboxV4JsonlFormat';
import {
  compressedV3BlackboxZipPipeline,
  compressedV4BlackboxZipPipeline,
  telemetryPipelines,
} from './pipeline/TelemetryPipelineRegistry';
import { isZip } from './container/zip/TelemetryZipContainer';
import { splitCsvRow } from './container/csv/CsvContainer';
import { CooperativeWork } from '../../async/CooperativeWork';
import type { TelemetryTake } from './format/schema/TelemetrySchema';

export * from './format/schema/TelemetrySchema';
export * from '../../async/CooperativeWork';
export * from './format/FieldMapping';
export * from './format/FormatDescriptor';
export * from './format/ReadFieldSets';
export * from './container/TelemetryContainer';
export * from './container/csv/CsvContainer';
export * from './container/jsonl/JsonlContainer';
export * from './container/json/JsonDocumentContainer';
export * from './container/zip/TelemetryZipContainer';
export * from './container/zip/ContainerMetadata';
export * from './container/zip/ParquetFrameTable';
export * from './format/blackbox/v1/BlackboxV1SourceTable';
export * from './format/blackbox/v1/BlackboxV1Format';
export * from './format/blackbox/v2/BlackboxV2SourceTable';
export * from './format/blackbox/v2/BlackboxV2Format';
export * from './format/blackbox/v3/BlackboxV3SourceTable';
export * from './format/blackbox/v3/BlackboxV3Format';
export * from './format/blackbox/v4/BlackboxV4SourceTable';
export * from './format/blackbox/v4/BlackboxV4CsvFormat';
export * from './format/blackbox/v4/BlackboxV4JsonlFormat';
export * from './format/site/telemetry/csv/v1/SiteTelemetryCsvV1SourceTable';
export * from './format/site/telemetry/csv/v1/SiteTelemetryCsvV1Format';
export * from './format/site/telemetry/jsonl/SiteTelemetryJsonlFields';
export * from './format/site/telemetry/jsonl/v7/SiteTelemetryJsonlV7Format';
export * from './format/site/telemetry/jsonl/v8/SiteTelemetryJsonlV8Format';
export * from './format/site/telemetry/jsonl/v9/SiteTelemetryJsonlV9Format';
export * from './format/site/telemetry/jsonl/v10/SiteTelemetryJsonlV10Format';
export * from './format/site/telemetry/jsonl/v11/SiteTelemetryJsonlV11Format';
export * from './format/site/lap-recorder/csv/v1/SiteLapRecorderCsvV1SourceTable';
export * from './format/site/lap-recorder/csv/v1/SiteLapRecorderCsvV1Format';
export * from './format/site/race-sheet/schema/RaceSheetSchema';
export * from './format/site/race-sheet/RaceSheetStore';
export * from './format/site/race-sheet/json/v1/SiteRaceSheetJsonV1Format';
export * from './format/site/race-sheet/csv/v1/SiteRaceSheetCsvV1Format';
export * from './pipeline/TelemetryPipeline';
export * from './pipeline/text/CsvTelemetryPipeline';
export * from './pipeline/text/JsonlTelemetryPipeline';
export * from './pipeline/compressed/CompressedTelemetryZipPipeline';
export * from './pipeline/TelemetryPipelineRegistry';
export * from './pipeline/RaceSheetPipeline';
export * from './pipeline/site/race-sheet/json/v1/SiteRaceSheetJsonV1Pipeline';
export * from './pipeline/site/race-sheet/csv/v1/SiteRaceSheetCsvV1Pipeline';
export * from './pipeline/site/race-sheet/RaceSheetPipelineRegistry';
export * from './CompatFormatAdapter';

// Compatibility aliases for callers still using the old schema names.
export { TELEMETRY_COLUMNS as CANONICAL_COLUMNS, TELEMETRY_COLUMN_SET as CANONICAL_SET } from './format/schema/TelemetrySchema';
export type { TelemetryTake as CanonicalTake, TelemetryColumns as CanonicalColumns } from './format/schema/TelemetrySchema';
export { SITE_TELEMETRY_CSV_V1_SOURCE as SITE_CSV_SOURCE };
export { READ_JSON_FIELDS as JSONL_FIELDS, READ_CSV_SOURCE };
export { COMPRESSED_FORMAT, COMPRESSED_V3_VERSION as COMPRESSED_VERSION, COMPRESSED_V3_SYNTAX as COMPRESSED_SYNTAX } from './container/zip/ContainerMetadata';
export const splitRow = splitCsvRow;

export class CompressedAdapter extends FormatAdapter {
  constructor() {
    super({
      id: 'compressed',
      version: 3,
      label: 'Compressed telemetry (ZIP: meta.json + telemetry.parquet)',
      writeCsvSource: {},
      writeJsonFields: [],
      csvSignature: [],
    });
  }

  detect(_text: string): boolean {
    return false;
  }
}

export const compressedAdapter = new CompressedAdapter();
export const v1BlackboxAdapter = new FormatAdapter({
  id: 'v1-blackbox', version: 1, label: 'Blackbox v1 (legacy feed names)',
  csvPipeline: blackboxV1CsvPipeline,
  jsonlPipeline: blackboxV1JsonlPipeline,
  csvSignature: ['time', 'pos.0'],
});
export const v2BlackboxAdapter = new FormatAdapter({
  id: 'v2-blackbox', version: 2, label: 'Blackbox v2 (feed names + extras)',
  csvPipeline: blackboxV2CsvPipeline,
  jsonlPipeline: blackboxV2JsonlPipeline,
  csvSignature: ['time', 'pos.0', 'wheels.slipLong.2'],
});
export const v3BlackboxAdapter = new FormatAdapter({
  id: 'v3-blackbox', version: 3, label: 'Blackbox v3 (site snake names + extras)',
  csvPipeline: blackboxV3CsvPipeline,
  jsonlPipeline: blackboxV3JsonlPipeline,
  csvSignature: ['time_s', 'speed_mps', 'pos_x'],
});
export const siteCsvAdapter = new FormatAdapter({
  id: 'site-csv', version: 7, label: 'Site session export CSV (snake_case)',
  csvPipeline: siteTelemetryCsvV1Pipeline,
  jsonlPipeline: siteTelemetryJsonlV7Pipeline,
  csvSignature: ['time_s', 'speed_mps', 'pos_x'],
  jsonVersion: 7,
});
export const siteJsonlAdapter = new FormatAdapter({
  id: 'site-jsonl', version: 7, label: 'Site rig-telemetry JSONL',
  csvPipeline: siteTelemetryCsvV1Pipeline,
  jsonlPipeline: siteTelemetryJsonlV7Pipeline,
  csvSignature: ['time', 'speed', 'pos'],
  jsonVersion: 7,
});
export const blackboxV4JsonlAdapter = new FormatAdapter({
  id: 'v4-blackbox-jsonl', version: 4, label: 'Blackbox v4 JSONL',
  csvPipeline: siteTelemetryCsvV1Pipeline,
  jsonlPipeline: blackboxV4JsonlPipeline,
  csvSignature: [],
  jsonVersion: 4,
});

/** Adapters in preference order for format detection. */
export const ADAPTERS: FormatAdapter[] = [
  siteJsonlAdapter, blackboxV4JsonlAdapter, siteCsvAdapter, v3BlackboxAdapter, v2BlackboxAdapter, v1BlackboxAdapter,
];

/** Find the adapter that recognizes the text. */
export function detectAdapter(text: string): FormatAdapter | null {
  for (const adapter of ADAPTERS) {
    if (adapter.id === 'v2-blackbox' || adapter.id === 'v1-blackbox' || adapter.id === 'v3-blackbox') continue;
    if (adapter.detect(text)) return adapter;
  }
  for (const adapter of ADAPTERS) {
    if (adapter.detect(text)) return adapter;
  }
  return null;
}

/** Convert any supported text to the site's session export CSV. */
export function convertText(text: string, sourceName?: string): string {
  const adapter = detectAdapter(text) ?? siteCsvAdapter;
  const take = adapter.read(text, sourceName);
  return siteCsvAdapter.write(take, 'csv');
}

/** Serialize a take into the requested compressed telemetry format version. */
export function writeZip(take: TelemetryTake, version: number = 3): Uint8Array {
  if (version === 3) return compressedV3BlackboxZipPipeline.write(take);
  if (version === 4) return compressedV4BlackboxZipPipeline.write(take);
  throw new Error('unsupported compressed telemetry version: ' + version);
}

/** Cooperative version of writeZip: yields between columns, pages and ZIP chunks. */
export async function writeZipAsync(
  take: TelemetryTake,
  version: number = 3,
  work: CooperativeWork = new CooperativeWork(),
): Promise<Uint8Array> {
  if (version === 3) return compressedV3BlackboxZipPipeline.writeAsync(take, work);
  if (version === 4) return compressedV4BlackboxZipPipeline.writeAsync(take, work);
  throw new Error('unsupported compressed telemetry version: ' + version);
}

/** Parse a compressed ZIP container back into a take, detecting its version. */
export async function readZip(input: Uint8Array | ArrayBuffer): Promise<TelemetryTake> {
  if (compressedV4BlackboxZipPipeline.detect(input)) return compressedV4BlackboxZipPipeline.read(input);
  return compressedV3BlackboxZipPipeline.read(input);
}

/** Read a ZIP only when it is our compressed telemetry, otherwise null. */
export async function readZipIfCompressed(input: Uint8Array | ArrayBuffer): Promise<TelemetryTake | null> {
  if (!isZip(input)) return null;
  if (compressedV3BlackboxZipPipeline.detect(input)) return compressedV3BlackboxZipPipeline.read(input);
  if (compressedV4BlackboxZipPipeline.detect(input)) return compressedV4BlackboxZipPipeline.read(input);
  return null;
}

export { telemetryPipelines };
