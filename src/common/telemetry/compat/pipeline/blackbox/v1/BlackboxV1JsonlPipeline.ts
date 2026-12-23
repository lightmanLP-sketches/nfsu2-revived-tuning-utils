import { JsonlTelemetryPipeline } from '../../text/JsonlTelemetryPipeline';
import { blackboxV1Format } from '../../../format/blackbox/v1/BlackboxV1Format';
export class BlackboxV1JsonlPipeline extends JsonlTelemetryPipeline {
  constructor() { super(blackboxV1Format); }
}
export const blackboxV1JsonlPipeline = new BlackboxV1JsonlPipeline();
