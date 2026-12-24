// Site rig-telemetry JSONL v9.
import { defineJsonlFormat } from '../../../../FormatFactory';
import { SITE_JSONL_V9 } from '../SiteTelemetryJsonlFields';

export const siteTelemetryJsonlV9Format = defineJsonlFormat({
  id: 'site-telemetry-jsonl-v9',
  format: 'site-telemetry-jsonl',
  version: 9,
  label: 'Site rig-telemetry JSONL v9',
  syntax: 'site-telemetry-jsonl-v9',
  fields: SITE_JSONL_V9,
  writeFields: SITE_JSONL_V9,
  jsonVersion: 9,
});
