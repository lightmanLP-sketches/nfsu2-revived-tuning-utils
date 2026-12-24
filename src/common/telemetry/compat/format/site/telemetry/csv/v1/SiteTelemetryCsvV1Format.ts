// Site telemetry session export, CSV v1.
import { defineCsvFormat } from '../../../../FormatFactory';
import { SITE_TELEMETRY_CSV_V1_SOURCE } from './SiteTelemetryCsvV1SourceTable';

export const siteTelemetryCsvV1Format = defineCsvFormat({
  id: 'site-telemetry-csv-v1',
  format: 'site-telemetry-csv',
  version: 1,
  label: 'Site telemetry CSV v1 (session export)',
  syntax: 'site-telemetry-csv-v1',
  sourceTable: SITE_TELEMETRY_CSV_V1_SOURCE,
  writeSource: SITE_TELEMETRY_CSV_V1_SOURCE,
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
