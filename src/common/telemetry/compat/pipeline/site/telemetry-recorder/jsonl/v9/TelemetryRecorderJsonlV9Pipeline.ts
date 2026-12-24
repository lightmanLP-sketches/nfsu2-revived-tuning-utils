import { JsonlTelemetryPipeline } from '../../../../text/JsonlTelemetryPipeline';
import { telemetryRecorderJsonlV9Format } from '../../../../../format/site/telemetry-recorder/jsonl/v9/TelemetryRecorderJsonlV9Format';
export const telemetryRecorderJsonlV9Pipeline = new JsonlTelemetryPipeline(telemetryRecorderJsonlV9Format);
