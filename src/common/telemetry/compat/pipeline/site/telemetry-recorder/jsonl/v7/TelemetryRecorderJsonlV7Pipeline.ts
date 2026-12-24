import { JsonlTelemetryPipeline } from '../../../../text/JsonlTelemetryPipeline';
import { telemetryRecorderJsonlV7Format } from '../../../../../format/site/telemetry-recorder/jsonl/v7/TelemetryRecorderJsonlV7Format';
export const telemetryRecorderJsonlV7Pipeline = new JsonlTelemetryPipeline(telemetryRecorderJsonlV7Format);
