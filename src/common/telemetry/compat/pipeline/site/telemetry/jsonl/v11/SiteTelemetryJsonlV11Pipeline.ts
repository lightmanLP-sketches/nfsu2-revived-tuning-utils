import { JsonlTelemetryPipeline } from '../../../../text/JsonlTelemetryPipeline';
import { siteTelemetryJsonlV11Format } from '../../../../../format/site/telemetry/jsonl/v11/SiteTelemetryJsonlV11Format';
export class SiteTelemetryJsonlV11Pipeline extends JsonlTelemetryPipeline {
  constructor() { super(siteTelemetryJsonlV11Format); }
}
export const siteTelemetryJsonlV11Pipeline = new SiteTelemetryJsonlV11Pipeline();
