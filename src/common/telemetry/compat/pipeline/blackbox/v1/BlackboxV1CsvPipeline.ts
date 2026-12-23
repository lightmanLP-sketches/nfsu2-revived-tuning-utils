import { CsvTelemetryPipeline } from '../../text/CsvTelemetryPipeline';
import { blackboxV1Format } from '../../../format/blackbox/v1/BlackboxV1Format';
export class BlackboxV1CsvPipeline extends CsvTelemetryPipeline {
  constructor() { super(blackboxV1Format); }
}
export const blackboxV1CsvPipeline = new BlackboxV1CsvPipeline();
