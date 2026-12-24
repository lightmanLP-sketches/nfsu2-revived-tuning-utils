import { JsonlTelemetryPipeline } from '../../text/JsonlTelemetryPipeline';
import { blackboxV3Format } from '../../../format/blackbox/v3/BlackboxV3Format';
export const blackboxV3JsonlPipeline = new JsonlTelemetryPipeline(blackboxV3Format);
