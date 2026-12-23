// Union of every external naming set accepted on reading. Writing uses the
// native tables of each format version.
import {
  TELEMETRY_COLUMNS,
  type JsonField,
  type PreferTable,
  type SourceTable,
} from './schema/TelemetrySchema';
import { sourceTableToJsonFields } from './FieldMapping';
import { SITE_TELEMETRY_CSV_V1_SOURCE } from './site/telemetry/csv/v1/SiteTelemetryCsvV1SourceTable';
import { SITE_LAP_RECORDER_CSV_V1_SOURCE } from './site/lap-recorder/csv/v1/SiteLapRecorderCsvV1SourceTable';
import { BLACKBOX_SOURCE } from './blackbox/v1/BlackboxV1SourceTable';
import { EXTRA_SOURCE_V2 } from './blackbox/v2/BlackboxV2SourceTable';
import { BLACKBOX_EXTRAS_V3 } from './blackbox/v3/BlackboxV3SourceTable';
import { BLACKBOX_EXTRAS_V4_TEMPORARY } from './blackbox/v4/BlackboxV4SourceTable';
import {
  SITE_JSONL_V7,
  SITE_JSONL_V8_ADDITIONS,
  SITE_JSONL_V9_ADDITIONS,
} from './site/telemetry/jsonl/SiteTelemetryJsonlFields';

const identityJsonFields: JsonField[] = TELEMETRY_COLUMNS.map((key) => ({ key, name: key, scale: 1 }));

export const READ_JSON_FIELDS: JsonField[] = [
  ...SITE_JSONL_V7,
  ...SITE_JSONL_V8_ADDITIONS,
  ...SITE_JSONL_V9_ADDITIONS,
  ...identityJsonFields,
  ...sourceTableToJsonFields(BLACKBOX_SOURCE),
  ...sourceTableToJsonFields(EXTRA_SOURCE_V2),
  ...sourceTableToJsonFields(BLACKBOX_EXTRAS_V3),
  ...sourceTableToJsonFields(BLACKBOX_EXTRAS_V4_TEMPORARY),
];

export const READ_CSV_SOURCE: SourceTable = {
  ...SITE_LAP_RECORDER_CSV_V1_SOURCE,
  ...SITE_TELEMETRY_CSV_V1_SOURCE,
  ...BLACKBOX_SOURCE,
  ...EXTRA_SOURCE_V2,
  ...BLACKBOX_EXTRAS_V3,
  ...BLACKBOX_EXTRAS_V4_TEMPORARY,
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
