import { CsvTelemetryPipeline } from '../../../../text/CsvTelemetryPipeline';
import { siteTelemetryCsvV1Format } from '../../../../../format/site/telemetry/csv/v1/SiteTelemetryCsvV1Format';
export const siteTelemetryCsvV1Pipeline = new CsvTelemetryPipeline(siteTelemetryCsvV1Format);
