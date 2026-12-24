import { CsvTelemetryPipeline } from '../../../../text/CsvTelemetryPipeline';
import { siteLapRecorderCsvV1Format } from '../../../../../format/site/lap-recorder/csv/v1/SiteLapRecorderCsvV1Format';
export const siteLapRecorderCsvV1Pipeline = new CsvTelemetryPipeline(siteLapRecorderCsvV1Format);
