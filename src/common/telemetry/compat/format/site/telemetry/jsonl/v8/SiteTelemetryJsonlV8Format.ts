// Site rig-telemetry JSONL v8.
import { JsonlFormatDescriptor } from '../../../../FormatDescriptor';
import { SITE_JSONL_V8 } from '../SiteTelemetryJsonlFields';

export class SiteTelemetryJsonlV8Format extends JsonlFormatDescriptor {
  readonly id = 'site-telemetry-jsonl-v8';
  readonly format = 'site-telemetry-jsonl';
  readonly version = 8;
  readonly label = 'Site rig-telemetry JSONL v8';
  readonly syntax = 'site-telemetry-jsonl-v8';
  readonly fields = SITE_JSONL_V8;
  readonly writeFields = SITE_JSONL_V8;
  readonly jsonVersion = 8;
}

export const siteTelemetryJsonlV8Format = new SiteTelemetryJsonlV8Format();
