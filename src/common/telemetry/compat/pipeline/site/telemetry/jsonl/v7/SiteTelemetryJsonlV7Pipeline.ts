import { JsonlTelemetryPipeline } from '../../../../text/JsonlTelemetryPipeline';
import { siteTelemetryJsonlV7Format } from '../../../../../format/site/telemetry/jsonl/v7/SiteTelemetryJsonlV7Format';
export class SiteTelemetryJsonlV7Pipeline extends JsonlTelemetryPipeline {
  constructor() { super(siteTelemetryJsonlV7Format); }
}
export const siteTelemetryJsonlV7Pipeline = new SiteTelemetryJsonlV7Pipeline();
