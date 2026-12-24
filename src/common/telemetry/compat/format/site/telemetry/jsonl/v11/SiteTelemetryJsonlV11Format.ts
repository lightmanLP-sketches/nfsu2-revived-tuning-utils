// Site rig-telemetry JSONL v11.
import { defineJsonlFormat } from '../../../../FormatFactory';
import { SITE_JSONL_V11 } from '../SiteTelemetryJsonlFields';

export const siteTelemetryJsonlV11Format = defineJsonlFormat({
  id: 'site-telemetry-jsonl-v11',
  format: 'site-telemetry-jsonl',
  version: 11,
  label: 'Site rig-telemetry JSONL v11',
  syntax: 'site-telemetry-jsonl-v11',
  fields: SITE_JSONL_V11,
  writeFields: SITE_JSONL_V11,
  jsonVersion: 11,
});
