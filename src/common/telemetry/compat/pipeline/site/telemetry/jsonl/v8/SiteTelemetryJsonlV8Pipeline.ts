import { JsonlTelemetryPipeline } from '../../../../text/JsonlTelemetryPipeline';
import { siteTelemetryJsonlV8Format } from '../../../../../format/site/telemetry/jsonl/v8/SiteTelemetryJsonlV8Format';
export const siteTelemetryJsonlV8Pipeline = new JsonlTelemetryPipeline(siteTelemetryJsonlV8Format);
