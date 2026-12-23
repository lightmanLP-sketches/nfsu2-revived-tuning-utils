import { JsonlTelemetryPipeline } from '../../text/JsonlTelemetryPipeline';
import { blackboxV3Format } from '../../../format/blackbox/v3/BlackboxV3Format';
export class BlackboxV3JsonlPipeline extends JsonlTelemetryPipeline {
  constructor() { super(blackboxV3Format); }
}
export const blackboxV3JsonlPipeline = new BlackboxV3JsonlPipeline();
