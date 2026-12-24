// Union of every external naming set accepted on reading. Writing uses the
// native tables of each format version.
import {
  TELEMETRY_COLUMNS,
  type JsonField,
  type PreferTable,
  type SourceTable,
} from './schema/TelemetrySchema';
import { sourceTableToJsonFields } from './FieldMapping';
import { TELEMETRY_RECORDER_CSV_V1_SOURCE } from './site/telemetry-recorder/csv/v1/TelemetryRecorderCsvV1SourceTable';
import { LAP_RECORDER_CSV_V1_SOURCE } from './site/lap-recorder/csv/v1/LapRecorderCsvV1SourceTable';
import { BLACKBOX_SOURCE } from './blackbox/v1/BlackboxV1SourceTable';
import { EXTRA_SOURCE_V2 } from './blackbox/v2/BlackboxV2SourceTable';
import { BLACKBOX_EXTRAS_V3 } from './blackbox/v3/BlackboxV3SourceTable';
import { BLACKBOX_EXTRAS_V4 } from './blackbox/v4/BlackboxV4SourceTable';
import {
  TELEMETRY_RECORDER_JSONL_V7,
  TELEMETRY_RECORDER_JSONL_V8_ADDITIONS,
  TELEMETRY_RECORDER_JSONL_V9_ADDITIONS,
} from './site/telemetry-recorder/jsonl/TelemetryRecorderJsonlFields';

const identityJsonFields: JsonField[] = TELEMETRY_COLUMNS.map((key) => ({ key, name: key, scale: 1 }));

export const READ_JSON_FIELDS: JsonField[] = [
  ...TELEMETRY_RECORDER_JSONL_V7,
  ...TELEMETRY_RECORDER_JSONL_V8_ADDITIONS,
  ...TELEMETRY_RECORDER_JSONL_V9_ADDITIONS,
  ...identityJsonFields,
  ...sourceTableToJsonFields(BLACKBOX_SOURCE),
  ...sourceTableToJsonFields(EXTRA_SOURCE_V2),
  ...sourceTableToJsonFields(BLACKBOX_EXTRAS_V3),
  ...sourceTableToJsonFields(BLACKBOX_EXTRAS_V4),
];

export const READ_CSV_SOURCE: SourceTable = {
  ...LAP_RECORDER_CSV_V1_SOURCE,
  ...TELEMETRY_RECORDER_CSV_V1_SOURCE,
  ...BLACKBOX_SOURCE,
  ...EXTRA_SOURCE_V2,
  ...BLACKBOX_EXTRAS_V3,
  ...BLACKBOX_EXTRAS_V4,
  ...Object.fromEntries(
    READ_JSON_FIELDS.filter((field) => field.axis === undefined).map((field) => [field.key, [field.name, field.scale]]),
  ),
};

export const READ_PREFER: PreferTable = {
  speed_mps: ['speed_mps', 'speed'],
  time_s: ['time_s', 'time'],
  distance_m: ['distance_m', 'distance'],
  lap_time_s: ['lap_time_s', 'lap_time', 'race.lastLap'],
  progress: ['progress', 'race_progress', 'race.progress'],
  steer_deg: ['steer_deg', 'steer_angle', 'steerAngle'],
  slip_deg: ['slip_deg', 'slip_angle', 'slipAngle'],
};
