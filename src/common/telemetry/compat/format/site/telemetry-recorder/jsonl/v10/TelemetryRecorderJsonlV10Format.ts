// Built-in site Telemetry recorder widget JSONL v10 (rig-telemetry).
import { defineJsonlFormat } from '../../../../FormatFactory';
import { TELEMETRY_RECORDER_JSONL_V10 } from '../TelemetryRecorderJsonlFields';

export const telemetryRecorderJsonlV10Format = defineJsonlFormat({
  id: 'site-telemetry-recorder-jsonl-v10',
  format: 'site-telemetry-recorder-jsonl',
  version: 10,
  label: 'Built-in site Telemetry recorder JSONL v10 (rig-telemetry trace)',
  syntax: 'site-telemetry-recorder-jsonl-v10',
  fields: TELEMETRY_RECORDER_JSONL_V10,
  writeFields: TELEMETRY_RECORDER_JSONL_V10,
  jsonVersion: 10,
});
