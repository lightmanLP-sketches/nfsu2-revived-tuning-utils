// What the Dyno sliders mean. The game reports each as -1 to 1: how far it was moved from
// the car's own default. The value behind it is
//     default + slider * span, between a least and a most,
// where all four depend on the car and on the level of the part. They were read off the
// game's own code by src/meta/scripts/game_tuning.py and checked against a recording: with
// its sliders the game's torque curve, final drive and brake balance come out exactly.
import { inflateSync } from 'fflate';
import type { CarInfo } from '../car-info';
import type { FittedParts } from './game-parts';
import { TUNED_CARS, TUNING_NUMBERS } from './game-tuning-data';

/** A slider on one car at one part level, in the unit and scale of the game's Dyno (metric). */
export interface SliderRule {
  middle: number;
  span: number;
  least: number;
  most: number;
}

/** The sliders in the order of the game's setup, by the recording's names. */
const SLIDERS = [
  'front_springs', 'front_shocks', 'front_sway_bar', 'front_lowering', 'rear_springs', 'rear_shocks', 'rear_sway_bar', 'rear_lowering',
  'steering_ratio', 'final_drive', 'nos_duration', 'nos_torque', 'brake_bias', 'front_tire_grip', 'rear_tire_grip', 'front_downforce', 'rear_downforce',
];
const GEARS = 6;
export const COLUMNS = 9;
const LEVELS = 3;
const ENGINE_LEVELS = 4;
const RULE = 4;
const SCALE = 1000;
const TORQUE_SCALE = 10;
const MISSING = -0x8000;

/** Where the parts of a car's numbers begin: sliders and gears per level, then ECU, then turbo. */
const PER_LEVEL = (SLIDERS.length + GEARS) * RULE;
const ECU_AT = LEVELS * PER_LEVEL;
const TURBO_AT = ECU_AT + ENGINE_LEVELS * LEVELS * COLUMNS * RULE;
const PER_CAR = TURBO_AT + LEVELS * COLUMNS * RULE;

let numbers: Int16Array | null = null;
function allNumbers(): Int16Array {
  numbers ??= new Int16Array(inflateSync(Uint8Array.from(atob(TUNING_NUMBERS), (character) => character.charCodeAt(0))).slice().buffer);
  return numbers;
}

const isLevel = (level: number | undefined): level is number => level !== undefined && level >= 1 && level <= LEVELS;

/** The sliders of one car with the parts it has. */
export class CarTuning {
  private constructor(
    private readonly at: number,
    private readonly levels: Readonly<Record<string, number>>,
    private readonly fitted: FittedParts | undefined,
  ) {}

  /** Null for a car or a recording the tables cannot be used for. */
  static of(car: string, info: CarInfo | null | undefined): CarTuning | null {
    const index = TUNED_CARS.indexOf(car);
    return index < 0 || !info?.upgrades ? null : new CarTuning(index * PER_CAR, info.upgrades.tiers, info.fitted);
  }

  /** The stage whose numbers a slider has. A save tells it from the parts themselves, a recording from the upgrade alone. */
  private stage(slider: string, part: string): number | undefined {
    return this.fitted ? (this.fitted.stageOf(slider) ?? undefined) : this.levels[part];
  }

  private rule(offset: number, scale: number): SliderRule | null {
    const [middle, span, least, most] = allNumbers().subarray(this.at + offset, this.at + offset + RULE);
    return middle === MISSING ? null : { middle: middle / scale, span: span / scale, least: least / scale, most: most / scale };
  }

  /** `part` is the part the slider comes with; null when that is not fitted. */
  slider(name: string, part: string): SliderRule | null {
    const own = this.fitted?.ownRule(name);
    if (own) return own;
    const place = SLIDERS.indexOf(name);
    const level = this.stage(name, part);
    return place < 0 || !isLevel(level) ? null : this.rule((level - 1) * PER_LEVEL + place * RULE, SCALE);
  }

  /** The ratio of a gear, from 0 for first. */
  gear(gear: number): SliderRule | null {
    const level = this.stage('gears', 'transmission');
    return isLevel(level) && gear < GEARS ? this.rule((level - 1) * PER_LEVEL + (SLIDERS.length + gear) * RULE, SCALE) : null;
  }

  /** The torque (N·m) the ECU screen shows for each thousand revs. */
  ecu(): SliderRule[] | null {
    const [ecu, engine] = [this.stage('ecu', 'ecu'), this.stage('engine', 'engine')];
    if (!isLevel(ecu) || engine === undefined || engine >= ENGINE_LEVELS) return null;
    return this.columns(ECU_AT + (engine * LEVELS + ecu - 1) * COLUMNS * RULE);
  }

  /** The torque (N·m) the turbo screen shows for each thousand revs. */
  turbo(): SliderRule[] | null {
    const level = this.stage('turbo', 'turbo');
    return isLevel(level) ? this.columns(TURBO_AT + (level - 1) * COLUMNS * RULE) : null;
  }

  private columns(offset: number): SliderRule[] | null {
    const rules = Array.from({ length: COLUMNS }, (_, column) => this.rule(offset + column * RULE, TORQUE_SCALE));
    return rules.every((rule): rule is SliderRule => rule !== null) ? rules : null;
  }
}

/** What the Dyno shows for a slider at -1 to 1. */
export const shownValue = (rule: SliderRule, slider: number): number =>
  Math.max(rule.least, Math.min(rule.most, rule.middle + slider * rule.span));

/** The slider (-1 to 1) that shows a value. */
export const sliderFor = (rule: SliderRule, value: number): number =>
  rule.span ? Math.max(-1, Math.min(1, (value - rule.middle) / rule.span)) : 0;
