import { JsonlTelemetryPipeline } from '../../text/JsonlTelemetryPipeline';
import { blackboxV2Format } from '../../../format/blackbox/v2/BlackboxV2Format';
export const blackboxV2JsonlPipeline = new JsonlTelemetryPipeline(blackboxV2Format);
