// Built-in site Telemetry recorder widget, CSV v1 (session export).
import { defineCsvFormat } from '../../../../FormatFactory';
import { TELEMETRY_RECORDER_CSV_V1_SOURCE } from './TelemetryRecorderCsvV1SourceTable';

export const telemetryRecorderCsvV1Format = defineCsvFormat({
  id: 'site-telemetry-recorder-csv-v1',
  format: 'site-telemetry-recorder-csv',
  version: 1,
  label: 'Built-in site Telemetry recorder CSV v1 (session export)',
  syntax: 'site-telemetry-recorder-csv-v1',
  sourceTable: TELEMETRY_RECORDER_CSV_V1_SOURCE,
  writeSource: TELEMETRY_RECORDER_CSV_V1_SOURCE,
  csvSignature: ['time_s', 'speed_mps', 'pos_x'],
  prefer: {
    speed_mps: ['speed_mps', 'speed'],
    time_s: ['time_s', 'time'],
    distance_m: ['distance_m', 'distance'],
    lap_time_s: ['lap_time_s', 'lap_time', 'race.lastLap'],
    progress: ['progress', 'race_progress', 'race.progress'],
    steer_deg: ['steer_deg', 'steer_angle', 'steerAngle'],
    slip_deg: ['slip_deg', 'slip_angle', 'slipAngle'],
  },
});
