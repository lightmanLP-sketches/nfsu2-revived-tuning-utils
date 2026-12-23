import { JsonlTelemetryPipeline } from '../../../../text/JsonlTelemetryPipeline';
import { siteTelemetryJsonlV10Format } from '../../../../../format/site/telemetry/jsonl/v10/SiteTelemetryJsonlV10Format';
export class SiteTelemetryJsonlV10Pipeline extends JsonlTelemetryPipeline {
  constructor() { super(siteTelemetryJsonlV10Format); }
}
export const siteTelemetryJsonlV10Pipeline = new SiteTelemetryJsonlV10Pipeline();
