import { JsonlTelemetryPipeline } from '../../../../text/JsonlTelemetryPipeline';
import { siteTelemetryJsonlV8Format } from '../../../../../format/site/telemetry/jsonl/v8/SiteTelemetryJsonlV8Format';
export class SiteTelemetryJsonlV8Pipeline extends JsonlTelemetryPipeline {
  constructor() { super(siteTelemetryJsonlV8Format); }
}
export const siteTelemetryJsonlV8Pipeline = new SiteTelemetryJsonlV8Pipeline();
