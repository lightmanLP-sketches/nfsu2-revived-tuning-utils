// Site rig-telemetry JSONL v10.
import { JsonlFormatDescriptor } from '../../../../FormatDescriptor';
import { SITE_JSONL_V10 } from '../SiteTelemetryJsonlFields';

export class SiteTelemetryJsonlV10Format extends JsonlFormatDescriptor {
  readonly id = 'site-telemetry-jsonl-v10';
  readonly format = 'site-telemetry-jsonl';
  readonly version = 10;
  readonly label = 'Site rig-telemetry JSONL v10';
  readonly syntax = 'site-telemetry-jsonl-v10';
  readonly fields = SITE_JSONL_V10;
  readonly writeFields = SITE_JSONL_V10;
  readonly jsonVersion = 10;
}

export const siteTelemetryJsonlV10Format = new SiteTelemetryJsonlV10Format();
