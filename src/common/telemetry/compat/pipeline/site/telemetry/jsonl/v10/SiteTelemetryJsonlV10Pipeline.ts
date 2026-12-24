import { JsonlTelemetryPipeline } from '../../../../text/JsonlTelemetryPipeline';
import { siteTelemetryJsonlV10Format } from '../../../../../format/site/telemetry/jsonl/v10/SiteTelemetryJsonlV10Format';
export const siteTelemetryJsonlV10Pipeline = new JsonlTelemetryPipeline(siteTelemetryJsonlV10Format);
