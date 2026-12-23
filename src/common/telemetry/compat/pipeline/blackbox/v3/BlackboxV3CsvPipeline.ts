import { CsvTelemetryPipeline } from '../../text/CsvTelemetryPipeline';
import { blackboxV3Format } from '../../../format/blackbox/v3/BlackboxV3Format';
export class BlackboxV3CsvPipeline extends CsvTelemetryPipeline {
  constructor() { super(blackboxV3Format); }
}
export const blackboxV3CsvPipeline = new BlackboxV3CsvPipeline();
