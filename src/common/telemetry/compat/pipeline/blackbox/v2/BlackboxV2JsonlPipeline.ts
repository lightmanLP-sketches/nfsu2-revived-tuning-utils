import { JsonlTelemetryPipeline } from '../../text/JsonlTelemetryPipeline';
import { blackboxV2Format } from '../../../format/blackbox/v2/BlackboxV2Format';
export class BlackboxV2JsonlPipeline extends JsonlTelemetryPipeline {
  constructor() { super(blackboxV2Format); }
}
export const blackboxV2JsonlPipeline = new BlackboxV2JsonlPipeline();
