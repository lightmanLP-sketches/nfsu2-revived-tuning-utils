// The Dyno card: the car and its tune as the game reported them, laid out like the
// game's own Dyno screens. This module works the readings out once; the card on Tuning
// (screens/dyno-card.ts), its picture (report/dyno-picture.ts) and its text
// (features/dyno-text.ts) only show them.
//
// Only what is certain is shown. The game reports its sliders (springs, tire grip, ECU and
// so on) on a scale that does not match its own Dyno screen, so those numbers are never
// shown; the values the driver typed in from that screen are, at the place they have there.
// See context/history/dyno-slider-findings.md.
import type { CarInfo } from '../car-info';
import type { Run, RunColumns } from '../model';
import { PART_NAMES } from '../analysis/tuning';
import { med } from '../format';
import type { GearData } from './gears';

export const DYNO_NOTE =
  'Slider settings are here only when you type them in below (Your own setup values): the game reports them on a scale that does not match its Dyno screen. What the ECU and turbo do is in the torque curve.';
export const NOTCHES = 9;
export const MAX_TIER = 3;

/** One slider as the game's Dyno shows it, typed in by the driver. */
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
  parts: PartReading[];
  /** the Dyno slot: shown, not part of the tune */
  labels: string;
  /** the game reported slider settings that are not typed in, so the card says why they are missing */
  isIncomplete: boolean;
  /** compared with a recording made before */
  isCompared: boolean;
}

const WATTS_PER_HP = 745.7;
const HP_PER_KW = 1000 / WATTS_PER_HP;
const SAME_RATIO = 1e-3;
const RPM_TO_RAD_S = (2 * Math.PI) / 60;
/** The rows of the game's Suspension, Tires & Brakes and Aerodynamics screens, by the names in SETUP. */
interface SetupRow {
  name: string;
  keys: string[];
  ends: [string, string];
  /** the game's slider runs from 0 to this; without it only the number is shown */
  most?: number;
}
const GAME_SCALE = 10;
const SUSPENSION_ROWS: SetupRow[] = [
  { name: 'Lowering, cm', keys: ['Front lowering', 'Rear lowering'], ends: ['low', 'high'] },
  { name: 'Springs', keys: ['Front spring', 'Rear spring'], ends: ['soft', 'hard'], most: GAME_SCALE },
  { name: 'Shocks', keys: ['Front shock', 'Rear shock'], ends: ['soft', 'hard'], most: GAME_SCALE },
  { name: 'Sway bar', keys: ['Front sway', 'Rear sway'], ends: ['soft', 'hard'], most: GAME_SCALE },
  { name: 'Steering ratio', keys: ['Steering ratio'], ends: ['less', 'more'] },
];
const TIRE_ROWS: SetupRow[] = [
  { name: 'Tire grip', keys: ['Front tire grip', 'Rear tire grip'], ends: ['weak', 'strong'], most: GAME_SCALE },
  { name: 'Brake bias', keys: ['Brake bias'], ends: ['rear', 'front'] },
  { name: 'Downforce', keys: ['Front downforce', 'Rear downforce'], ends: ['weak', 'strong'], most: GAME_SCALE },
];

export const horsepower = (kilowatts: number): number => Math.round(kilowatts * HP_PER_KW);

/** "0–1", "1–2" …: the nine rev ranges the game's engine screens are drawn in, in thousands. */
export function notchRange(notch: number, revLimit: number): string {
  const thousands = (rpm: number): string => {
    const value = rpm / 1000;
    return Math.abs(value - Math.round(value)) < 0.05 ? String(Math.round(value)) : value.toFixed(1);
  };
  return thousands((notch * revLimit) / NOTCHES) + '–' + thousands(((notch + 1) * revLimit) / NOTCHES);
}

/** The share of the game's reported brake torque on the front axle while braking without the handbrake; null without the data. */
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
    specs.push(['Brake torque', Math.round(100 * front) + '% front · ' + Math.round(100 * (1 - front)) + '% rear', "share of the game's reported brake torque while you braked"]);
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
  const speeds = gearTopSpeeds(run, ratios, gearRevs, context.gearData);
  const front = frontBrakeShare(context.lapsOf(run));
  const specs = specsOf(info, context.speedText, curve, front);
  const typed = (rows: SetupRow[]): SliderRow[] => rows.flatMap((row) => typedRow(row, run.setup, before?.setup ?? {}));
  const [suspension, tires] = [typed(SUSPENSION_ROWS), typed(TIRE_ROWS)];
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
    parts,
    labels: labelsText(info),
    isIncomplete: Boolean(info.sliders) && !isTyped,
    isCompared: Boolean(old),
  };
}
