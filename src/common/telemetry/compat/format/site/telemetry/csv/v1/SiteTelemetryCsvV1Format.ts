// Site telemetry session export, CSV v1.
import { CsvFormatDescriptor } from '../../../../FormatDescriptor';
import { SITE_TELEMETRY_CSV_V1_SOURCE } from './SiteTelemetryCsvV1SourceTable';

export class SiteTelemetryCsvV1Format extends CsvFormatDescriptor {
  readonly id = 'site-telemetry-csv-v1';
  readonly format = 'site-telemetry-csv';
  readonly version = 1;
  readonly label = 'Site telemetry CSV v1 (session export)';
  readonly syntax = 'site-telemetry-csv-v1';
  readonly sourceTable = SITE_TELEMETRY_CSV_V1_SOURCE;
  readonly writeSource = SITE_TELEMETRY_CSV_V1_SOURCE;
  readonly csvSignature = ['time_s', 'speed_mps', 'pos_x'];
  readonly prefer = {
    speed_mps: ['speed_mps', 'speed'],
    time_s: ['time_s', 'time'],
    distance_m: ['distance_m', 'distance'],
    lap_time_s: ['lap_time_s', 'lap_time', 'race.lastLap'],
    progress: ['progress', 'race_progress', 'race.progress'],
    steer_deg: ['steer_deg', 'steer_angle', 'steerAngle'],
    slip_deg: ['slip_deg', 'slip_angle', 'slipAngle'],
  };
}

export const siteTelemetryCsvV1Format = new SiteTelemetryCsvV1Format();
