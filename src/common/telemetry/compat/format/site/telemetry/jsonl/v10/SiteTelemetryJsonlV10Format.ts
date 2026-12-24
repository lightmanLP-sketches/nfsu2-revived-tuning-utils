// Site rig-telemetry JSONL v10.
import { defineJsonlFormat } from '../../../../FormatFactory';
import { SITE_JSONL_V10 } from '../SiteTelemetryJsonlFields';

export const siteTelemetryJsonlV10Format = defineJsonlFormat({
  id: 'site-telemetry-jsonl-v10',
  format: 'site-telemetry-jsonl',
  version: 10,
  label: 'Site rig-telemetry JSONL v10',
  syntax: 'site-telemetry-jsonl-v10',
  fields: SITE_JSONL_V10,
  writeFields: SITE_JSONL_V10,
  jsonVersion: 10,
});
