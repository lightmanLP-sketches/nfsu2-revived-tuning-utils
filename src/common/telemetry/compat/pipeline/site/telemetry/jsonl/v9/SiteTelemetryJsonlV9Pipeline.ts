import { JsonlTelemetryPipeline } from '../../../../text/JsonlTelemetryPipeline';
import { siteTelemetryJsonlV9Format } from '../../../../../format/site/telemetry/jsonl/v9/SiteTelemetryJsonlV9Format';
export const siteTelemetryJsonlV9Pipeline = new JsonlTelemetryPipeline(siteTelemetryJsonlV9Format);
