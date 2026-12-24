// Built-in site Telemetry recorder widget JSONL (rig-telemetry) field mapping. Each version folder selects the
// subset it introduced; current v11 matches the 103 fields exported by the site.
import type { JsonField } from '../../../schema/TelemetrySchema';

const scalar = (key: string, name: string, scale = 1): JsonField => ({ key, name, scale });
const axis = (key: string, name: string, index: number, scale = 1): JsonField => ({ key, name, scale, axis: index });

export const TELEMETRY_RECORDER_JSONL_V7_FIELDS: JsonField[] = [
  scalar('time', 'time_s'), scalar('time_s', 'time_s'),
  scalar('dt', 'dt_s'), scalar('dt_s', 'dt_s'),
  scalar('frame', 'frame'),
  scalar('speed', 'speed_mps'), scalar('speed_mps', 'speed_mps'),
  scalar('speed_kmh', 'speed_mps', 1 / 3.6),
  scalar('speed_fwd', 'speed_fwd'),
  scalar('rpm', 'rpm'), scalar('rpm_redline', 'rpm_redline'),
  scalar('gear', 'gear'), scalar('throttle', 'throttle'), scalar('brake', 'brake'),
  scalar('handbrake', 'handbrake'), scalar('clutch', 'clutch'),
  scalar('steer', 'steer'), scalar('steer_deg', 'steer_deg'),
  scalar('steer_angle', 'steer_deg', 180 / Math.PI),
  scalar('boost', 'boost'), scalar('nitrous', 'nitrous'), scalar('nitrous_on', 'nitrous_on'),
  scalar('turbo', 'turbo'),
  scalar('slip_deg', 'slip_deg'), scalar('slip_angle', 'slip_deg', 180 / Math.PI),
  axis('pos', 'pos_x', 0), axis('pos', 'pos_y', 1), axis('pos', 'pos_z', 2),
  scalar('pos_x', 'pos_x'), scalar('pos_y', 'pos_y'), scalar('pos_z', 'pos_z'),
  axis('vel', 'vel_x', 0), axis('vel', 'vel_y', 1), axis('vel', 'vel_z', 2),
  axis('accel', 'accel_x', 0), axis('accel', 'accel_y', 1), axis('accel', 'accel_z', 2),
  scalar('yaw', 'yaw'), scalar('pitch', 'pitch'), scalar('roll', 'roll'),
  scalar('airborne', 'airborne'),
  scalar('distance', 'distance_m'), scalar('distance_m', 'distance_m'),
  scalar('lap', 'lap'), scalar('lap_time', 'lap_time_s'), scalar('lap_time_s', 'lap_time_s'),
  scalar('race_progress', 'progress'), scalar('progress', 'progress'),
  scalar('drift_score', 'drift_score'), scalar('race_kind', 'race_kind'),
  scalar('car_model', 'car_model'), scalar('race_name', 'race_name'),
  scalar('race_reverse', 'race_reverse'),
  scalar('track', 'track'), scalar('map', 'map'), scalar('district', 'district'),
  scalar('input_device', 'input_device'),
  axis('wheel_slip_long', 'wheel_slip_long_0', 0),
  axis('wheel_slip_long', 'wheel_slip_long_1', 1),
  axis('wheel_slip_long', 'wheel_slip_long_2', 2),
  axis('wheel_slip_long', 'wheel_slip_long_3', 3),
  axis('wheel_slip_lat', 'wheel_slip_lat_0', 0),
  axis('wheel_slip_lat', 'wheel_slip_lat_1', 1),
  axis('wheel_slip_lat', 'wheel_slip_lat_2', 2),
  axis('wheel_slip_lat', 'wheel_slip_lat_3', 3),
  axis('wheel_susp', 'wheel_susp_0', 0), axis('wheel_susp', 'wheel_susp_1', 1),
  axis('wheel_susp', 'wheel_susp_2', 2), axis('wheel_susp', 'wheel_susp_3', 3),
  axis('wheel_surface', 'wheel_surface_0', 0), axis('wheel_surface', 'wheel_surface_1', 1),
  axis('wheel_surface', 'wheel_surface_2', 2), axis('wheel_surface', 'wheel_surface_3', 3),
  axis('wheel_ground', 'wheel_ground_0', 0), axis('wheel_ground', 'wheel_ground_1', 1),
  axis('wheel_ground', 'wheel_ground_2', 2), axis('wheel_ground', 'wheel_ground_3', 3),
  scalar('wheel_slip_fl', 'wheel_slip_fl'), scalar('wheel_slip_fr', 'wheel_slip_fr'),
  scalar('wheel_slip_rl', 'wheel_slip_rl'), scalar('wheel_slip_rr', 'wheel_slip_rr'),
  axis('ang_vel', 'ang_vel_x', 0), axis('ang_vel', 'ang_vel_y', 1), axis('ang_vel', 'ang_vel_z', 2),
  axis('brake_temp', 'brake_temp_fl', 0), axis('brake_temp', 'brake_temp_fr', 1),
  axis('brake_temp', 'brake_temp_rl', 2), axis('brake_temp', 'brake_temp_rr', 3),
  // Site short event names duplicate our internal events_* names.
  scalar('shifts_up', 'events_shifts_up'), scalar('events_shifts_up', 'events_shifts_up'),
  scalar('shifts_down', 'events_shifts_down'), scalar('events_shifts_down', 'events_shifts_down'),
  scalar('impacts', 'events_impacts'), scalar('events_impacts', 'events_impacts'),
  scalar('impact_dv', 'events_impact_dv'), scalar('events_impact_dv', 'events_impact_dv'),
  scalar('impact_speed', 'events_impact_speed'), scalar('events_impact_speed', 'events_impact_speed'),
  scalar('impact_with', 'events_impact_with'), scalar('events_impact_with', 'events_impact_with'),
  scalar('landings', 'events_landings'), scalar('events_landings', 'events_landings'),
  scalar('landing_speed', 'events_landing_speed'), scalar('events_landing_speed', 'events_landing_speed'),
  scalar('landing_air', 'events_landing_air'), scalar('events_landing_air', 'events_landing_air'),
  scalar('nitrous_starts', 'events_nitrous_starts'), scalar('events_nitrous_starts', 'events_nitrous_starts'),
  scalar('resets', 'events_resets'), scalar('events_resets', 'events_resets'),
  scalar('repairs', 'events_repairs'), scalar('events_repairs', 'events_repairs'),
  scalar('laps_completed', 'laps_completed'), scalar('race_finishes', 'race_finishes'),
];

export const TELEMETRY_RECORDER_JSONL_V8_ADDITIONS: JsonField[] = [
  scalar('race_position', 'race_position'), scalar('race_time_s', 'race_time_s'),
  scalar('best_lap_s', 'best_lap_s'), scalar('drift_pending', 'drift_pending'),
  scalar('drift_mult', 'drift_mult'), scalar('engine_load', 'engine_load'),
  scalar('manual', 'manual'), scalar('car_key', 'car_key'), scalar('area', 'area'),
  scalar('brake_temp_fl', 'brake_temp_fl'), scalar('brake_temp_fr', 'brake_temp_fr'),
  scalar('brake_temp_rl', 'brake_temp_rl'), scalar('brake_temp_rr', 'brake_temp_rr'),
  scalar('hydraulics_state', 'hydraulics_state'), scalar('hydraulics_mode', 'hydraulics_mode'),
  scalar('turbo_state', 'turbo_state'), scalar('drive_split', 'drive_split'),
  scalar('burnout', 'burnout'), scalar('finish_reason', 'finish_reason'),
  scalar('units', 'units'), scalar('dents', 'damage_dents'),
  axis('wheel_grip', 'wheel_grip_0', 0), axis('wheel_grip', 'wheel_grip_1', 1),
  axis('wheel_grip', 'wheel_grip_2', 2), axis('wheel_grip', 'wheel_grip_3', 3),
];

export const TELEMETRY_RECORDER_JSONL_V9_ADDITIONS: JsonField[] = [
  scalar('race_standing_start', 'race_standing_start'),
  scalar('race_lap_valid', 'race_lap_valid'), scalar('race_aborted', 'race_aborted'),
  scalar('race_route_key', 'race_route_key'), scalar('race_laps', 'race_laps'),
  scalar('race_racers', 'race_racers'), scalar('race_length_m', 'race_length_m'),
  scalar('last_lap_s', 'last_lap_s'), scalar('race_big_race', 'race_big_race'),
  scalar('race_gap_ahead_ms', 'race_gap_ahead_ms'), scalar('race_gap_behind_ms', 'race_gap_behind_ms'),
  scalar('input_analog', 'input_analog'),
  scalar('input_analog_throttle', 'input_analog_throttle'),
  scalar('input_analog_brake', 'input_analog_brake'),
  scalar('input_analog_steer', 'input_analog_steer'),
];

export const TELEMETRY_RECORDER_JSONL_V7 = [...TELEMETRY_RECORDER_JSONL_V7_FIELDS];
export const TELEMETRY_RECORDER_JSONL_V8 = [...TELEMETRY_RECORDER_JSONL_V7_FIELDS, ...TELEMETRY_RECORDER_JSONL_V8_ADDITIONS];
export const TELEMETRY_RECORDER_JSONL_V9 = [...TELEMETRY_RECORDER_JSONL_V8, ...TELEMETRY_RECORDER_JSONL_V9_ADDITIONS];
export const TELEMETRY_RECORDER_JSONL_V10 = [...TELEMETRY_RECORDER_JSONL_V9];
export const TELEMETRY_RECORDER_JSONL_V11 = [...TELEMETRY_RECORDER_JSONL_V9];
