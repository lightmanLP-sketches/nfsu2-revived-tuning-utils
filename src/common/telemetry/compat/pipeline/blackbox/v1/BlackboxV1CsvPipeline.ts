import { CsvTelemetryPipeline } from '../../text/CsvTelemetryPipeline';
import { blackboxV1Format } from '../../../format/blackbox/v1/BlackboxV1Format';
export const blackboxV1CsvPipeline = new CsvTelemetryPipeline(blackboxV1Format);
