// ============================================================================
// OPTIONAL CAR DATA — separate block
// ============================================================================
//
// The recorder writes `info_*` as complete snapshots on the take's first row
// and whenever the car or tune changes, from the game's car-info message.
// Unlike the car feed itself, this block is **optional**:
//
//   * `recorded_at` (and `best_lap` when an extra fact was supplied) is
//     take metadata written by the recorder; it is not a game field and is
//     read separately (`takeRecordedAt`, `takeBestLap`).
//   * car facts (`info_drivetrain`, ...) exist only when the recorder has a
//     car-info message whose carKey matches the recorded car. Old/site takes
//     have none: `takeCarInfos` returns an empty list and the analyzer must degrade
//     gracefully (no engine curve, measured gearing fallback, unknown tunes).
//   * `info_dyno_setup` / `info_dyno_custom` is a tune label: recorded and
//     shown, never counted as a tune change. Cosmetic `info_rating`,
//     `info_stance_*` and `info_name` are not recorded and not used.
//
// Canonical names follow the site's `suggested` snake_case style (coverage
// table). Feed column -> analyzer field:
//   info_drivetrain       -> drivetrain
//   info_rear_share        -> rear_share
//   info_mass             -> mass
//   info_power            -> power
//   info_top_speed         -> top_speed
//   info_gears            -> gears
//   info_gear_ratios_*     -> gear_ratios[]
//   info_reverse_ratio     -> reverse_ratio
//   info_final_drive_*     -> final_drive[]
//   info_curve_rpm_*      -> curve_rpm[]
//   info_curve_torque_*   -> curve_torque[]
//   info_nitrous_max       -> nitrous_max
//   info_boost_max         -> boost_max
//   info_dyno_setup       -> dyno_setup (label, not a tune fact)
//   info_dyno_custom      -> dyno_custom (label, not a tune fact)
//   info_dyno_sliders_*   -> sliders (raw game values; they tell tunes apart)
//   info_upgrades_*       -> upgrades (parts fitted, tier 0 to 3)
//   info_driver           -> Run.driver (take metadata: your name in the race)
//   recorded_at       -> recorded_at (take metadata, always possible)
//   Car facts are optional: one full snapshot row at the start of the take and
//   at each car/tune change (blank/`~` never count as a fact).
//   `takeCarInfos` returns all snapshots by row; `infoAt` selects the state
//   active at a sample.
//   best_lap          -> best_lap (optional extra metadata)
// ============================================================================

import { isInfoColumn } from './feed-columns';
import { infoColumnName } from '@nfsu2/common/telemetry/compat/format/blackbox/InfoColumns';
import type { FittedParts } from './analysis/game-parts';
import type { CellValue, Run, RunColumns } from './model';

export interface CarInfo {
  drivetrain: string | null;
  rear_share: number | null;
  mass: number | null;
  power: number | null;
  top_speed: number | null;
  gears: number | null;
  gear_ratios: number[];
  reverse_ratio: number | null;
  final_drive: number[];
  curve_rpm: number[];
  curve_torque: number[];
  nitrous_max: number | null;
  boost_max: number | null;
  dyno_setup: string | null;
  dyno_custom: boolean | null;
  /** Dyno sliders as the game reports them, -1 to 1; null when the take has none */
  sliders: DynoSliders | null;
  /** parts fitted, tier 0 to 3 per part; null when the take has none */
  upgrades: Upgrades | null;
  /** the parts one by one: only a car from a save has them */
  fitted?: FittedParts;
}

/** One slider, or one per gear / rpm notch. */
export type DynoSliders = Record<string, number | number[]>;
export interface Upgrades {
  tiers: Record<string, number>;
  /** parts with a Unique upgrade */
  uniques: string[];
}

/** Take metadata: wall-clock start written by the recorder (ISO), never a game field. */
export function takeRecordedAt(c: RunColumns): string | null {
  const x = c['recorded_at']?.[0];
  return x === '' || x == null ? null : String(x);
}

/** Optional extra fact supplied by the recorder (best lap of the take), if present. */
export function takeBestLap(c: RunColumns): string | null {
  const x = c['best_lap']?.[0];
  return x === '' || x == null ? null : String(x);
}

/** Your name as the game had it in the race, when the recorder heard it. */
export function takeDriver(c: RunColumns): string {
  return String(c['info_driver']?.[0] ?? '').trim();
}

/** One complete car-fact snapshot written on a CSV row (0-based sample index). */
export interface CarInfoSnapshot {
  at: number;
  info: CarInfo;
}

const SLIDERS = 'info_dyno_sliders_';
const UPGRADES = 'info_upgrades_';
const UNIQUE_PARTS = 'uniques_';
/** The numeric cells under a column prefix at one row, as [name after the prefix, value]. */
function numbersUnder(c: RunColumns, prefix: string, row: number): [string, number][] {
  const cells: [string, number][] = [];
  for (const column of Object.keys(c)) {
    if (!column.startsWith(prefix)) continue;
    const cell = c[column][row];
    if (typeof cell === 'number') cells.push([column.slice(prefix.length), cell]);
  }
  return cells;
}

function slidersAtRow(c: RunColumns, row: number): DynoSliders | null {
  const sliders: DynoSliders = {};
  for (const [name, value] of numbersUnder(c, SLIDERS, row)) {
    const split = name.lastIndexOf('_');
    const index = split > 0 && /^\d+$/.test(name.slice(split + 1)) ? name.slice(split + 1) : null;
    if (index === null) sliders[name] = value;
    else {
      const slider = name.slice(0, split);
      const list = (sliders[slider] as number[] | undefined) ?? [];
      list[Number(index)] = value;
      sliders[slider] = list;
    }
  }
  return Object.keys(sliders).length ? sliders : null;
}

function upgradesAtRow(c: RunColumns, row: number): Upgrades | null {
  const tiers = Object.fromEntries(
    numbersUnder(c, UPGRADES, row).filter(([name]) => !name.includes('_') && !name.startsWith('unique')),
  );
  if (!Object.keys(tiers).length) return null;
  const uniques = Object.keys(c)
    .filter((column) => column.startsWith(UPGRADES + UNIQUE_PARTS))
    .map((column) => c[column][row])
    .filter((part): part is string => typeof part === 'string' && part !== '');
  return { tiers, uniques };
}

function infoAtRow(c: RunColumns, row: number): CarInfo {
  const raw = (key: string): CellValue | undefined => {
    const x = c[infoColumnName(key)]?.[row];
    return x === '' || x == null || x === '~' ? null : x;
  };
  const v = (key: string): number | null => {
    const x = raw(key);
    return x == null ? null : Number(x);
  };
  const bool = (key: string): boolean | null => {
    const x = raw(key);
    if (x == null) return null;
    const s = String(x).toLowerCase();
    return s === 'true' || s === '1';
  };
  const arr = (prefix: string): number[] => {
    const first = raw(prefix + '0');
    if (first == null) return [];
    const out: number[] = [];
    for (let i = 0; ; i++) {
      const x = raw(prefix + i);
      if (x == null) break;
      out.push(Number(x));
    }
    return out;
  };
  return {
    drivetrain: raw('drivetrain') == null ? null : String(raw('drivetrain')),
    rear_share: v('rear_share'),
    mass: v('mass'),
    power: v('power'),
    top_speed: v('top_speed'),
    gears: v('gears'),
    gear_ratios: arr('gear_ratios.'),
    reverse_ratio: v('reverse_ratio'),
    final_drive: arr('final_drive.'),
    curve_rpm: arr('curve.rpm.'),
    curve_torque: arr('curve.torque.'),
    nitrous_max: v('nitrous_max'),
    boost_max: v('boost_max'),
    dyno_setup: raw('dyno.setup') == null ? null : String(raw('dyno.setup')),
    dyno_custom: bool('dyno.custom'),
    sliders: slidersAtRow(c, row),
    upgrades: upgradesAtRow(c, row),
  };
}

/**
 * Read every optional car-info snapshot and remove all `info_*` columns from
 * `c`. A snapshot is written as a complete block on the take's first row and
 * again on each row where the car or tune changes; other rows are blank.
 * Returns `[]` when the take carries no usable car fact. Call `takeRecordedAt`
 * / `takeBestLap` first, because this removes all `info_*` columns.
 */
export function takeCarInfos(c: RunColumns, knownRows?: number[]): CarInfoSnapshot[] {
  const cols = Object.keys(c).filter(isInfoColumn);
  let rows = 0;
  for (const key of cols) rows = Math.max(rows, c[key]?.length || 0);
  const candidates = new Set<number>();
  if (knownRows) {
    for (const row of knownRows) if (row >= 0 && row < rows) candidates.add(row);
  } else {
    // Sparse car facts: only inspect rows that actually carry an info_* value.
    for (const key of cols) {
      const column = c[key];
      if (!column) continue;
      for (let row = 0; row < column.length; row++) {
        const cell = column[row];
        if (cell !== '' && cell != null && cell !== '~') candidates.add(row);
      }
    }
  }
  const out: CarInfoSnapshot[] = [];
  for (const row of [...candidates].sort((a, b) => a - b)) {
    const info = infoAtRow(c, row);
    const present =
      Object.values(info).some((value) => (Array.isArray(value) ? value.length > 0 : value != null));
    if (present) out.push({ at: row, info });
  }
  for (const key of cols) delete c[key];
  return out;
}

/** The car-info state active at absolute sample `row` of a run. */
export function infoAt(run: Run | null | undefined, row: number): CarInfo | null {
  const snaps: CarInfoSnapshot[] | undefined = run?.info_snapshots;
  if (!snaps?.length) return run?.info ?? null;
  let out = snaps[0].info;
  for (const snap of snaps) {
    if (snap.at <= row) out = snap.info;
    else break;
  }
  return out;
}
