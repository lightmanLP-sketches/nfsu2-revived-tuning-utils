// The recorder writes every approved car field exactly as the game sent it.
// Extra fields are listed in one place so a field decision changes one list.
// Feed fields recorded in addition to the car message's own whitelist.
/** Recorder format: v3 is locked; v4 is temporary until its added fields are approved. */
export const RECORDER_FORMAT = { id: 'v4-blackbox', version: 4, status: 'temporary' } as const;

/** v3 approved extras, locked. Do not add fields here. */
export const EXTRA_FIELDS_V3 = [
  'race.driftScore',
  'race.kind',
  'race.lap',
  'race.lastLap',
  'race.name',
  'race.progress',
  'track',
  'map',
  'district',
  'state.finished',
  'race.lapTime',
  'race.raceTime',
] as const;

/** Temporary v4 additions (pending approval); each row is justified in context/formats/v4-blackbox.md. */
export const EXTRA_FIELDS_V4_TEMPORARY = [
  'race.reverse',
  'race.laps',
  'race.position',
  'race.routeKey',
  'race.standingStart',
  'race.lapValid',
  'race.aborted',
  'race.gapAheadMs',
  'race.gapBehindMs',
  // approved for 5.x (context/history/blackbox-5-port.md): the game's sector crossings
  'sector.crossings',
  'sector.lap',
  'sector.n',
  'sector.count',
  'sector.ms',
  'sector.pb',
  'sector.valid',
] as const;

export const EXTRA_FIELDS = [
  ...EXTRA_FIELDS_V3,
  ...EXTRA_FIELDS_V4_TEMPORARY,
] as const;

export const MAX_ROWS = 300000;
export const FEED_EVENT = 'nfsu2-blackbox-feed';
export const FEED_LISTENER_EVENT = 'nfsu2-blackbox-feed';

// The car's own fields: only these are recorded, with their children. Envelope,
// game state, race/police state, position, view and weather stay out.
export const CAR_FIELDS = [
  'frame', 'time', 'dt', 'car', 'carModel', 'carKey',
  'speed', 'speedFwd', 'distance',
  'rpm', 'rpmIdle', 'rpmRedline', 'rpmMax', 'gear', 'manual',
  'throttle', 'brake', 'handbrake', 'steer', 'steerAngle', 'clutch',
  'engineLoad', 'nitrous', 'nitrousOn', 'turbo', 'boost',
  'lights', 'signals', 'body', 'hydraulics', 'horn', 'neon', 'damage',
  'pos', 'vel', 'velLocal', 'accel', 'angVel', 'yaw', 'pitch', 'roll',
  'airborne', 'slipAngle', 'wheels',
  'drift', 'cruise',
  'events.shiftsUp', 'events.shiftsDown', 'events.impacts',
  'events.impactDv', 'events.impactDir', 'events.impactSpeed',
  'events.impactWith', 'events.landings', 'events.landingSpeed',
  'events.landingAir', 'events.nitrousStarts', 'events.resets',
  'events.repairs',
  ...EXTRA_FIELDS,
] as const;

// Facts from the game's car-info message. Name, rating, stance and cosmetic
// dyno fields are intentionally not recorded.
export const CAR_INFO_FIELDS = [
  'drivetrain', 'rearShare', 'mass', 'power', 'topSpeed', 'gears',
  'gearRatios', 'reverseRatio', 'finalDrive', 'curve', 'nitrousMax',
  'boostMax', 'dyno',
  // approved for 5.x (context/history/blackbox-5-port.md): the parts fitted, tier 0 to 3
  'upgrades',
] as const;

// Feed field -> v3-blackbox column name (snake_case), plus a value multiplier.
// The recorder reads the game feed's own names and writes v3 names.
const DEG = 180 / Math.PI;
export const V3_COLUMN: Record<string, [string, number]> = {
  frame: ['frame', 1],
  time: ['time_s', 1],
  dt: ['dt_s', 1],
  car: ['car_present', 1],
  carModel: ['car_model', 1],
  carKey: ['car_key', 1],
  speed: ['speed_mps', 1],
  speedFwd: ['speed_fwd', 1],
  distance: ['distance_m', 1],
  rpm: ['rpm', 1],
  rpmIdle: ['rpm_idle', 1],
  rpmRedline: ['rpm_redline', 1],
  rpmMax: ['rpm_max', 1],
  gear: ['gear', 1],
  manual: ['manual', 1],
  throttle: ['throttle', 1],
  brake: ['brake', 1],
  handbrake: ['handbrake', 1],
  steer: ['steer', 1],
  steerAngle: ['steer_deg', DEG],
  clutch: ['clutch', 1],
  engineLoad: ['engine_load', 1],
  nitrous: ['nitrous', 1],
  nitrousOn: ['nitrous_on', 1],
  turbo: ['turbo', 1],
  boost: ['boost', 1],
  lights: ['lights', 1],
  'signals.left': ['signals_left', 1],
  'signals.right': ['signals_right', 1],
  'signals.hazards': ['signals_hazards', 1],
  'signals.gps': ['signals_gps', 1],
  'signals.lit': ['signals_lit', 1],
  'body.hood': ['body_hood', 1],
  'body.trunk': ['body_trunk', 1],
  'body.doorLeft': ['body_door_left', 1],
  'body.doorRight': ['body_door_right', 1],
  'hydraulics.state': ['hydraulics_state', 1],
  'hydraulics.mode': ['hydraulics_mode', 1],
  horn: ['horn', 1],
  'neon.on': ['neon_on', 1],
  'neon.color.0': ['neon_color_r', 1],
  'neon.color.1': ['neon_color_g', 1],
  'neon.color.2': ['neon_color_b', 1],
  'damage.on': ['damage_on', 1],
  'damage.dents': ['damage_dents', 1],
  'pos.0': ['pos_x', 1],
  'pos.1': ['pos_y', 1],
  'pos.2': ['pos_z', 1],
  'vel.0': ['vel_x', 1],
  'vel.1': ['vel_y', 1],
  'vel.2': ['vel_z', 1],
  'velLocal.0': ['vel_local_x', 1],
  'velLocal.1': ['vel_local_y', 1],
  'velLocal.2': ['vel_local_z', 1],
  'accel.0': ['accel_x', 1],
  'accel.1': ['accel_y', 1],
  'accel.2': ['accel_z', 1],
  'angVel.0': ['ang_vel_x', 1],
  'angVel.1': ['ang_vel_y', 1],
  'angVel.2': ['ang_vel_z', 1],
  yaw: ['yaw', 1],
  pitch: ['pitch', 1],
  roll: ['roll', 1],
  airborne: ['airborne', 1],
  slipAngle: ['slip_deg', DEG],
  'wheels.slipLong.0': ['wheel_slip_long_0', 1],
  'wheels.slipLong.1': ['wheel_slip_long_1', 1],
  'wheels.slipLong.2': ['wheel_slip_long_2', 1],
  'wheels.slipLong.3': ['wheel_slip_long_3', 1],
  'wheels.slipLat.0': ['wheel_slip_lat_0', 1],
  'wheels.slipLat.1': ['wheel_slip_lat_1', 1],
  'wheels.slipLat.2': ['wheel_slip_lat_2', 1],
  'wheels.slipLat.3': ['wheel_slip_lat_3', 1],
  'wheels.susp.0': ['wheel_susp_0', 1],
  'wheels.susp.1': ['wheel_susp_1', 1],
  'wheels.susp.2': ['wheel_susp_2', 1],
  'wheels.susp.3': ['wheel_susp_3', 1],
  'wheels.surface.0': ['wheel_surface_0', 1],
  'wheels.surface.1': ['wheel_surface_1', 1],
  'wheels.surface.2': ['wheel_surface_2', 1],
  'wheels.surface.3': ['wheel_surface_3', 1],
  'wheels.ground.0': ['wheel_ground_0', 1],
  'wheels.ground.1': ['wheel_ground_1', 1],
  'wheels.ground.2': ['wheel_ground_2', 1],
  'wheels.ground.3': ['wheel_ground_3', 1],
  'wheels.spin.0': ['wheel_spin_0', 1],
  'wheels.spin.1': ['wheel_spin_1', 1],
  'wheels.spin.2': ['wheel_spin_2', 1],
  'wheels.spin.3': ['wheel_spin_3', 1],
  'wheels.hotBrakes': ['wheel_hot_brakes', 1],
  'wheels.brakeGlow.0': ['wheel_brake_glow_0', 1],
  'wheels.brakeGlow.1': ['wheel_brake_glow_1', 1],
  'wheels.brakeGlow.2': ['wheel_brake_glow_2', 1],
  'wheels.brakeGlow.3': ['wheel_brake_glow_3', 1],
  'wheels.brakeTemp.0': ['brake_temp_fl', 1],
  'wheels.brakeTemp.1': ['brake_temp_fr', 1],
  'wheels.brakeTemp.2': ['brake_temp_rl', 1],
  'wheels.brakeTemp.3': ['brake_temp_rr', 1],
  'wheels.grip.0': ['wheel_grip_0', 1],
  'wheels.grip.1': ['wheel_grip_1', 1],
  'wheels.grip.2': ['wheel_grip_2', 1],
  'wheels.grip.3': ['wheel_grip_3', 1],
  'wheels.brakeTorque.0': ['wheel_brake_torque_0', 1],
  'wheels.brakeTorque.1': ['wheel_brake_torque_1', 1],
  'wheels.brakeTorque.2': ['wheel_brake_torque_2', 1],
  'wheels.brakeTorque.3': ['wheel_brake_torque_3', 1],
  'drift.on': ['drift_on', 1],
  'drift.handling': ['drift_handling', 1],
  'cruise.on': ['cruise_on', 1],
  'cruise.target': ['cruise_target', 1],
  'events.shiftsUp': ['events_shifts_up', 1],
  'events.shiftsDown': ['events_shifts_down', 1],
  'events.impacts': ['events_impacts', 1],
  'events.impactDv': ['events_impact_dv', 1],
  'events.impactDir.0': ['events_impact_dir_x', 1],
  'events.impactDir.1': ['events_impact_dir_y', 1],
  'events.impactDir.2': ['events_impact_dir_z', 1],
  'events.impactSpeed': ['events_impact_speed', 1],
  'events.impactWith': ['events_impact_with', 1],
  'events.landings': ['events_landings', 1],
  'events.landingSpeed': ['events_landing_speed', 1],
  'events.landingAir': ['events_landing_air', 1],
  'events.nitrousStarts': ['events_nitrous_starts', 1],
  'events.resets': ['events_resets', 1],
  'events.repairs': ['events_repairs', 1],
  'events.lapsCompleted': ['laps_completed', 1],
  'events.raceFinishes': ['race_finishes', 1],
  'race.driftScore': ['drift_score', 1],
  'race.kind': ['race_kind', 1],
  'race.lap': ['lap', 1],
  'race.lastLap': ['lap_time_s', 1],
  'race.name': ['race_name', 1],
  'race.progress': ['progress', 1],
  'race.lapTime': ['race_lap_time', 1],
  'race.raceTime': ['race_time_s', 1],
  'state.finished': ['state_finished', 1],
  track: ['track', 1],
  map: ['map', 1],
  district: ['district', 1],
};

/** Temporary v4 column table: pending race and sector fields moved out of v3. */
export const V4_COLUMN_TEMPORARY: Record<string, [string, number]> = {
  'race.reverse': ['race_reverse', 1],
  'race.laps': ['race_laps', 1],
  'race.position': ['race_position', 1],
  'race.routeKey': ['race_route_key', 1],
  'race.standingStart': ['race_standing_start', 1],
  'race.lapValid': ['race_lap_valid', 1],
  'race.aborted': ['race_aborted', 1],
  'race.gapAheadMs': ['race_gap_ahead_ms', 1],
  'race.gapBehindMs': ['race_gap_behind_ms', 1],
  'sector.crossings': ['sector_crossings', 1],
  'sector.lap': ['sector_lap', 1],
  'sector.n': ['sector_n', 1],
  'sector.count': ['sector_count', 1],
  'sector.ms': ['sector_ms', 1],
  'sector.pb': ['sector_pb', 1],
  'sector.valid': ['sector_valid', 1],
};

export function v3Column(feedKey: string): string {
  return V3_COLUMN[feedKey]?.[0] ?? feedKey;
}

export function v3Scale(feedKey: string): number {
  return V3_COLUMN[feedKey]?.[1] ?? 1;
}

export function v4Column(feedKey: string): string {
  return V4_COLUMN_TEMPORARY[feedKey]?.[0] ?? v3Column(feedKey);
}

export function v4Scale(feedKey: string): number {
  return V4_COLUMN_TEMPORARY[feedKey]?.[1] ?? v3Scale(feedKey);
}

/** Map a feed key using the active recorder format version. */
export function recorderColumn(feedKey: string): string {
  return RECORDER_FORMAT.version >= 4 ? v4Column(feedKey) : v3Column(feedKey);
}

export function recorderScale(feedKey: string): number {
  return RECORDER_FORMAT.version >= 4 ? v4Scale(feedKey) : v3Scale(feedKey);
}

/** car-info fact name -> v3 snake_case name under the `info.` prefix. */
export function v3InfoColumn(infoKey: string): string {
  if (infoKey === 'recordedAt') return 'recorded_at';
  if (infoKey === 'bestLap') return 'best_lap';
  const map: Record<string, string> = {
    rearShare: 'rear_share',
    topSpeed: 'top_speed',
    gearRatios: 'gear_ratios',
    reverseRatio: 'reverse_ratio',
    finalDrive: 'final_drive',
    nitrousMax: 'nitrous_max',
    boostMax: 'boost_max',
  };
  const parts = infoKey.split('.');
  parts[0] = map[parts[0]] ?? parts[0];
  return 'info.' + parts.join('.');
}
