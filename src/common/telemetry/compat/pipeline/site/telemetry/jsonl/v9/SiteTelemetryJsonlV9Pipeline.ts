import { JsonlTelemetryPipeline } from '../../../../text/JsonlTelemetryPipeline';
import { siteTelemetryJsonlV9Format } from '../../../../../format/site/telemetry/jsonl/v9/SiteTelemetryJsonlV9Format';
export class SiteTelemetryJsonlV9Pipeline extends JsonlTelemetryPipeline {
  constructor() { super(siteTelemetryJsonlV9Format); }
}
export const siteTelemetryJsonlV9Pipeline = new SiteTelemetryJsonlV9Pipeline();
