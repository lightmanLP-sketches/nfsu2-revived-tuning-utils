import { JsonlTelemetryPipeline } from '../../text/JsonlTelemetryPipeline';
import { blackboxV4JsonlFormat } from '../../../format/blackbox/v4/BlackboxV4JsonlFormat';
export const blackboxV4JsonlPipeline = new JsonlTelemetryPipeline(blackboxV4JsonlFormat);
