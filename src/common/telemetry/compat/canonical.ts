// Canonical telemetry schema: the one internal shape every compat adapter reads
// into and writes from. Names are the site's snake_case spelling; units are
// metres, seconds, m/s and degrees where the site names degrees.

/** One cell value: a number, a flag as 1/0, or the cell's text. */
export type Cell = number | string;

/** A take's columns, keyed by canonical field name. */
export type CanonicalColumns = Record<string, Cell[]>;

/** A take read into the canonical type. */
export interface CanonicalTake {
  columns: CanonicalColumns;
  /** number of samples; every column has this length */
  n: number;
  /** rows are stored column-major; kept for adapters that need row access */
  sourceName?: string;
}

/** The canonical columns, in export order. */
export const CANONICAL_COLUMNS: readonly string[] = [
  'time_s', 'dt_s', 'frame', 'car_model', 'car_key', 'speed_mps',
  'speed_fwd', 'distance_m', 'rpm', 'rpm_idle', 'rpm_redline', 'rpm_max',
  'gear', 'manual', 'throttle', 'brake', 'handbrake', 'steer', 'steer_deg',
  'clutch', 'engine_load', 'nitrous', 'nitrous_on', 'turbo', 'boost',
  'pos_x', 'pos_y', 'pos_z', 'vel_x', 'vel_y', 'vel_z', 'accel_x',
  'accel_y', 'accel_z', 'ang_vel_x', 'ang_vel_y', 'ang_vel_z', 'yaw',
  'pitch', 'roll', 'airborne', 'slip_deg',
  'wheel_slip_long_0', 'wheel_slip_long_1', 'wheel_slip_long_2',
  'wheel_slip_long_3', 'wheel_slip_lat_0', 'wheel_slip_lat_1',
  'wheel_slip_lat_2', 'wheel_slip_lat_3', 'wheel_susp_0', 'wheel_susp_1',
  'wheel_susp_2', 'wheel_susp_3', 'wheel_surface_0', 'wheel_surface_1',
  'wheel_surface_2', 'wheel_surface_3',
  'events_impacts', 'events_impact_dv', 'events_impact_speed',
  'events_impact_with', 'events_impact_dir_x', 'events_impact_dir_y',
  'events_landings', 'events_landing_air', 'events_landing_speed',
  'events_resets', 'events_repairs', 'events_nitrous_starts',
  'events_shifts_up', 'events_shifts_down',
  'lap', 'lap_time_s', 'progress', 'drift_score', 'race_kind', 'race_name',
  'race_laps',
  // v3 additions: site newer recording fields + our extras in snake_case
  'recorded_at', 'best_lap', 'track', 'map', 'district', 'area', 'state_finished',
  'race_lap_time', 'race_time_s', 'best_lap_s',
  'race_position', 'race_reverse', 'race_standing_start', 'race_lap_valid',
  'race_aborted', 'race_route_key', 'race_length_m', 'race_big_race',
  'race_gap_ahead_ms', 'race_gap_behind_ms',
  'laps_completed', 'race_finishes', 'drive_split', 'burnout', 'turbo_state',
  'drift_pending', 'drift_mult',
  'brake_temp_fl', 'brake_temp_fr', 'brake_temp_rl', 'brake_temp_rr',
  'wheel_slip_fl', 'wheel_slip_fr', 'wheel_slip_rl', 'wheel_slip_rr',
  'vel_local_x', 'vel_local_y', 'vel_local_z',
  'events_impact_dir_z',
  // our Blackbox extras (outer left)
  'car_present', 'lights',
  'signals_left', 'signals_right', 'signals_hazards', 'signals_gps', 'signals_lit',
  'body_hood', 'body_trunk', 'body_door_left', 'body_door_right',
  'horn', 'neon_on', 'neon_color_r', 'neon_color_g', 'neon_color_b',
  'damage_on', 'damage_dents',
  'drift_on', 'drift_handling', 'cruise_on', 'cruise_target',
  'wheel_spin_0', 'wheel_spin_1', 'wheel_spin_2', 'wheel_spin_3',
  'wheel_hot_brakes',
  'wheel_brake_glow_0', 'wheel_brake_glow_1', 'wheel_brake_glow_2', 'wheel_brake_glow_3',
  'wheel_brake_torque_0', 'wheel_brake_torque_1', 'wheel_brake_torque_2', 'wheel_brake_torque_3',
  'wheel_ground_0', 'wheel_ground_1', 'wheel_ground_2', 'wheel_ground_3',
  'wheel_grip_0', 'wheel_grip_1', 'wheel_grip_2', 'wheel_grip_3',
  'hydraulics_state', 'hydraulics_mode',
] as const;

export type CanonicalColumn = string;

/** The columns a file must carry to be a readable take. */
export const REQUIRED_COLUMNS = ['time_s', 'speed_mps', 'pos_x', 'pos_y'] as const;

/** Known canonical names as a set, for validating adapter output. */
export const CANONICAL_SET = new Set<string>(CANONICAL_COLUMNS);

/** A header cell mapped to a canonical column, with its multiplier. */
export interface Column {
  name: string;
  index: number;
  scale: number;
}

/** A CSV header resolved into canonical terms. */
export interface ResolvedColumns {
  /** external header name -> cell index */
  index: Record<string, number>;
  /** canonical name -> the external name that supplies it */
  source: Record<string, string>;
  /** canonical columns the file carries, in canonical export order */
  columns: Column[];
}

/** One key in a JSONL sample and the canonical column it fills. */
export interface JsonField {
  key: string;
  name: string;
  scale: number;
  /** when the sample key holds an array, which element to read */
  axis?: number;
}

/** A source-column table: external name -> [canonical name, multiplier]. */
export type SourceTable = Record<string, [string, number]>;

/** Rules where one canonical column has a preferred external spelling. */
export type PreferTable = Record<string, string[]>;
