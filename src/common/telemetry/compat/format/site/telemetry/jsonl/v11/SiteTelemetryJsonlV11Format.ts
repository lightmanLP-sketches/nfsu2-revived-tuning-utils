// Site rig-telemetry JSONL v11.
import { JsonlFormatDescriptor } from '../../../../FormatDescriptor';
import { SITE_JSONL_V11 } from '../SiteTelemetryJsonlFields';

export class SiteTelemetryJsonlV11Format extends JsonlFormatDescriptor {
  readonly id = 'site-telemetry-jsonl-v11';
  readonly format = 'site-telemetry-jsonl';
  readonly version = 11;
  readonly label = 'Site rig-telemetry JSONL v11';
  readonly syntax = 'site-telemetry-jsonl-v11';
  readonly fields = SITE_JSONL_V11;
  readonly writeFields = SITE_JSONL_V11;
  readonly jsonVersion = 11;
}

export const siteTelemetryJsonlV11Format = new SiteTelemetryJsonlV11Format();
