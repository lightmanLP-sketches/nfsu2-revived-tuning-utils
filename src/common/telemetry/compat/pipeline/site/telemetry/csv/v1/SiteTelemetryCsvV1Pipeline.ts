import { CsvTelemetryPipeline } from '../../../../text/CsvTelemetryPipeline';
import { siteTelemetryCsvV1Format } from '../../../../../format/site/telemetry/csv/v1/SiteTelemetryCsvV1Format';
export class SiteTelemetryCsvV1Pipeline extends CsvTelemetryPipeline {
  constructor() { super(siteTelemetryCsvV1Format); }
}
export const siteTelemetryCsvV1Pipeline = new SiteTelemetryCsvV1Pipeline();
