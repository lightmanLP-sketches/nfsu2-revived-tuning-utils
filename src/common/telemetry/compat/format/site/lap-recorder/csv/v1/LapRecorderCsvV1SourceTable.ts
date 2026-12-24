// Built-in site Lap recorder widget CSV v1: laps-<track>.csv, 14 columns.
import type { SourceTable } from '../../../../schema/TelemetrySchema';

export const LAP_RECORDER_CSV_V1_SOURCE: SourceTable = {
  time_s: ['time_s', 1],
  frame: ['frame', 1],
  track: ['track', 1],
  lap: ['lap', 1],
  speed_kmh: ['speed_mps', 1 / 3.6],
  rpm: ['rpm', 1],
  gear: ['gear', 1],
  throttle: ['throttle', 1],
  brake: ['brake', 1],
  steer: ['steer', 1],
  pos_x: ['pos_x', 1],
  pos_y: ['pos_y', 1],
  pos_z: ['pos_z', 1],
  slip_deg: ['slip_deg', 1],
};
