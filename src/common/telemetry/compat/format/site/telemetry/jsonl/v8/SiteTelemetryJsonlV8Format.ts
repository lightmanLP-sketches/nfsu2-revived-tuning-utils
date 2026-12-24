// Site rig-telemetry JSONL v8.
import { defineJsonlFormat } from '../../../../FormatFactory';
import { SITE_JSONL_V8 } from '../SiteTelemetryJsonlFields';

export const siteTelemetryJsonlV8Format = defineJsonlFormat({
  id: 'site-telemetry-jsonl-v8',
  format: 'site-telemetry-jsonl',
  version: 8,
  label: 'Site rig-telemetry JSONL v8',
  syntax: 'site-telemetry-jsonl-v8',
  fields: SITE_JSONL_V8,
  writeFields: SITE_JSONL_V8,
  jsonVersion: 8,
});
