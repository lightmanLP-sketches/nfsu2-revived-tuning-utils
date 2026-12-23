// ============================================================================
// OPTIONAL CAR DATA — separate block
// ============================================================================
//
// The recorder writes `info.*` as complete snapshots on the take's first row
// and whenever the car or tune changes, from the game's car-info message.
// Unlike the car feed itself, this block is **optional**:
//
//   * `info.recordedAt` (and `info.bestLap` when an extra fact was supplied) is
//     take metadata written by the recorder; it is not a game field and is
//     read separately (`takeRecordedAt`, `takeBestLap`).
//   * car facts (`info.drivetrain`, ...) exist only when the recorder has a
//     car-info message whose carKey matches the recorded car. Old/site takes
//     have none: `takeCarInfos` returns an empty list and the analyzer must degrade
//     gracefully (no engine curve, measured gearing fallback, unknown tunes).
//   * `info.dyno.setup` / `info.dyno.custom` is a tune label: recorded and
//     shown, never counted as a tune change. Cosmetic `info.stance.*`,
//     `info.rating` and `info.name` are not recorded; the first two are read
//     from older takes that have them and shown as labels.
//
// Canonical names follow the site's `suggested` snake_case style (coverage
// table). Feed column -> analyzer field:
//   info.drivetrain       -> drivetrain
//   info.rearShare        -> rear_share
//   info.mass             -> mass
//   info.power            -> power
//   info.topSpeed         -> top_speed
//   info.gears            -> gears
//   info.gearRatios.*     -> gear_ratios[]
//   info.reverseRatio     -> reverse_ratio
//   info.finalDrive.*     -> final_drive[]
//   info.curve.rpm.*      -> curve_rpm[]
//   info.curve.torque.*   -> curve_torque[]
//   info.nitrousMax       -> nitrous_max
//   info.boostMax         -> boost_max
//   info.dyno.setup       -> dyno_setup (label, not a tune fact)
//   info.dyno.custom      -> dyno_custom (label, not a tune fact)
//   info.dyno.sliders.*   -> sliders (raw game values; they tell tunes apart)
//   info.upgrades.*       -> upgrades (parts fitted, tier 0 to 3)
//   info.driver           -> Run.driver (take metadata: your name in the race)
//   info.recordedAt       -> recorded_at (take metadata, always possible)
//   Car facts are optional: one full snapshot row at the start of the take and
//   at each car/tune change (blank/`~` never count as a fact).
//   `takeCarInfos` returns all snapshots by row; `infoAt` selects the state
//   active at a sample.
//   info.bestLap          -> best_lap (optional extra metadata)
// ============================================================================

import { isInfoColumn } from './feed-columns';
import type { CellValue, Run, RunColumns } from './model';
import { type Stance, stanceAtRow } from './stance';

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
  /** labels only older takes carry: the lobby rating, and the car's stance */
  rating: number | null;
  stance: Stance | null;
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
  const x = c['recorded_at']?.[0] ?? c['info.recordedAt']?.[0];
  return x === '' || x == null ? null : String(x);
}

/** Optional extra fact supplied by the recorder (best lap of the take), if present. */
export function takeBestLap(c: RunColumns): string | null {
  const x = c['best_lap']?.[0] ?? c['info.bestLap']?.[0];
  return x === '' || x == null ? null : String(x);
}

/** Your name as the game had it in the race, when the recorder heard it. */
export function takeDriver(c: RunColumns): string {
  return String(c['info.driver']?.[0] ?? '').trim();
}

/** One complete car-fact snapshot written on a CSV row (0-based sample index). */
export interface CarInfoSnapshot {
  at: number;
  info: CarInfo;
}

const SLIDERS = 'info.dyno.sliders.';
const UPGRADES = 'info.upgrades.';
const UNIQUE_PARTS = 'uniques.';
/** facts that say nothing about the car's tune: alone they are no car data */
const LABELS_ONLY = new Set(['rating', 'stance']);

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
    const [slider, index] = name.split('.');
    if (index === undefined) sliders[slider] = value;
    else {
      const list = (sliders[slider] as number[] | undefined) ?? [];
      list[Number(index)] = value;
      sliders[slider] = list;
    }
  }
  return Object.keys(sliders).length ? sliders : null;
}

function upgradesAtRow(c: RunColumns, row: number): Upgrades | null {
  const tiers = Object.fromEntries(
    numbersUnder(c, UPGRADES, row).filter(([name]) => !name.includes('.') && !name.startsWith('unique')),
  );
  if (!Object.keys(tiers).length) return null;
  const uniques = Object.keys(c)
    .filter((column) => column.startsWith(UPGRADES + UNIQUE_PARTS))
    .map((column) => c[column][row])
    .filter((part): part is string => typeof part === 'string' && part !== '');
  return { tiers, uniques };
}

function infoAtRow(c: RunColumns, row: number): CarInfo {
  const legacy: Record<string, string> = {
    rear_share: 'rearShare',
    top_speed: 'topSpeed',
    gear_ratios: 'gearRatios',
    reverse_ratio: 'reverseRatio',
    final_drive: 'finalDrive',
    nitrous_max: 'nitrousMax',
    boost_max: 'boostMax',
  };
  const raw = (key: string): CellValue | undefined => {
    let x = c['info.' + key]?.[row];
    if (x === '' || x == null) {
      const dot = key.indexOf('.');
      const head = dot < 0 ? key : key.slice(0, dot);
      const oldHead = legacy[head];
      if (oldHead) {
        const oldKey = dot < 0 ? oldHead : oldHead + key.slice(dot);
        x = c['info.' + oldKey]?.[row];
      }
    }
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
    const first = raw(prefix + 0);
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
    rating: v('rating'),
    stance: stanceAtRow(c, row),
  };
}

/**
 * Read every optional car-info snapshot and remove all `info.*` columns from
 * `c`. A snapshot is written as a complete block on the take's first row and
 * again on each row where the car or tune changes; other rows are blank.
 * Returns `[]` when the take carries no usable car fact. Call `takeRecordedAt`
 * / `takeBestLap` first, because this removes all `info.*` columns.
 */
export function takeCarInfos(c: RunColumns): CarInfoSnapshot[] {
  const cols = Object.keys(c).filter(isInfoColumn);
  let rows = 0;
  for (const key of cols) rows = Math.max(rows, c[key]?.length || 0);
  const out: CarInfoSnapshot[] = [];
  for (let row = 0; row < rows; row++) {
    const info = infoAtRow(c, row);
    const present =
      Object.entries(info).some(([name, value]) => !LABELS_ONLY.has(name) && (Array.isArray(value) ? value.length > 0 : value != null));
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
