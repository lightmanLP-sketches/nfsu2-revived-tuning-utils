import { CsvTelemetryPipeline } from '../../text/CsvTelemetryPipeline';
import { blackboxV3Format } from '../../../format/blackbox/v3/BlackboxV3Format';
export const blackboxV3CsvPipeline = new CsvTelemetryPipeline(blackboxV3Format);
