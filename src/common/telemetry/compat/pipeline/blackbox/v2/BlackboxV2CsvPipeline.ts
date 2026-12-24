import { CsvTelemetryPipeline } from '../../text/CsvTelemetryPipeline';
import { blackboxV2Format } from '../../../format/blackbox/v2/BlackboxV2Format';
export const blackboxV2CsvPipeline = new CsvTelemetryPipeline(blackboxV2Format);
