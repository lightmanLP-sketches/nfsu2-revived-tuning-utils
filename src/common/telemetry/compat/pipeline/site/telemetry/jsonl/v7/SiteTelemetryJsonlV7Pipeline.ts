import { JsonlTelemetryPipeline } from '../../../../text/JsonlTelemetryPipeline';
import { siteTelemetryJsonlV7Format } from '../../../../../format/site/telemetry/jsonl/v7/SiteTelemetryJsonlV7Format';
export const siteTelemetryJsonlV7Pipeline = new JsonlTelemetryPipeline(siteTelemetryJsonlV7Format);
