// Site rig-telemetry JSONL v9.
import { JsonlFormatDescriptor } from '../../../../FormatDescriptor';
import { SITE_JSONL_V9 } from '../SiteTelemetryJsonlFields';

export class SiteTelemetryJsonlV9Format extends JsonlFormatDescriptor {
  readonly id = 'site-telemetry-jsonl-v9';
  readonly format = 'site-telemetry-jsonl';
  readonly version = 9;
  readonly label = 'Site rig-telemetry JSONL v9';
  readonly syntax = 'site-telemetry-jsonl-v9';
  readonly fields = SITE_JSONL_V9;
  readonly writeFields = SITE_JSONL_V9;
  readonly jsonVersion = 9;
}

export const siteTelemetryJsonlV9Format = new SiteTelemetryJsonlV9Format();
