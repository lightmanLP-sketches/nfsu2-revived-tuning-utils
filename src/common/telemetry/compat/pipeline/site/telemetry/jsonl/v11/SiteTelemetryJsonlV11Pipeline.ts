import { JsonlTelemetryPipeline } from '../../../../text/JsonlTelemetryPipeline';
import { siteTelemetryJsonlV11Format } from '../../../../../format/site/telemetry/jsonl/v11/SiteTelemetryJsonlV11Format';
export const siteTelemetryJsonlV11Pipeline = new JsonlTelemetryPipeline(siteTelemetryJsonlV11Format);
