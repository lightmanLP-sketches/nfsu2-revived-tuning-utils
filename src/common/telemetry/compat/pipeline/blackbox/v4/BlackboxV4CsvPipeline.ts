import { CsvTelemetryPipeline } from '../../text/CsvTelemetryPipeline';
import { blackboxV4CsvFormat } from '../../../format/blackbox/v4/BlackboxV4CsvFormat';

export const blackboxV4CsvPipeline = new CsvTelemetryPipeline(blackboxV4CsvFormat);
