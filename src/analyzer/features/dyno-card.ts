// The Dyno card: the car and its tune as the game reported them, laid out like the
// game's own Dyno screens. This module works the readings out once; the card on Tuning
// (screens/dyno-card.ts), its picture (report/dyno-picture.ts) and its text
// (features/dyno-text.ts) only show them.
//
// The sliders read as on the game's Dyno: analysis/game-tuning.ts turns what the game
// reports into the values of that screen for the car and its parts. Recordings that lack the
// sliders or the parts show the values the driver typed in instead.
// See context/history/dyno-slider-findings.md.
import type { CarInfo, DynoSliders } from '../car-info';
import type { Run, RunColumns } from '../model';
import { MAX_TIER, PART_NAMES, SAME_RATIO, typedSetupRows, type TypedSetupRow } from '../analysis/tuning-catalog';
import { med } from '../format';
import { CarTuning, type SliderRule, shownValue } from '../analysis/game-tuning';
import { TunePlan } from '../analysis/tune-plan';
import type { GearData } from './gears';

export const DYNO_NOTE =
  'This recording does not say enough to show the slider settings (it needs the sliders and the parts, which BLACKBOX 5 records). You can type them in below, under Your own setup values.';
export { MAX_TIER };

/** One slider as the game's Dyno shows it. */
export interface SliderReading {
  text: string;
  /** the knob, 0 (left end) to 1 (right end); null when the game's range is not known */
  position: number | null;
  /** where the knob was before, when it moved */
  before: number | null;
  isMoved: boolean;
  /** the game's words at the ends of the slider */
  ends: [string, string];
}
export interface SliderRow {
  name: string;
  /** one reading, or front and rear */
  readings: (SliderReading | null)[];
  tip?: string;
}
/** The game's ECU or turbo screen: torque (N·m) for each thousand revs. */
export interface TorqueScreen {
  name: string;
  /** the scale's end */
  top: number;
  columns: { value: number; least: number; most: number; before: number | null }[];
}
export interface EngineCurve {
  points: { rpm: number; torque: number; power: number }[];
  /** newton metres and kilowatts */
  peakTorque: { rpm: number; value: number };
  peakPower: { rpm: number; value: number };
}
export interface GearTile {
  ratio: number;
  /** m/s at the red line, when the recording shows the speed per rpm */
  topSpeed: number | null;
  isMoved: boolean;
}
export interface PartReading {
  name: string;
  tier: number;
  isUnique: boolean;
  before: number | null;
}
export interface DynoCard {
  /** [name, value, what it means] */
  specs: [string, string, string][];
  revLimit: number;
  /** 0 when the recording does not say */
  redLine: number;
  curve: EngineCurve | null;
  gears: GearTile[];
  /** the revs the gears' top speeds are counted at */
  gearRevs: number;
  finalDrive: string;
  isFinalDriveMoved: boolean;
  suspension: SliderRow[];
  tires: SliderRow[];
  /** ECU and turbo, when they can be tuned */
  torqueScreens: TorqueScreen[];
  parts: PartReading[];
  /** the Dyno slot: shown, not part of the tune */
  labels: string;
  /** the game reported slider settings that cannot be shown and are not typed in: the card says why */
  isIncomplete: boolean;
  /** compared with a recording made before */
  isCompared: boolean;
}

const WATTS_PER_HP = 745.7;
const HP_PER_KW = 1000 / WATTS_PER_HP;
const RPM_TO_RAD_S = (2 * Math.PI) / 60;
/** The rows of the game's Suspension, Tires & Brakes and Aerodynamics screens, by the names in SETUP. */
type SetupRow = TypedSetupRow;
const SUSPENSION_ROWS: SetupRow[] = typedSetupRows('suspension');
const TIRE_ROWS: SetupRow[] = typedSetupRows('tires');

export const horsepower = (kilowatts: number): number => Math.round(kilowatts * HP_PER_KW);

/** The full thousands of revs up to the limiter: the game's ECU and turbo screens have a column for each. */
export const thousandsOfRevs = (revLimit: number): number[] =>
  Array.from({ length: Math.floor(revLimit / 1000) }, (_, i) => (i + 1) * 1000);

/**
 * The tune's brake balance: the front axle's share of the game's brake torque while braking
 * without the handbrake; null without the data.
 */
export function frontBrakeShare(parts: { c: RunColumns; n: number }[]): number | null {
  let front = 0;
  let rear = 0;
  for (const { c, n } of parts) {
    const torque = [0, 1, 2, 3].map((wheel) => c['wheel_brake_torque_' + wheel]);
    if (!torque[0] || !torque[2]) continue;
    for (let i = 0; i < n; i++) {
      if ((c.handbrake?.[i] ?? 0) > 0.05) continue;
      const [fl, fr, rl, rr] = torque.map((column) => Number(column?.[i]) || 0);
      if (fl + fr + rl + rr <= 0.2) continue;
      front += fl + fr;
      rear += rl + rr;
    }
  }
  return front + rear > 0 ? front / (front + rear) : null;
}

export type DynoCardContext = {
  gearData: (runs: Run[]) => GearData;
  /** speed in the unit in use, with its name */
  speedText: (metresPerSecond: number) => string;
  /** the recording's timed laps, so the brake split matches the table on Tires and brakes */
  lapsOf: (run: Run) => { c: RunColumns; n: number }[];
};

function specsOf(info: CarInfo, speedText: DynoCardContext['speedText'], curve: EngineCurve | null, front: number | null): DynoCard['specs'] {
  const power = info.power ? Math.round(info.power / WATTS_PER_HP) : curve ? horsepower(curve.peakPower.value) : 0;
  const drive = info.drivetrain === 'AWD' && info.rear_share !== null
    ? 'AWD · ' + Math.round(100 * info.rear_share) + '% rear'
    : info.drivetrain;
  const specs: DynoCard['specs'] = [];
  if (power) specs.push(['Power', power + ' hp', 'peak power from the engine curve (with turbo, without nitrous)']);
  if (info.mass) specs.push(['Weight', Math.round(info.mass) + ' kg', 'including weight-reduction parts']);
  if (drive) specs.push(['Drive', drive, 'which wheels the engine drives']);
  if (info.top_speed) specs.push(['Top speed', speedText(info.top_speed), "the game's own figure for this car and tune"]);
  if (info.boost_max)
    specs.push(['Turbo', 'fitted', 'the game reports a peak boost of ' + info.boost_max.toFixed(2) + ' on its own 0 to 1 scale']);
  if (info.nitrous_max) specs.push(['Nitrous', 'fitted', '']);
  if (front !== null)
    specs.push(['Brake balance', Math.round(100 * front) + '% front · ' + Math.round(100 * (1 - front)) + '% rear', 'how the tune splits the braking between the axles']);
  return specs;
}

function labelsText(info: CarInfo): string {
  return info.dyno_setup ? 'Dyno slot: ' + info.dyno_setup + (info.dyno_custom ? ', custom' : '') : '';
}

function curveOf(info: CarInfo): EngineCurve | null {
  const { curve_rpm: revs, curve_torque: torque } = info;
  if (revs.length < 3 || torque.length !== revs.length || !torque.some((value) => value > 0)) return null;
  const points = revs.map((rpm, i) => ({ rpm, torque: torque[i], power: (torque[i] * rpm * RPM_TO_RAD_S) / 1000 }));
  const peak = (key: 'torque' | 'power') => {
    const top = points.reduce((a, b) => (b[key] > a[key] ? b : a));
    return { rpm: top.rpm, value: top[key] };
  };
  return { points, peakTorque: peak('torque'), peakPower: peak('power') };
}

/** A recording's sliders with what they mean on its car. */
interface Tuned {
  tuning: CarTuning;
  sliders: DynoSliders;
}
function tunedOf(run: Run): Tuned | null {
  const tuning = CarTuning.of(run.car, run.info);
  const sliders = run.info?.sliders;
  return tuning && sliders ? { tuning, sliders } : null;
}

/** A typed value as a number; a decimal comma counts as a point. */
function numberIn(text: string): number | null {
  const value = Number(text.trim().replace(',', '.').replace('−', '-'));
  return text.trim() && Number.isFinite(value) ? value : null;
}

/** One row of the game's Dyno from the values typed in; none when nothing is. */
function typedRow(row: SetupRow, now: Run['setup'], was: Run['setup']): SliderRow[] {
  const place = (text: string): number | null => {
    const value = numberIn(text);
    return row.most === undefined || value === null || value < 0 || value > row.most ? null : value / row.most;
  };
  const readings = row.keys.map((key): SliderReading | null => {
    const text = now[key]?.trim();
    if (!text) return null;
    const old = was[key]?.trim();
    const isMoved = Boolean(old) && old !== text && (numberIn(text) === null || numberIn(old as string) !== numberIn(text));
    return { text, position: place(text), before: isMoved ? place(old as string) : null, isMoved, ends: row.ends };
  });
  return readings.some(Boolean) ? [{ name: row.name, readings }] : [];
}

const BRAKE_BIAS_TIP =
  "The game's labels are the wrong way round: moving this slider toward Front puts more of the braking on the rear wheels. Brake balance above says what the car really does.";
/** half the length of a slider that runs from minus to plus this */
const BIAS_REACH = 1;

/** One end of a slider moved less than this shows the same number in the game. */
const SAME_VALUE = 0.005;

/** A row of the game's Dyno from what the recording says; none when it does not say. */
function recordedRow(row: SetupRow, now: Tuned, was: Tuned | null): SliderRow[] {
  const readings = row.sliders.map(({ key, part }): SliderReading | null => {
    const read = (tuned: Tuned | null): { rule: SliderRule; value: number } | null => {
      const rule = tuned?.tuning.slider(key, part);
      const slider = tuned?.sliders[key];
      return rule && typeof slider === 'number' ? { rule, value: shownValue(rule, slider) } : null;
    };
    const reading = read(now);
    if (!reading) return null;
    const { rule, value } = reading;
    const old = read(was)?.value ?? null;
    const place = (shown: number): number => {
      if (row.most !== undefined) return shown / row.most;
      if (key === 'brake_bias') return (shown + BIAS_REACH) / (2 * BIAS_REACH);
      return rule.most > rule.least ? (shown - rule.least) / (rule.most - rule.least) : 0.5;
    };
    const isMoved = old !== null && Math.abs(old - value) >= SAME_VALUE;
    return { text: value.toFixed(2), position: place(value), before: isMoved ? place(old) : null, isMoved, ends: row.ends };
  });
  if (!readings.some(Boolean)) return [];
  return [{ name: row.name, readings, ...(row.sliders[0].key === 'brake_bias' ? { tip: BRAKE_BIAS_TIP } : {}) }];
}

/** The nitrous screen's one slider: long and weak, or short and strong. */
function nitrousRow(now: Tuned, was: Tuned | null): SliderRow[] {
  const read = (tuned: Tuned | null) => {
    const duration = tuned?.tuning.slider('nos_duration', 'nitrous');
    const slider = tuned?.sliders.nos_duration;
    return duration && typeof slider === 'number' ? { rule: duration, value: shownValue(duration, slider) } : null;
  };
  const reading = read(now);
  if (!reading) return [];
  const { rule, value } = reading;
  const old = read(was)?.value ?? null;
  const place = (seconds: number): number => (rule.most > rule.least ? (seconds - rule.least) / (rule.most - rule.least) : 0.5);
  const isMoved = old !== null && Math.abs(old - value) >= SAME_VALUE;
  return [{
    name: 'Nitrous',
    readings: [{ text: value.toFixed(1) + ' s', position: place(value), before: isMoved ? place(old) : null, isMoved, ends: ['power', 'duration'] }],
  }];
}

/** The scale of a torque screen ends at a full fifty above its highest column. */
export const TORQUE_STEP = 50;

function torqueScreens(now: Tuned, was: Tuned | null): TorqueScreen[] {
  return (['ecu', 'turbo'] as const).flatMap((slider): TorqueScreen[] => {
    const rules = now.tuning[slider]();
    const notches = now.sliders[slider];
    if (!rules || !Array.isArray(notches)) return [];
    const oldRules = was?.tuning[slider]();
    const oldNotches = was?.sliders[slider];
    const columns = rules.map((rule, i) => {
      const value = shownValue(rule, notches[i] ?? 0);
      const old = oldRules && Array.isArray(oldNotches) ? shownValue(oldRules[i], oldNotches[i] ?? 0) : null;
      return { value, least: rule.least, most: rule.most, before: old !== null && Math.abs(old - value) >= 0.5 ? old : null };
    });
    const top = Math.ceil(Math.max(...columns.map((column) => column.most)) / TORQUE_STEP) * TORQUE_STEP;
    return [{ name: slider === 'ecu' ? 'ECU' : 'Turbo', top, columns }];
  });
}

/** Each gear's top speed (m/s): the speed per rpm this recording shows, at `revs`. */
function gearTopSpeeds(run: Run, ratios: number[], revs: number, gearData: DynoCardContext['gearData']): (number | null)[] {
  const { k: rpmPerSpeed } = gearData([run]);
  // rpm per m/s divided by the ratio is the same for every gear; first gear slips at launches,
  // so it only counts when no other gear has enough data
  const constants = (firstGear: boolean): number[] =>
    Object.entries(rpmPerSpeed).flatMap(([gear, value]) => {
      const ratio = ratios[Number(gear) - 1];
      return (Number(gear) === 1) === firstGear && ratio > 0 && value > 0 ? [value / ratio] : [];
    });
  const constant = med(constants(false)) ?? med(constants(true));
  return ratios.map((ratio) => (constant && revs && ratio > 0 ? revs / (constant * ratio) : null));
}

const sameRatios = (a: number[], b: number[]): boolean =>
  a.length === b.length && a.every((value, i) => Math.abs(value - b[i]) <= SAME_RATIO);

const finalDriveText = (ratios: number[]): string => {
  if (!ratios.length) return '';
  const isOne = ratios.length < 2 || Math.abs(ratios[0] - ratios[1]) < SAME_RATIO;
  return isOne ? ratios[0].toFixed(2) : 'front ' + ratios[0].toFixed(2) + ' · rear ' + ratios[1].toFixed(2);
};

/** The card of a recording, compared with the one before it; null without any car data. */
export function buildDynoCard(run: Run, before: Run | null, context: DynoCardContext): DynoCard | null {
  const { info } = run;
  if (!info) return null;
  const old = before?.info ?? null;
  const curve = curveOf(info);
  const revLimit = run.c.rpm_max?.[0] || info.curve_rpm[info.curve_rpm.length - 1] || 0;
  const redLine = run.c.rpm_redline?.[0] || 0;
  // the game's Gear Ratios screen counts each gear's top speed at the red line
  const gearRevs = redLine && redLine < revLimit ? redLine : revLimit;
  const ratios = info.gear_ratios.slice(0, info.gears || undefined);
  // a car from a save was not driven: its speeds and brakes are worked out
  const planned = info.fitted ? TunePlan.of(run.car, info, redLine)?.outcome() : undefined;
  const speeds = info.fitted ? ratios.map((_, gear) => planned?.gearSpeeds[gear] ?? null) : gearTopSpeeds(run, ratios, gearRevs, context.gearData);
  const front = info.fitted ? (planned?.frontBrakes ?? null) : frontBrakeShare(context.lapsOf(run));
  const specs = specsOf(info, context.speedText, curve, front);
  const now = tunedOf(run);
  const was = before && tunedOf(before);
  const rowsOf = (rows: SetupRow[]): SliderRow[] =>
    rows.flatMap((row) => {
      const recorded = now ? recordedRow(row, now, was) : [];
      return recorded.length ? recorded : typedRow(row, run.setup, before?.setup ?? {});
    });
  const suspension = rowsOf(SUSPENSION_ROWS);
  const tires = [...rowsOf(TIRE_ROWS), ...(now ? nitrousRow(now, was) : [])];
  const isTyped = [...SUSPENSION_ROWS, ...TIRE_ROWS].every((row) => row.keys.every((key) => run.setup[key]?.trim()));
  const parts = PART_NAMES.flatMap(([part, name]): PartReading[] => {
    const tier = info.upgrades?.tiers[part];
    if (tier === undefined) return [];
    const was = old?.upgrades?.tiers[part];
    return [{ name, tier, isUnique: Boolean(info.upgrades?.uniques.includes(part)), before: was === undefined || was === tier ? null : was }];
  });
  if (!specs.length && !curve && !suspension.length && !tires.length && !parts.length && !info.dyno_setup) return null;
  return {
    specs,
    revLimit,
    redLine,
    curve,
    gears: ratios.map((ratio, gear) => ({
      ratio,
      topSpeed: speeds[gear],
      isMoved: old?.gear_ratios[gear] !== undefined && Math.abs(old.gear_ratios[gear] - ratio) > SAME_RATIO,
    })),
    gearRevs,
    finalDrive: finalDriveText(info.final_drive),
    isFinalDriveMoved: Boolean(old?.final_drive.length) && !sameRatios(old?.final_drive ?? [], info.final_drive),
    suspension,
    tires,
    torqueScreens: now ? torqueScreens(now, was) : [],
    parts,
    labels: labelsText(info),
    isIncomplete: Boolean(info.sliders) && !now && !isTyped,
    isCompared: Boolean(old),
  };
}
