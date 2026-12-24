import { JsonlTelemetryPipeline } from '../../../../text/JsonlTelemetryPipeline';
import { telemetryRecorderJsonlV10Format } from '../../../../../format/site/telemetry-recorder/jsonl/v10/TelemetryRecorderJsonlV10Format';
export const telemetryRecorderJsonlV10Pipeline = new JsonlTelemetryPipeline(telemetryRecorderJsonlV10Format);
