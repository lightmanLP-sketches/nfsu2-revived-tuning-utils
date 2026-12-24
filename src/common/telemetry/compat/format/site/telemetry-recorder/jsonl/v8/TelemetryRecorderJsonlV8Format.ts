// Built-in site Telemetry recorder widget JSONL v8 (rig-telemetry).
import { defineJsonlFormat } from '../../../../FormatFactory';
import { TELEMETRY_RECORDER_JSONL_V8 } from '../TelemetryRecorderJsonlFields';

export const telemetryRecorderJsonlV8Format = defineJsonlFormat({
  id: 'site-telemetry-recorder-jsonl-v8',
  format: 'site-telemetry-recorder-jsonl',
  version: 8,
  label: 'Built-in site Telemetry recorder JSONL v8 (rig-telemetry trace)',
  syntax: 'site-telemetry-recorder-jsonl-v8',
  fields: TELEMETRY_RECORDER_JSONL_V8,
  writeFields: TELEMETRY_RECORDER_JSONL_V8,
  jsonVersion: 8,
});
