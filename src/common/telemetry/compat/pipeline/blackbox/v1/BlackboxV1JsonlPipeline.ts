import { JsonlTelemetryPipeline } from '../../text/JsonlTelemetryPipeline';
import { blackboxV1Format } from '../../../format/blackbox/v1/BlackboxV1Format';
export const blackboxV1JsonlPipeline = new JsonlTelemetryPipeline(blackboxV1Format);
