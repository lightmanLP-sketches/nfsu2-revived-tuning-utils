// Built-in site Telemetry recorder widget JSONL v11 (rig-telemetry).
import { defineJsonlFormat } from '../../../../FormatFactory';
import { TELEMETRY_RECORDER_JSONL_V11 } from '../TelemetryRecorderJsonlFields';

export const telemetryRecorderJsonlV11Format = defineJsonlFormat({
  id: 'site-telemetry-recorder-jsonl-v11',
  format: 'site-telemetry-recorder-jsonl',
  version: 11,
  label: 'Built-in site Telemetry recorder JSONL v11 (rig-telemetry trace)',
  syntax: 'site-telemetry-recorder-jsonl-v11',
  fields: TELEMETRY_RECORDER_JSONL_V11,
  writeFields: TELEMETRY_RECORDER_JSONL_V11,
  jsonVersion: 11,
});
