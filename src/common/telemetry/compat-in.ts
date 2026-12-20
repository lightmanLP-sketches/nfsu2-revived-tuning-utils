// One reader for the shapes this project meets, all turned into the same
// canonical columns:
//
//   - a Blackbox take: the game feed's own field names (`time`, `pos.0`,
//     `wheels.slipLong.2`, radians for angles);
//   - another logger's file: the site's snake_case session export, of which the
//     smaller "lap recorder" column set is a subset (`time_s`, `pos_x`,
//     `slip_deg`, degrees for angles);
//   - the site's `rig-telemetry` JSONL export: a JSON header line, then one
//     flat `snake_case` sample per line (`time`, `pos: [x, y, z]`).
//
// Units come out fixed: metres, seconds, m/s, radians per second, and degrees
// for `slip_deg` / `steer_deg`, the way the site's export names them. A source
// column this table does not know is dropped - nothing is guessed.

/** A canonical column: its name, the cell it lives in, and its multiplier. */
export interface Column {
  name: string;
  index: number;
  scale: number;
}

/** A file's header, read into canonical terms. */
export interface ResolvedColumns {
  /** header name -> cell index */
  index: Record<string, number>;
  /** canonical name -> the header name that supplies it */
  source: Record<string, string>;
  /** the columns the file carries, in export order */
  columns: Column[];
}

  // source column -> [canonical column, multiplier]
  const SOURCE: Record<string, [string, number]> = {
    // --- the site's own session export, already the canonical spelling ---
    time_s: ['time_s', 1],
    dt_s: ['dt_s', 1],
    frame: ['frame', 1],
    car_model: ['car_model', 1],
    car_key: ['car_key', 1],
    speed_mps: ['speed_mps', 1],
    speed_kmh: ['speed_mps', 1 / 3.6],
    rpm: ['rpm', 1],
    rpm_redline: ['rpm_redline', 1],
    gear: ['gear', 1],
    throttle: ['throttle', 1],
    brake: ['brake', 1],
    handbrake: ['handbrake', 1],
    clutch: ['clutch', 1],
    steer: ['steer', 1],
    steer_deg: ['steer_deg', 1],
    boost: ['boost', 1],
    nitrous: ['nitrous', 1],
    slip_deg: ['slip_deg', 1],
    pos_x: ['pos_x', 1],
    pos_y: ['pos_y', 1],
    pos_z: ['pos_z', 1],
    vel_x: ['vel_x', 1],
    vel_y: ['vel_y', 1],
    vel_z: ['vel_z', 1],
    accel_x: ['accel_x', 1],
    accel_y: ['accel_y', 1],
    accel_z: ['accel_z', 1],
    yaw: ['yaw', 1],
    pitch: ['pitch', 1],
    roll: ['roll', 1],
    distance_m: ['distance_m', 1],
    lap: ['lap', 1],
    lap_time_s: ['lap_time_s', 1],
    progress: ['progress', 1],
    drift_score: ['drift_score', 1],
    race_kind: ['race_kind', 1],

    // --- a Blackbox take: the feed's own names ---
    time: ['time_s', 1],
    dt: ['dt_s', 1],
    carModel: ['car_model', 1],
    carKey: ['car_key', 1],
    speed: ['speed_mps', 1],
    speedFwd: ['speed_fwd', 1],
    distance: ['distance_m', 1],
    rpmIdle: ['rpm_idle', 1],
    rpmRedline: ['rpm_redline', 1],
    rpmMax: ['rpm_max', 1],
    manual: ['manual', 1],
    steerAngle: ['steer_deg', 180 / Math.PI],
    engineLoad: ['engine_load', 1],
    nitrousOn: ['nitrous_on', 1],
    turbo: ['turbo', 1],
    'pos.0': ['pos_x', 1],
    'pos.1': ['pos_y', 1],
    'pos.2': ['pos_z', 1],
    'vel.0': ['vel_x', 1],
    'vel.1': ['vel_y', 1],
    'vel.2': ['vel_z', 1],
    'accel.0': ['accel_x', 1],
    'accel.1': ['accel_y', 1],
    'accel.2': ['accel_z', 1],
    'angVel.0': ['ang_vel_x', 1],
    'angVel.1': ['ang_vel_y', 1],
    'angVel.2': ['ang_vel_z', 1],
    airborne: ['airborne', 1],
    slipAngle: ['slip_deg', 180 / Math.PI],
    'race.lastLap': ['lap_time_s', 1],
    'race.lap': ['lap', 1],
    'race.progress': ['progress', 1],
    'race.driftScore': ['drift_score', 1],
    'race.kind': ['race_kind', 1],
    'race.name': ['race_name', 1],
    'race.laps': ['race_laps', 1],
    'events.impacts': ['events_impacts', 1],
    'events.impactDv': ['events_impact_dv', 1],
    'events.impactSpeed': ['events_impact_speed', 1],
    'events.impactWith': ['events_impact_with', 1],
    'events.impactDir.0': ['events_impact_dir_x', 1],
    'events.impactDir.1': ['events_impact_dir_y', 1],
    'events.landings': ['events_landings', 1],
    'events.landingAir': ['events_landing_air', 1],
    'events.landingSpeed': ['events_landing_speed', 1],
    'events.resets': ['events_resets', 1],
    'events.repairs': ['events_repairs', 1],
    'events.nitrousStarts': ['events_nitrous_starts', 1],
    'events.shiftsUp': ['events_shifts_up', 1],
    'events.shiftsDown': ['events_shifts_down', 1],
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
  };

  // When a file carries both spellings of one value, the first one wins.
  const PREFER = { speed_mps: ['speed_mps', 'speed'] };

  // Written in this order, so a converted file reads like a site export.
  const ORDER = [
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
  ];

  const REQUIRED = ['time_s', 'speed_mps', 'pos_x', 'pos_y'];

  /** The first line of a `rig-telemetry` take: `{ trace, version, fields, carInfo? }`. */
  const JSONL_TRACE = 'rig-telemetry';

  /** One key in a JSONL sample and the canonical column it fills. */
  export interface JsonField {
    key: string;
    name: string;
    scale: number;
    /** when the sample key holds an array, which element to read */
    axis?: number;
  }

  // A `rig-telemetry` sample is flat snake_case, plus `pos` / `vel` / `accel`
  // arrays. Order matters where two keys feed one column: the first key present
  // wins, so the degree spelling beats the radian one and `speed` beats
  // `speed_kmh`.
  const JSONL_FIELDS: JsonField[] = [
    { key: 'time', name: 'time_s', scale: 1 },
    { key: 'dt', name: 'dt_s', scale: 1 },
    { key: 'frame', name: 'frame', scale: 1 },
    { key: 'speed', name: 'speed_mps', scale: 1 },
    { key: 'speed_kmh', name: 'speed_mps', scale: 1 / 3.6 },
    { key: 'rpm', name: 'rpm', scale: 1 },
    { key: 'rpm_idle', name: 'rpm_idle', scale: 1 },
    { key: 'rpm_redline', name: 'rpm_redline', scale: 1 },
    { key: 'rpm_max', name: 'rpm_max', scale: 1 },
    { key: 'gear', name: 'gear', scale: 1 },
    { key: 'throttle', name: 'throttle', scale: 1 },
    { key: 'brake', name: 'brake', scale: 1 },
    { key: 'handbrake', name: 'handbrake', scale: 1 },
    { key: 'clutch', name: 'clutch', scale: 1 },
    { key: 'steer', name: 'steer', scale: 1 },
    { key: 'steer_deg', name: 'steer_deg', scale: 1 },
    { key: 'steer_angle', name: 'steer_deg', scale: 180 / Math.PI },
    { key: 'boost', name: 'boost', scale: 1 },
    { key: 'nitrous', name: 'nitrous', scale: 1 },
    { key: 'nitrous_on', name: 'nitrous_on', scale: 1 },
    { key: 'turbo', name: 'turbo', scale: 1 },
    { key: 'engine_load', name: 'engine_load', scale: 1 },
    { key: 'manual', name: 'manual', scale: 1 },
    { key: 'speed_fwd', name: 'speed_fwd', scale: 1 },
    { key: 'slip_deg', name: 'slip_deg', scale: 1 },
    { key: 'slip_angle', name: 'slip_deg', scale: 180 / Math.PI },
    { key: 'pos', name: 'pos_x', scale: 1, axis: 0 },
    { key: 'pos', name: 'pos_y', scale: 1, axis: 1 },
    { key: 'pos', name: 'pos_z', scale: 1, axis: 2 },
    { key: 'vel', name: 'vel_x', scale: 1, axis: 0 },
    { key: 'vel', name: 'vel_y', scale: 1, axis: 1 },
    { key: 'vel', name: 'vel_z', scale: 1, axis: 2 },
    { key: 'accel', name: 'accel_x', scale: 1, axis: 0 },
    { key: 'accel', name: 'accel_y', scale: 1, axis: 1 },
    { key: 'accel', name: 'accel_z', scale: 1, axis: 2 },
    { key: 'ang_vel_x', name: 'ang_vel_x', scale: 1 },
    { key: 'ang_vel_y', name: 'ang_vel_y', scale: 1 },
    { key: 'ang_vel_z', name: 'ang_vel_z', scale: 1 },
    { key: 'airborne', name: 'airborne', scale: 1 },
    { key: 'yaw', name: 'yaw', scale: 1 },
    { key: 'pitch', name: 'pitch', scale: 1 },
    { key: 'roll', name: 'roll', scale: 1 },
    { key: 'distance', name: 'distance_m', scale: 1 },
    { key: 'lap', name: 'lap', scale: 1 },
    { key: 'lap_time', name: 'lap_time_s', scale: 1 },
    { key: 'race_progress', name: 'progress', scale: 1 },
    { key: 'drift_score', name: 'drift_score', scale: 1 },
    { key: 'race_kind', name: 'race_kind', scale: 1 },
    { key: 'car_model', name: 'car_model', scale: 1 },
    { key: 'car_key', name: 'car_key', scale: 1 },
    { key: 'race_name', name: 'race_name', scale: 1 },
    { key: 'race_laps', name: 'race_laps', scale: 1 },
    { key: 'race_reverse', name: 'race_reverse', scale: 1 },
    { key: 'events_impacts', name: 'events_impacts', scale: 1 },
    { key: 'events_impact_dv', name: 'events_impact_dv', scale: 1 },
    { key: 'events_impact_speed', name: 'events_impact_speed', scale: 1 },
    { key: 'events_impact_with', name: 'events_impact_with', scale: 1 },
    { key: 'events_impact_dir_x', name: 'events_impact_dir_x', scale: 1 },
    { key: 'events_impact_dir_y', name: 'events_impact_dir_y', scale: 1 },
    { key: 'events_landings', name: 'events_landings', scale: 1 },
    { key: 'events_landing_air', name: 'events_landing_air', scale: 1 },
    { key: 'events_landing_speed', name: 'events_landing_speed', scale: 1 },
    { key: 'events_resets', name: 'events_resets', scale: 1 },
    { key: 'events_repairs', name: 'events_repairs', scale: 1 },
    { key: 'events_nitrous_starts', name: 'events_nitrous_starts', scale: 1 },
    { key: 'events_shifts_up', name: 'events_shifts_up', scale: 1 },
    { key: 'events_shifts_down', name: 'events_shifts_down', scale: 1 },
    { key: 'wheel_slip_long_0', name: 'wheel_slip_long_0', scale: 1 },
    { key: 'wheel_slip_long_1', name: 'wheel_slip_long_1', scale: 1 },
    { key: 'wheel_slip_long_2', name: 'wheel_slip_long_2', scale: 1 },
    { key: 'wheel_slip_long_3', name: 'wheel_slip_long_3', scale: 1 },
    { key: 'wheel_slip_lat_0', name: 'wheel_slip_lat_0', scale: 1 },
    { key: 'wheel_slip_lat_1', name: 'wheel_slip_lat_1', scale: 1 },
    { key: 'wheel_slip_lat_2', name: 'wheel_slip_lat_2', scale: 1 },
    { key: 'wheel_slip_lat_3', name: 'wheel_slip_lat_3', scale: 1 },
    { key: 'wheel_susp_0', name: 'wheel_susp_0', scale: 1 },
    { key: 'wheel_susp_1', name: 'wheel_susp_1', scale: 1 },
    { key: 'wheel_susp_2', name: 'wheel_susp_2', scale: 1 },
    { key: 'wheel_susp_3', name: 'wheel_susp_3', scale: 1 },
    { key: 'wheel_surface_0', name: 'wheel_surface_0', scale: 1 },
    { key: 'wheel_surface_1', name: 'wheel_surface_1', scale: 1 },
    { key: 'wheel_surface_2', name: 'wheel_surface_2', scale: 1 },
    { key: 'wheel_surface_3', name: 'wheel_surface_3', scale: 1 },
  ];

  /** The JSON header of a `rig-telemetry` take, or null for any other file. */
  function jsonlHeader(text: string): any | null {
    const end = text.indexOf('\n');
    const line = (end < 0 ? text : text.slice(0, end)).replace(/\r$/, '').trim();
    if (!line.startsWith('{')) return null;
    try {
      const head = JSON.parse(line);
      return head && typeof head === 'object' && head.trace === JSONL_TRACE ? head : null;
    } catch {
      return null;
    }
  }

  /** True when the take is the site's JSONL export, not a CSV. */
  function isJsonl(text: string): boolean {
    return jsonlHeader(text) !== null;
  }

  /**
   * A file's header names read into canonical terms: which cell of a row holds
   * which canonical column, and what to multiply it by.
   *
   * This is the one place the two shapes are reconciled, so the reader in
   * parse.ts (which converts the cells it needs, straight from the file) and
   * toColumns (which writes a converted file for export) cannot disagree about
   * a column, a scale or which of two spellings wins.
   */
  function resolveColumns(head: string[]): ResolvedColumns {
    const index: Record<string, number> = {};
    head.forEach((name, at) => {
      index[name.trim()] = at;
    });

    const source: Record<string, string> = {};
    for (const name of Object.keys(SOURCE)) {
      if (index[name] === undefined) continue;
      const target = SOURCE[name][0];
      if (source[target] === undefined) source[target] = name;
    }
    for (const target of Object.keys(PREFER)) {
      for (const name of PREFER[target]) {
        if (index[name] !== undefined) {
          source[target] = name;
          break;
        }
      }
    }

    // ORDER first so a converted file reads like a site export, then the rest
    const names = ORDER.filter((target) => source[target] !== undefined);
    for (const target of Object.keys(source)) if (!names.includes(target)) names.push(target);
    const columns: Column[] = names.map((target) => ({
      name: target,
      index: index[source[target]],
      scale: SOURCE[source[target]][1],
    }));
    return { index, source, columns };
  }

  // Quote-aware split, so a name with a comma survives.
  function splitRow(line: string): string[] {
    const out: string[] = [];
    let cell = '';
    let quoted = false;
    for (let i = 0; i < line.length; i++) {
      const ch = line[i];
      if (quoted) {
        if (ch === '"' && line[i + 1] === '"') {
          cell += '"';
          i++;
        } else if (ch === '"') {
          quoted = false;
        } else {
          cell += ch;
        }
      } else if (ch === '"') {
        quoted = true;
      } else if (ch === ',') {
        out.push(cell);
        cell = '';
      } else {
        cell += ch;
      }
    }
    out.push(cell);
    return out;
  }

  const numberText = (value: number): string => {
    const rounded = Math.round(value * 1e6) / 1e6;
    return String(rounded === 0 ? 0 : rounded);
  };

  function readColumn(
    rows: string[][],
    index: Record<string, number>,
    source: string,
    scale: number,
  ): string[] {
    return rows.map((row) => {
      const text = (row[index[source]] ?? '').trim();
      if (text === '') return '';
      const value = Number(text);
      if (!Number.isFinite(value)) return text;
      return scale === 1 ? text : numberText(value * scale);
    });
  }

  function toColumns(text: string): string {
    const lines = String(text).split(/\r?\n/).filter((line) => line.trim() !== '');
    if (lines.length < 2) return '';

    const head = splitRow(lines[0]).map((name) => name.trim());
    const { index, source, columns: mapped } = resolveColumns(head);

    if (REQUIRED.some((target) => !source[target])) return '';

    const rows = lines.slice(1).map(splitRow);
    const values: Record<string, string[]> = {};
    for (const column of mapped) {
      values[column.name] = readColumn(rows, index, source[column.name], column.scale);
    }

    // The two columns a file may omit: both are rebuildable from what it has.
    if (!values.dt_s && values.time_s) {
      values.dt_s = values.time_s.map((text, i) => {
        if (i === 0) return '';
        const now = Number(text);
        const before = Number(values.time_s[i - 1]);
        return Number.isFinite(now) && Number.isFinite(before) ? numberText(now - before) : '';
      });
    }
    if (!values.distance_m && values.pos_x && values.pos_y) {
      let total = 0;
      values.distance_m = values.pos_x.map((text, i) => {
        if (i === 0) return '0';
        const step = Math.hypot(
          Number(values.pos_x[i]) - Number(values.pos_x[i - 1]),
          Number(values.pos_y[i]) - Number(values.pos_y[i - 1])
        );
        if (Number.isFinite(step) && step < 25) total += step;
        return numberText(total);
      });
    }

    const columns = mapped.map((column) => column.name).filter((target) => values[target]);
    for (const target of Object.keys(values)) {
      if (!columns.includes(target)) columns.push(target);
    }

    const out = [columns.join(',')];    for (let i = 0; i < rows.length; i++) {
      out.push(columns.map((target) => String(values[target][i] ?? '').replace(/,/g, ' ')).join(','));
    }
    return out.join('\r\n') + '\r\n';
  }

const toBlackbox = toColumns;
// What a converted file carries: the canonical columns, in export order. The
// reader keeps these and nothing else.
const CANONICAL_COLUMNS = ORDER;
export {
  toColumns,
  toBlackbox,
  resolveColumns,
  SOURCE,
  JSONL_FIELDS,
  jsonlHeader,
  isJsonl,
  CANONICAL_COLUMNS,
  REQUIRED as REQUIRED_COLUMNS,
};
