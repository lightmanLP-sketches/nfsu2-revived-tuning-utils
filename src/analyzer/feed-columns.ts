// Analyzer-only feed columns: fields the BLACKBOX 4.2 recorder writes that are
// not part of the canonical site-export column set (compat-in.ts), plus the
// small transforms that turn a take's raw columns into a run's car facts,
// analog-input flags, calibration ranges and applied calibration.
//
// compat-in.ts stays the single owner of its conversion semantics; this module
// adds the analyzer's own extra names beside it and never rewrites a column
// compat-in already resolves.

import type { Column } from '../common/telemetry/compat-in';
import type { Channel, RunColumns } from './model';

/**
 * Feed column -> canonical analyzer column. Names that compat-in already knows
 * are absent here on purpose; `resolveExtraColumns` right-pads them after the
 * canonical ones.
 */
export const EXTRA_SOURCE: Record<string, [string, number]> = {
  // race / place facts
  'race.reverse': ['race_reverse', 1],
  track: ['track', 1],
  map: ['map', 1],
  district: ['district', 1],
  // game state (only the finish flag has a future recorder use)
  'state.finished': ['state_finished', 1],
  // wheel contact and impact axis
  'wheels.ground.0': ['wheel_ground_0', 1],
  'wheels.ground.1': ['wheel_ground_1', 1],
  'wheels.ground.2': ['wheel_ground_2', 1],
  'wheels.ground.3': ['wheel_ground_3', 1],
  'events.impactDir.2': ['events_impact_dir_z', 1],
  // race facts from BLACKBOX 4.3 to 5.1 takes, in their feed spelling
  'race.routeKey': ['race_route_key', 1],
  'race.standingStart': ['race_standing_start', 1],
  'race.lapValid': ['race_lap_valid', 1],
  'race.aborted': ['race_aborted', 1],
  'race.position': ['race_position', 1],
  'race.gapAheadMs': ['race_gap_ahead_ms', 1],
  'race.gapBehindMs': ['race_gap_behind_ms', 1],
  'race.raceTime': ['race_time_s', 1],
  // the game's sector lines: latched (v3) or one row per crossing (4.3 to 5.1)
  'sector.lap': ['sector_lap', 1],
  'sector.n': ['sector_n', 1],
  'sector.count': ['sector_count', 1],
  'sector.ms': ['sector_ms', 1],
  'sector.pb': ['sector_pb', 1],
  'sector.valid': ['sector_valid', 1],
  sector_crossings: ['sector_crossings', 1],
  sector_lap: ['sector_lap', 1],
  sector_n: ['sector_n', 1],
  sector_count: ['sector_count', 1],
  sector_ms: ['sector_ms', 1],
  sector_pb: ['sector_pb', 1],
  sector_valid: ['sector_valid', 1],
  // per-wheel readings the game reports
  ...wheelColumns('wheels.grip.', 'wheel_grip_', ['0', '1', '2', '3']),
  ...wheelColumns('wheels.brakeTorque.', 'wheel_brake_torque_', ['0', '1', '2', '3']),
  ...wheelColumns('wheels.brakeGlow.', 'wheel_brake_glow_', ['0', '1', '2', '3']),
  ...wheelColumns('wheels.brakeTemp.', 'brake_temp_', ['fl', 'fr', 'rl', 'rr']),
};

/** Four per-wheel columns: feed prefix + 0..3 (front left, front right, rear left, rear right). */
function wheelColumns(feedPrefix: string, prefix: string, names: string[]): Record<string, [string, number]> {
  return Object.fromEntries(names.map((name, wheel) => [feedPrefix + wheel, [prefix + name, 1] as [string, number]]));
}

/**
 * BLACKBOX 4.3 to 5.1 wrote these race facts only on the row where they
 * changed. Current takes repeat them on every row (REG-0003), so this only
 * fills the gaps of those older files; a file without gaps is left as it is.
 */
const WRITTEN_ON_CHANGE = [
  'race_route_key', 'race_standing_start', 'race_lap_valid', 'race_aborted',
];
const EMPTIED = '~';

export function fillOlderTakes(c: RunColumns): void {
  for (const name of WRITTEN_ON_CHANGE) {
    const column = c[name];
    if (!column) continue;
    let last: Channel[number] = null;
    for (let row = 0; row < column.length; row++) {
      const cell = column[row];
      if (cell === '' || cell === null) column[row] = last;
      else last = column[row] = cell === EMPTIED ? null : cell;
    }
  }
}

export const EXTRA_COLUMNS = new Set(Object.values(EXTRA_SOURCE).map(([name]) => name));

/** Car-fact columns are `info.<field>` on the first row only; kept by prefix. */
export function isInfoColumn(name: string): boolean {
  return name.startsWith('info.');
}

/**
 * Resolve the analyzer-only columns of a header: the static extras above plus
 * every `info.*` car-fact column, which keeps its feed name so `car-info.ts`
 * can pick the optional car facts out of the first row.
 */
export function resolveExtraColumns(head: string[]): Column[] {
  const out: Column[] = [];
  head.forEach((raw, index) => {
    const name = String(raw).trim();
    if (isInfoColumn(name)) {
      out.push({ name, index, scale: 1 });
      return;
    }
    const mapped = EXTRA_SOURCE[name];
    if (mapped) out.push({ name: mapped[0], index, scale: mapped[1] });
  });
  return out;
}

/** True when parse should keep this canonical column. */
export function isExtraColumn(name: string): boolean {
  return EXTRA_COLUMNS.has(name) || isInfoColumn(name);
}

/**
 * A numeric column that began part way through a take (the recorder adds
 * columns as the game sends them) is blank before that: no value, not text.
 * Every feed column is written on every row (CSV is not compressed), so this
 * is only for sparse/older files.
 */
const NUMERIC_COLUMNS = new Set([
  'time_s', 'dt_s', 'frame', 'speed_mps', 'speed_fwd', 'distance_m', 'rpm',
  'rpm_idle', 'rpm_redline', 'rpm_max', 'gear', 'manual', 'throttle', 'brake',
  'handbrake', 'steer', 'steer_deg', 'clutch', 'engine_load', 'nitrous',
  'nitrous_on', 'turbo', 'boost', 'pos_x', 'pos_y', 'pos_z', 'vel_x', 'vel_y',
  'vel_z', 'accel_x', 'accel_y', 'accel_z', 'ang_vel_x', 'ang_vel_y',
  'ang_vel_z', 'yaw', 'pitch', 'roll', 'airborne', 'slip_deg',
  'wheel_slip_long_0', 'wheel_slip_long_1', 'wheel_slip_long_2',
  'wheel_slip_long_3', 'wheel_slip_lat_0', 'wheel_slip_lat_1',
  'wheel_slip_lat_2', 'wheel_slip_lat_3', 'wheel_susp_0', 'wheel_susp_1',
  'wheel_susp_2', 'wheel_susp_3', 'wheel_ground_0', 'wheel_ground_1',
  'wheel_ground_2', 'wheel_ground_3', 'events_impacts', 'events_impact_dv',
  'events_impact_speed', 'events_impact_dir_x', 'events_impact_dir_y',
  'events_impact_dir_z', 'events_landings', 'events_landing_air',
  'events_landing_speed', 'events_resets', 'events_repairs',
  'events_nitrous_starts', 'events_shifts_up', 'events_shifts_down', 'lap',
  'lap_time_s', 'progress', 'drift_score', 'race_laps', 'track',
  'race_reverse', 'state_finished',
]);

export function blankNumericToNull(c: RunColumns): void {
  for (const key of Object.keys(c)) {
    const a = c[key];
    if (!Array.isArray(a)) continue;
    const info = isInfoColumn(key);
    const numeric = info
      ? a.some((v) => typeof v === 'number')
      : NUMERIC_COLUMNS.has(key) || a.some((v) => typeof v === 'number');
    if (!numeric) continue;
    let any = false;
    for (let i = 0; i < a.length; i++) {
      if (a[i] === '') a[i] = null;
      else if (typeof a[i] === 'number') any = true;
    }
    // An entirely blank optional numeric column is absent, not a measured zero.
    if (!any && !info) delete c[key];
  }
}

/** Were the pedals and the wheel analog (pad, wheel) or plain on/off keys? */
export function inputKind(c: RunColumns): { pedals: boolean; steer: boolean } {
  const share = (a: Channel | undefined, test: (v: number) => boolean) =>
    a ? a.filter((v): v is number => typeof v === 'number' && test(v)).length / a.length : 0;
  return {
    pedals:
      share(c.throttle, (v) => v > 0.03 && v < 0.97) + share(c.brake, (v) => v > 0.03 && v < 0.97) > 0.02,
    steer: share(c.steer, (v) => Math.abs(v) > 0.03 && Math.abs(v) < 0.97) > 0.03,
  };
}

/** A calibration's raw range per control, for the "your recordings read X…Y" hint. */
export function inputRanges(c: RunColumns): Record<string, [number, number] | null> {
  const seen: Record<string, [number, number] | null> = {};
  const look = (key: string, a: Channel | undefined) => {
    let lo = 1,
      hi = 0;
    if (a) {
      for (const value of a) {
        const v = typeof value === 'number' ? value : 0;
        const m = Math.abs(v) || 0;
        if (m > hi) hi = m;
        if (m > 0 && m < lo) lo = m;
      }
    }
    seen[key] = hi ? [lo, hi] : null;
  };
  for (const [key] of [
    ['throttle'],
    ['brake'],
    ['handbrake'],
    ['steer'],
  ])
    look(key, c[key]);
  return seen;
}

export interface Calibration {
  thrDead: number;
  thrMax: number;
  brkDead: number;
  brkMax: number;
  strDead: number;
  strMax: number;
}

/**
 * Apply the settings' controller calibration in place: below a dead zone counts
 * as released, above the top point as floored / full lock. Percentages, as the
 * settings screen stores them.
 */
export function applyCalibration(c: RunColumns, cal: Calibration): void {
  const pedals: [string, number, number][] = [
    ['throttle', cal.thrDead, cal.thrMax],
    ['brake', cal.brkDead, cal.brkMax],
    ['handbrake', cal.brkDead, cal.brkMax],
  ];
  for (const [key, dead, top] of pedals) {
    const a = c[key];
    if (!a) continue;
    const lo = dead / 100,
      hi = top / 100;
    (c as Record<string, Channel>)[key] = a.map((v) => (typeof v !== 'number' || v < lo ? 0 : v >= hi ? 1 : v));
  }
  if (c.steer) {
    const lo = cal.strDead / 100,
      hi = cal.strMax / 100;
    c.steer = c.steer.map((v) =>
      typeof v !== 'number' || Math.abs(v) < lo ? 0 : Math.abs(v) >= hi ? Math.sign(v) : v,
    );
  }
}
