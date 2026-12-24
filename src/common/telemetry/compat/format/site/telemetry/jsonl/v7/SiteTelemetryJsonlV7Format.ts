// Site rig-telemetry JSONL v7.
import { defineJsonlFormat } from '../../../../FormatFactory';
import { SITE_JSONL_V7 } from '../SiteTelemetryJsonlFields';

export const siteTelemetryJsonlV7Format = defineJsonlFormat({
  id: 'site-telemetry-jsonl-v7',
  format: 'site-telemetry-jsonl',
  version: 7,
  label: 'Site rig-telemetry JSONL v7',
  syntax: 'site-telemetry-jsonl-v7',
  fields: SITE_JSONL_V7,
  writeFields: SITE_JSONL_V7,
  jsonVersion: 7,
});
