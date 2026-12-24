// Site Lap Recorder example widget, CSV v1.
import { defineCsvFormat } from '../../../../FormatFactory';
import { SITE_LAP_RECORDER_CSV_V1_SOURCE } from './SiteLapRecorderCsvV1SourceTable';

export const siteLapRecorderCsvV1Format = defineCsvFormat({
  id: 'site-lap-recorder-csv-v1',
  format: 'site-lap-recorder-csv',
  version: 1,
  label: 'Site Lap Recorder CSV v1 (laps-<track>.csv)',
  syntax: 'site-lap-recorder-csv-v1',
  sourceTable: SITE_LAP_RECORDER_CSV_V1_SOURCE,
  writeSource: SITE_LAP_RECORDER_CSV_V1_SOURCE,
  csvSignature: ['time_s', 'frame', 'track', 'lap', 'pos_x', 'pos_y', 'pos_z'],
  prefer: {},
});
