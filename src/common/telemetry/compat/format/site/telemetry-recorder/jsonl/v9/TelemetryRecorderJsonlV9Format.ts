// Built-in site Telemetry recorder widget JSONL v9 (rig-telemetry).
import { defineJsonlFormat } from '../../../../FormatFactory';
import { TELEMETRY_RECORDER_JSONL_V9 } from '../TelemetryRecorderJsonlFields';

export const telemetryRecorderJsonlV9Format = defineJsonlFormat({
  id: 'site-telemetry-recorder-jsonl-v9',
  format: 'site-telemetry-recorder-jsonl',
  version: 9,
  label: 'Built-in site Telemetry recorder JSONL v9 (rig-telemetry trace)',
  syntax: 'site-telemetry-recorder-jsonl-v9',
  fields: TELEMETRY_RECORDER_JSONL_V9,
  writeFields: TELEMETRY_RECORDER_JSONL_V9,
  jsonVersion: 9,
});
