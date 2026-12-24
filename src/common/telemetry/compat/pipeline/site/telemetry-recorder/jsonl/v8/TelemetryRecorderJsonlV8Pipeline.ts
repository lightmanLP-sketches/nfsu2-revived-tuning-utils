import { JsonlTelemetryPipeline } from '../../../../text/JsonlTelemetryPipeline';
import { telemetryRecorderJsonlV8Format } from '../../../../../format/site/telemetry-recorder/jsonl/v8/TelemetryRecorderJsonlV8Format';
export const telemetryRecorderJsonlV8Pipeline = new JsonlTelemetryPipeline(telemetryRecorderJsonlV8Format);
