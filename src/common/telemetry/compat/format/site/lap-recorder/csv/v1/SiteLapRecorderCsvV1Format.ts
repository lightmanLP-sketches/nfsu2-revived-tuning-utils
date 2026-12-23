// Site Lap Recorder example widget, CSV v1.
import { CsvFormatDescriptor } from '../../../../FormatDescriptor';
import { SITE_LAP_RECORDER_CSV_V1_SOURCE } from './SiteLapRecorderCsvV1SourceTable';

export class SiteLapRecorderCsvV1Format extends CsvFormatDescriptor {
  readonly id = 'site-lap-recorder-csv-v1';
  readonly format = 'site-lap-recorder-csv';
  readonly version = 1;
  readonly label = 'Site Lap Recorder CSV v1 (laps-<track>.csv)';
  readonly syntax = 'site-lap-recorder-csv-v1';
  readonly sourceTable = SITE_LAP_RECORDER_CSV_V1_SOURCE;
  readonly writeSource = SITE_LAP_RECORDER_CSV_V1_SOURCE;
  readonly csvSignature = ['time_s', 'frame', 'track', 'lap', 'pos_x', 'pos_y', 'pos_z'];
}

export const siteLapRecorderCsvV1Format = new SiteLapRecorderCsvV1Format();
