import { CsvTelemetryPipeline } from '../../text/CsvTelemetryPipeline';
import { blackboxV2Format } from '../../../format/blackbox/v2/BlackboxV2Format';
export class BlackboxV2CsvPipeline extends CsvTelemetryPipeline {
  constructor() { super(blackboxV2Format); }
}
export const blackboxV2CsvPipeline = new BlackboxV2CsvPipeline();
