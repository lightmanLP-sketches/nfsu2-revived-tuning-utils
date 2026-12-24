// Blackbox v4 JSONL: Telemetry recorder JSONL v9 names, v4 sector columns and take metadata.
import { defineJsonlFormat } from '../../FormatFactory';
import type { JsonField } from '../../schema/TelemetrySchema';
import { TELEMETRY_RECORDER_JSONL_V9 } from '../../site/telemetry-recorder/jsonl/TelemetryRecorderJsonlFields';
import { V4_JSON_FIELDS } from './BlackboxV4SourceTable';

const V4_METADATA_JSON_FIELDS: JsonField[] = [
  { key: 'recorded_at', name: 'recorded_at', scale: 1 },
  { key: 'best_lap', name: 'best_lap', scale: 1 },
];

export const V4_JSONL_WRITE_FIELDS: JsonField[] = [
  ...TELEMETRY_RECORDER_JSONL_V9,
  ...V4_JSON_FIELDS,
  ...V4_METADATA_JSON_FIELDS,
];

export const blackboxV4JsonlFormat = defineJsonlFormat({
  id: 'v4-blackbox',
  format: 'v4-blackbox',
  version: 4,
  label: 'Blackbox v4 JSONL',
  syntax: 'v4-blackbox',
  fields: V4_JSONL_WRITE_FIELDS,
  writeFields: V4_JSONL_WRITE_FIELDS,
  jsonVersion: 4,
  writeSyntax: true,
  includeInfoColumns: true,
});
