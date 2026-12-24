import { CsvTelemetryPipeline } from '../../../../text/CsvTelemetryPipeline';
import { telemetryRecorderCsvV1Format } from '../../../../../format/site/telemetry-recorder/csv/v1/TelemetryRecorderCsvV1Format';
export const telemetryRecorderCsvV1Pipeline = new CsvTelemetryPipeline(telemetryRecorderCsvV1Format);
