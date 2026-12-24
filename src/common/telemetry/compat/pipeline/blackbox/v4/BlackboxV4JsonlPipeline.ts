import { JsonlTelemetryPipeline } from '../../text/JsonlTelemetryPipeline';
import { blackboxV4JsonlFormat } from '../../../format/blackbox/v4/BlackboxV4JsonlFormat';

export class BlackboxV4JsonlPipeline extends JsonlTelemetryPipeline {
  constructor() { super(blackboxV4JsonlFormat); }
}

export const blackboxV4JsonlPipeline = new BlackboxV4JsonlPipeline();
