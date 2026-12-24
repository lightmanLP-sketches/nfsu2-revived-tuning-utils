// Blackbox v4 temporary JSONL: site JSONL v9 names, v4 sector columns and take metadata.
import { JsonlFormatDescriptor } from '../../FormatDescriptor';
import type { JsonField } from '../../schema/TelemetrySchema';
import { SITE_JSONL_V9 } from '../../site/telemetry/jsonl/SiteTelemetryJsonlFields';
import { V4_TEMPORARY_JSON_FIELDS } from './BlackboxV4SourceTable';

const V4_METADATA_JSON_FIELDS: JsonField[] = [
  { key: 'recorded_at', name: 'recorded_at', scale: 1 },
  { key: 'best_lap', name: 'best_lap', scale: 1 },
];

export const V4_JSONL_WRITE_FIELDS: JsonField[] = [
  ...SITE_JSONL_V9,
  ...V4_TEMPORARY_JSON_FIELDS,
  ...V4_METADATA_JSON_FIELDS,
];

export class BlackboxV4JsonlFormat extends JsonlFormatDescriptor {
  readonly id = 'v4-blackbox';
  readonly format = 'v4-blackbox';
  readonly version = 4;
  readonly label = 'Blackbox v4 temporary JSONL';
  readonly syntax = 'v4-blackbox';
  readonly fields = V4_JSONL_WRITE_FIELDS;
  readonly writeFields = V4_JSONL_WRITE_FIELDS;
  readonly jsonVersion = 4;
  readonly temporary = true;
}

export const blackboxV4JsonlFormat = new BlackboxV4JsonlFormat();
