// Built-in site Lap recorder widget, CSV v1.
import { defineCsvFormat } from '../../../../FormatFactory';
import { LAP_RECORDER_CSV_V1_SOURCE } from './LapRecorderCsvV1SourceTable';

export const lapRecorderCsvV1Format = defineCsvFormat({
  id: 'site-lap-recorder-csv-v1',
  format: 'site-lap-recorder-csv',
  version: 1,
  label: 'Built-in site Lap recorder CSV v1 (laps-<track>.csv)',
  syntax: 'site-lap-recorder-csv-v1',
  sourceTable: LAP_RECORDER_CSV_V1_SOURCE,
  writeSource: LAP_RECORDER_CSV_V1_SOURCE,
  csvSignature: ['time_s', 'frame', 'track', 'lap', 'pos_x', 'pos_y', 'pos_z'],
  prefer: {},
});
