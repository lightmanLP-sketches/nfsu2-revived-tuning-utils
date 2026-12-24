// Built-in site Telemetry recorder widget JSONL v7 (rig-telemetry).
import { defineJsonlFormat } from '../../../../FormatFactory';
import { TELEMETRY_RECORDER_JSONL_V7 } from '../TelemetryRecorderJsonlFields';

export const telemetryRecorderJsonlV7Format = defineJsonlFormat({
  id: 'site-telemetry-recorder-jsonl-v7',
  format: 'site-telemetry-recorder-jsonl',
  version: 7,
  label: 'Built-in site Telemetry recorder JSONL v7 (rig-telemetry trace)',
  syntax: 'site-telemetry-recorder-jsonl-v7',
  fields: TELEMETRY_RECORDER_JSONL_V7,
  writeFields: TELEMETRY_RECORDER_JSONL_V7,
  jsonVersion: 7,
});
