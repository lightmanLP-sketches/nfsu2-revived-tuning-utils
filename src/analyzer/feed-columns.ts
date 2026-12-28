// Analyzer-only column handling: compat owns every recording/feed column name
// and converts it to the canonical snake_case schema; this module only adds the
// dynamic `info_*` car-fact columns and applies analyzer-side transforms
// (input detection, calibration, older-take gap filling).

import type { Column } from '@nfsu2/common/telemetry/compat-in';
import { canonicalInfoColumn, isInfoColumn as isCanonicalInfoColumn } from '@nfsu2/common/telemetry/compat/format/blackbox/InfoColumns';
import type { Channel, RunColumns } from './model';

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
    let needsWrite = false;
    for (let row = 0; row < column.length; row++) {
      const cell = column[row];
      if (cell === '' || cell === null || cell === EMPTIED) {
        needsWrite = true;
        break;
      }
    }
    if (!needsWrite) continue;
    const copy = column instanceof Float64Array ? new Float64Array(column) : column.slice();
    c[name] = copy;
    let last: Channel[number] = null;
    for (let row = 0; row < copy.length; row++) {
      const cell = copy[row];
      if (cell === '' || cell === null) copy[row] = last;
      else last = copy[row] = cell === EMPTIED ? null : cell;
    }
  }
}

/** Cooperative variant of `fillOlderTakes`, yielding between chunks. */
export async function fillOlderTakesInSlices(c: RunColumns, pause: () => Promise<void>): Promise<void> {
  for (const name of WRITTEN_ON_CHANGE) {
    const column = c[name];
    if (!column) continue;
    let needsWrite = false;
    for (let row = 0; row < column.length; row++) {
      const cell = column[row];
      if (cell === '' || cell === null || cell === EMPTIED) {
        needsWrite = true;
        break;
      }
      if (row > 0 && (row & 0x3fff) === 0) await pause();
    }
    if (!needsWrite) continue;
    const copy = column instanceof Float64Array ? new Float64Array(column) : column.slice();
    c[name] = copy;
    let last: Channel[number] = null;
    for (let row = 0; row < copy.length; row++) {
      const cell = copy[row];
      if (cell === '' || cell === null) copy[row] = last;
      else last = copy[row] = cell === EMPTIED ? null : cell;
      if (row > 0 && (row & 0x3fff) === 0) await pause();
    }
  }
}

/** Car-fact columns are canonical snake_case `info_*` on the first row only. */
export function isInfoColumn(name: string): boolean {
  return isCanonicalInfoColumn(name);
}

/**
 * The dynamic `info_*` car-fact columns of a header. Legacy dotted names are
 * normalized here too, so old takes reach the analyzer in canonical form.
 */
export function resolveInfoColumns(head: string[]): Column[] {
  const out: Column[] = [];
  head.forEach((raw, index) => {
    const canonical = canonicalInfoColumn(String(raw).trim());
    if (canonical) out.push({ name: canonical, index, scale: 1 });
  });
  return out;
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
    if (isInfoColumn(key)) continue;
    const a = c[key];
    if (!Array.isArray(a)) continue;
    const numeric = NUMERIC_COLUMNS.has(key) || a.some((v) => typeof v === 'number');
    if (!numeric) continue;
    let any = false;
    let hasEmpty = false;
    for (let i = 0; i < a.length; i++) {
      if (a[i] === '') hasEmpty = true;
      else if (typeof a[i] === 'number') any = true;
    }
    // An entirely blank optional numeric column is absent, not a measured zero.
    if (!any) {
      delete c[key];
      continue;
    }
    if (hasEmpty) {
      const copy = a.slice();
      for (let i = 0; i < copy.length; i++) if (copy[i] === '') copy[i] = null;
      c[key] = copy;
    }
  }
}

/** Cooperative variant of blankNumericToNull for a live run being prepared. */
export async function blankNumericToNullInSlices(c: RunColumns, pause: () => Promise<void>): Promise<void> {
  for (const key of Object.keys(c)) {
    if (isInfoColumn(key)) continue;
    const a = c[key];
    if (!Array.isArray(a)) continue;
    const numeric = NUMERIC_COLUMNS.has(key) || a.some((v) => typeof v === 'number');
    if (!numeric) continue;
    let any = false;
    let hasEmpty = false;
    for (let i = 0; i < a.length; i++) {
      if (a[i] === '') hasEmpty = true;
      else if (typeof a[i] === 'number') any = true;
      if (i > 0 && (i & 0x3FFF) === 0) await pause();
    }
    if (!any) {
      delete c[key];
    } else if (hasEmpty) {
      const copy = a.slice();
      for (let i = 0; i < copy.length; i++) {
        if (copy[i] === '') copy[i] = null;
        if (i > 0 && (i & 0x3FFF) === 0) await pause();
      }
      c[key] = copy;
    }
  }
}

/** Were the pedals and the wheel analog (pad, wheel) or plain on/off keys? */
export function inputKind(c: RunColumns): { pedals: boolean; steer: boolean } {
  const share = (a: Channel | undefined, test: (v: number) => boolean) => {
    if (!a || !a.length) return 0;
    let count = 0;
    for (let i = 0; i < a.length; i++) {
      const v = a[i];
      if (typeof v === 'number' && test(v)) count++;
    }
    return count / a.length;
  };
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

/** Cooperative variant of `applyCalibration`, yielding between chunks. */
export async function applyCalibrationInSlices(c: RunColumns, cal: Calibration, pause: () => Promise<void>): Promise<void> {
  const replace = async (key: string, map: (v: Channel[number]) => Channel[number]): Promise<void> => {
    const a = c[key];
    if (!a) return;
    const out = a instanceof Float64Array ? new Float64Array(a.length) : new Array(a.length);
    for (let i = 0; i < a.length; i++) {
      out[i] = map(a[i]);
      if (i > 0 && (i & 0x3fff) === 0) await pause();
    }
    (c as Record<string, Channel>)[key] = out as Channel;
  };
  for (const [key, dead, top] of [
    ['throttle', cal.thrDead, cal.thrMax],
    ['brake', cal.brkDead, cal.brkMax],
    ['handbrake', cal.brkDead, cal.brkMax],
  ] as [string, number, number][]) {
    const lo = dead / 100, hi = top / 100;
    await replace(key, (v) => (typeof v !== 'number' || v < lo ? 0 : v >= hi ? 1 : v));
  }
  if (c.steer) {
    const lo = cal.strDead / 100, hi = cal.strMax / 100;
    await replace('steer', (v) => (typeof v !== 'number' || Math.abs(v) < lo ? 0 : Math.abs(v) >= hi ? Math.sign(v) : v));
  }
}
