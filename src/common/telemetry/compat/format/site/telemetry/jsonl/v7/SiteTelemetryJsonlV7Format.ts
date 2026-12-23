// Site rig-telemetry JSONL v7.
import { JsonlFormatDescriptor } from '../../../../FormatDescriptor';
import { SITE_JSONL_V7 } from '../SiteTelemetryJsonlFields';

export class SiteTelemetryJsonlV7Format extends JsonlFormatDescriptor {
  readonly id = 'site-telemetry-jsonl-v7';
  readonly format = 'site-telemetry-jsonl';
  readonly version = 7;
  readonly label = 'Site rig-telemetry JSONL v7';
  readonly syntax = 'site-telemetry-jsonl-v7';
  readonly fields = SITE_JSONL_V7;
  readonly writeFields = SITE_JSONL_V7;
  readonly jsonVersion = 7;
}

export const siteTelemetryJsonlV7Format = new SiteTelemetryJsonlV7Format();
