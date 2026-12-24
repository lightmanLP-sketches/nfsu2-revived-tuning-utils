import { CsvTelemetryPipeline } from '../../../../text/CsvTelemetryPipeline';
import { lapRecorderCsvV1Format } from '../../../../../format/site/lap-recorder/csv/v1/LapRecorderCsvV1Format';
export const lapRecorderCsvV1Pipeline = new CsvTelemetryPipeline(lapRecorderCsvV1Format);
