import { JsonlTelemetryPipeline } from '../../../../text/JsonlTelemetryPipeline';
import { telemetryRecorderJsonlV11Format } from '../../../../../format/site/telemetry-recorder/jsonl/v11/TelemetryRecorderJsonlV11Format';
export const telemetryRecorderJsonlV11Pipeline = new JsonlTelemetryPipeline(telemetryRecorderJsonlV11Format);
