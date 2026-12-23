// The Dyno card: the car and its tune as the game reported them, laid out like the
// game's own Dyno screens. This module works the readings out once; the card on Tuning
// (screens/dyno-card.ts), its picture (report/dyno-picture.ts) and its text
// (features/dyno-text.ts) only show them.
//
// Only what the recording holds is shown: a turbo row only with a turbo, nitrous only
// with nitrous. Older recordings show what they have.
import type { CarInfo } from '../car-info';
import type { Run, RunColumns } from '../model';
import { PART_NAMES } from '../analysis/tuning';
import { sliderText } from '../analysis/tune-sliders';
import { med } from '../format';
import { stanceText } from '../stance';
import type { GearData } from './gears';

export const DYNO_NOTE =
  "Experimental. Slider values are the game's own numbers (−1 to +1, 0 the middle), shown as reported: they may not match the in-game Dyno screen (a slider maxed in the game can read 0).";
export const NOTCHES = 9;
export const MAX_TIER = 3;

/** One slider: where its knob sits and what the value was in the recording before. */
export interface SliderReading {
  text: string;
  /** the knob, 0 (left end) to 1 (right end) */
  position: number;
  /** where the knob was before, when it moved */
  before: number | null;
  /** the game's words at the ends of the slider */
  ends: [string, string];
}
export interface SliderRow {
  name: string;
  /** one reading, or front and rear */
  readings: (SliderReading | null)[];
  /** a measured fact in place of a slider */
  fact?: string;
}
export interface NotchRow {
  name: string;
  /** 0 pulled all the way down, 1 all the way up */
  levels: number[];
  before: (number | null)[];
  texts: string[];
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
  notches: NotchRow[];
  gears: GearTile[];
  /** the revs the gears' top speeds are counted at */
  gearRevs: number;
  finalDrive: string;
  isFinalDriveMoved: boolean;
  suspension: SliderRow[];
  tires: SliderRow[];
  hasNitrous: boolean;
  parts: PartReading[];
  /** the Dyno slot, and the stance of older recordings: shown, not part of the tune */
  labels: string;
  hasSliders: boolean;
  /** compared with a recording made before */
  isCompared: boolean;
}

const HP_PER_KW = 1.341;
const WATTS_PER_HP = 745.7;
const SAME_RATIO = 1e-3;
const RPM_TO_RAD_S = (2 * Math.PI) / 60;
const ENDS: Record<string, [string, string]> = {
  Springs: ['soft', 'hard'], Shocks: ['soft', 'hard'], SwayBar: ['soft', 'hard'], Lowering: ['low', 'high'],
  TireGrip: ['weak', 'strong'], Downforce: ['weak', 'strong'], steeringRatio: ['less', 'more'],
  brakeBias: ['rear', 'front'], nosDuration: ['power', 'duration'],
};
const PAIRED_ROWS: [string, string][] = [
  ['Lowering', 'Lowering'], ['Springs', 'Springs'], ['Shocks', 'Shocks'], ['Sway bar', 'SwayBar'],
];

export const horsepower = (kilowatts: number): number => Math.round(kilowatts * HP_PER_KW);
const roundedSame = (a: number, b: number): boolean => Math.round(a * 100) === Math.round(b * 100);

/** "0–1", "1–2" …: the rev range of one ECU or turbo notch, in thousands. */
export function notchRange(notch: number, revLimit: number): string {
  const thousands = (rpm: number): string => {
    const value = rpm / 1000;
    return Math.abs(value - Math.round(value)) < 0.05 ? String(Math.round(value)) : value.toFixed(1);
  };
  return thousands((notch * revLimit) / NOTCHES) + '–' + thousands(((notch + 1) * revLimit) / NOTCHES);
}

/** The share of the brake force on the front axle, measured while braking without the handbrake; null without the data. */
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

function specsOf(info: CarInfo, speedText: DynoCardContext['speedText'], curve: EngineCurve | null): DynoCard['specs'] {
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
  if (info.rating) specs.push(['Rating', String(Math.round(info.rating)), 'the lobby rating the game gives the car']);
  return specs;
}

function labelsText(info: CarInfo): string {
  return [
    info.dyno_setup ? 'Dyno slot: ' + info.dyno_setup + (info.dyno_custom ? ', custom' : '') : '',
    info.stance ? 'Stance: ' + stanceText(info.stance) : '',
  ].filter(Boolean).join(' · ');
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

class SliderReader {
  constructor(
    private readonly now: NonNullable<CarInfo['sliders']>,
    private readonly was: NonNullable<CarInfo['sliders']>,
  ) {}

  private static single(value: number | number[] | undefined): number | null {
    return typeof value === 'number' ? value : null;
  }

  isMoved(slider: string): boolean {
    const [value, before] = [SliderReader.single(this.now[slider]), SliderReader.single(this.was[slider])];
    return value !== null && before !== null && !roundedSame(value, before);
  }

  read(slider: string): SliderReading | null {
    const value = SliderReader.single(this.now[slider]);
    if (value === null) return null;
    // The game draws brake bias rear (left) to front (right); its number grows toward the rear.
    const direction = slider === 'brakeBias' ? -1 : 1;
    const position = (number: number): number => 0.5 + (direction * number) / 2;
    return {
      text: sliderText(value),
      position: position(value),
      before: this.isMoved(slider) ? position(SliderReader.single(this.was[slider]) as number) : null,
      ends: ENDS[slider] ?? ENDS[slider.replace(/^(front|rear)/, '')] ?? ['left', 'right'],
    };
  }

  pair(name: string, slider: string): SliderRow[] {
    const readings = [this.read('front' + slider), this.read('rear' + slider)];
    return readings.some(Boolean) ? [{ name, readings }] : [];
  }

  one(name: string, slider: string): SliderRow[] {
    const reading = this.read(slider);
    return reading ? [{ name, readings: [reading] }] : [];
  }

  notches(name: string, slider: string): NotchRow[] {
    const values = this.now[slider];
    if (!Array.isArray(values)) return [];
    const before = this.was[slider];
    const level = (value: number): number => (value + 1) / 2;
    const list = values.slice(0, NOTCHES);
    return [{
      name,
      levels: list.map(level),
      before: list.map((value, i) => {
        const old = Array.isArray(before) ? before[i] : undefined;
        return old === undefined || roundedSame(old, value) ? null : level(old);
      }),
      texts: list.map(sliderText),
    }];
  }

  gearMoved(gear: number): boolean {
    const [now, was] = [this.now.gears, this.was.gears];
    return Array.isArray(now) && Array.isArray(was) && now[gear] !== undefined && was[gear] !== undefined
      && !roundedSame(now[gear], was[gear]);
  }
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
  const sliders = new SliderReader(info.sliders ?? {}, old?.sliders ?? {});
  const curve = curveOf(info);
  const revLimit = run.c.rpm_max?.[0] || info.curve_rpm[info.curve_rpm.length - 1] || 0;
  const redLine = run.c.rpm_redline?.[0] || 0;
  // the game's Gear Ratios screen counts each gear's top speed at the red line
  const gearRevs = redLine && redLine < revLimit ? redLine : revLimit;
  const ratios = info.gear_ratios.slice(0, info.gears || undefined);
  const speeds = gearTopSpeeds(run, ratios, gearRevs, context.gearData);
  const front = frontBrakeShare(context.lapsOf(run));
  const hasNitrous = Boolean(info.nitrous_max);
  const specs = specsOf(info, context.speedText, curve);
  const parts = PART_NAMES.flatMap(([part, name]): PartReading[] => {
    const tier = info.upgrades?.tiers[part];
    if (tier === undefined) return [];
    const was = old?.upgrades?.tiers[part];
    return [{ name, tier, isUnique: Boolean(info.upgrades?.uniques.includes(part)), before: was === undefined || was === tier ? null : was }];
  });
  if (!specs.length && !curve && !info.sliders && !parts.length && !info.dyno_setup) return null;
  return {
    specs,
    revLimit,
    redLine,
    curve,
    notches: [...sliders.notches('ECU', 'ecu'), ...(info.boost_max ? sliders.notches('Turbo', 'turbo') : [])],
    gears: ratios.map((ratio, gear) => ({
      ratio,
      topSpeed: speeds[gear],
      isMoved: sliders.gearMoved(gear) || (old?.gear_ratios[gear] !== undefined && Math.abs(old.gear_ratios[gear] - ratio) > SAME_RATIO),
    })),
    gearRevs,
    finalDrive: finalDriveText(info.final_drive),
    isFinalDriveMoved: sliders.isMoved('finalDrive'),
    suspension: [...PAIRED_ROWS.flatMap(([name, slider]) => sliders.pair(name, slider)), ...sliders.one('Steering ratio', 'steeringRatio')],
    tires: [
      ...sliders.pair('Tire grip', 'TireGrip'),
      ...sliders.pair('Downforce', 'Downforce'),
      ...sliders.one('Brake bias', 'brakeBias'),
      ...(front === null
        ? []
        : [{ name: 'Brake force', readings: [], fact: Math.round(100 * front) + '% front · ' + Math.round(100 * (1 - front)) + '% rear, measured' }]),
      ...(hasNitrous ? sliders.one('Nitrous', 'nosDuration') : []),
    ],
    hasNitrous,
    parts,
    labels: labelsText(info),
    hasSliders: Boolean(info.sliders),
    isCompared: Boolean(old),
  };
}
