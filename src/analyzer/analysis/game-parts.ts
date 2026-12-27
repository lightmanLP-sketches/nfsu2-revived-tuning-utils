// What a car becomes from the performance parts fitted to it. A recording brings the game's own
// figures for the car; a save only says which parts of the shop it has, one flag each. The numbers
// were read off the game's own code by src/meta/scripts/game_parts.py:
//
//   sliders   the best part fitted decides which stage's numbers a slider has. Some mixtures of two
//             stages have numbers of their own: those are not known here and are left out
//   torque    stock + the engine parts' and the ECU parts' shares of the same gain (each stops at
//             all of it) + the best turbo + the Unique parts
//   weight    stock less a share per part, and then the Unique one's share of the rest
// See context/history/0029-0029-save-file-findings.md.
import { inflateSync, strFromU8 } from 'fflate';
import { FIRST_FLAGS, FLAG_SHARES, NUMBERS_PER_CAR, PART_NUMBERS, STAGES } from './game-parts-data';
import { TUNED_CARS } from './game-tuning-data';
import type { SliderRule } from './game-tuning';

const COLUMNS = 9;
const GEARS = 6;
const TORQUE_SCALE = 50;
const SHARE_SCALE = 10000;
const MASS_SCALE = 10;
const RATIO_SCALE = 1000;
const LEVELS = 4;
/** a turbo's share of the best one, by stage */
const TURBO_SHARES = [0, 0.33, 0.66, 1];
const WEIGHT_FLAGS = 6;
/** where the parts of a car's numbers begin */
const AT = { stock: 0, gain: COLUMNS, turbo: 2 * COLUMNS, uniqueEngine: 3 * COLUMNS, uniqueTurbo: 4 * COLUMNS, idle: 5 * COLUMNS };
const LEVELS_AT = AT.idle + 1;
const PER_LEVEL = 3;
const MASS_AT = LEVELS_AT + LEVELS * PER_LEVEL;
const LOSSES_AT = MASS_AT + 1;
const REAR_SHARE_AT = LOSSES_AT + WEIGHT_FLAGS + 1;
const STOCK_GEARS_AT = REAR_SHARE_AT + 1;
const HALF_STEERING_AT = STOCK_GEARS_AT + GEARS + 1;
/** one part of a stage 3 suspension: the steering is between two stages without its companion */
const HALF_STEERING_FLAGS = [35, 36];

const GROUPS: Readonly<Record<string, string>> = {
  front_springs: 'geometry', rear_springs: 'geometry', front_shocks: 'geometry', rear_shocks: 'geometry', front_lowering: 'geometry', rear_lowering: 'geometry',
  front_sway_bar: 'sway', rear_sway_bar: 'sway', steering_ratio: 'steering', final_drive: 'transmission', gears: 'transmission',
  nos_duration: 'nitrous', nos_torque: 'nitrous', brake_bias: 'brakes', front_tire_grip: 'tires', rear_tire_grip: 'tires',
  front_downforce: 'front_downforce', rear_downforce: 'rear_downforce', ecu: 'ecu', turbo: 'turbo', engine: 'engine',
};

const unpacked = (text: string): Uint8Array => inflateSync(Uint8Array.from(atob(text), (character) => character.charCodeAt(0))).slice();
let stages: Record<string, string> | null = null;
let numbers: Int16Array | null = null;

export interface Engine {
  torque: number[];
  /** from idle to the rev limit */
  revs: number[];
  redLine: number;
}

export class FittedParts {
  private constructor(private readonly at: number, private readonly flags: Uint8Array, private readonly uniques: ReadonlySet<string>) {}

  /** `flags` are the shop's parts in the save's order; null for a car the tables do not have. */
  static of(model: string, flags: Uint8Array, uniques: readonly string[]): FittedParts | null {
    const index = TUNED_CARS.indexOf(model);
    if (index < 0) return null;
    stages ??= JSON.parse(strFromU8(unpacked(STAGES))) as Record<string, string>;
    numbers ??= new Int16Array(unpacked(PART_NUMBERS).buffer);
    return new FittedParts(index * NUMBERS_PER_CAR, flags, new Set(uniques));
  }

  private number(offset: number): number {
    return (numbers as Int16Array)[this.at + offset];
  }

  private column(offset: number, column: number): number {
    return this.number(offset + column) / TORQUE_SCALE;
  }

  /** The stage whose numbers a slider has: 0 when it cannot be tuned, null when the parts mix two stages. */
  stageOf(slider: string): number | null {
    const group = GROUPS[slider];
    const known = stages?.[group];
    if (!known) return null;
    const count = Math.log2(known.length);
    let combination = 0;
    for (let i = 0; i < count; i++) if (this.flags[FIRST_FLAGS[group] + i]) combination |= 1 << i;
    const stage = known[combination];
    return stage === '.' ? null : Number(stage);
  }

  /** Numbers of its own for a mixture that is known. */
  ownRule(slider: string): SliderRule | null {
    const [fitted, missing] = HALF_STEERING_FLAGS;
    if (slider !== 'steering_ratio' || !this.flags[fitted] || this.flags[missing]) return null;
    const [middle, span, least, most] = Array.from({ length: 4 }, (_, i) => this.number(HALF_STEERING_AT + i) / RATIO_SCALE);
    return { middle, span, least, most };
  }

  private shareOf(group: 'engine' | 'ecu'): number {
    const first = FIRST_FLAGS[group];
    const count = Math.log2((stages as Record<string, string>)[group].length);
    let share = 0;
    for (let flag = first; flag < first + count; flag++) if (this.flags[flag]) share += FLAG_SHARES[flag] ?? 0;
    return Math.min(1, share);
  }

  /** The engine with the ECU and turbo screens untouched; null when its revs are not known. */
  engine(): Engine | null {
    // it is the ECU that lets the engine rev higher
    const [stage, turbo] = [this.stageOf('ecu'), this.stageOf('turbo')];
    if (stage === null || turbo === null) return null;
    const parts = this.shareOf('engine') + this.shareOf('ecu');
    const uniques = Number(this.uniques.has('engine')) + Number(this.uniques.has('ecu'));
    const [redLine, limit] = [0, 1].map((i) => this.number(LEVELS_AT + stage * PER_LEVEL + i));
    const idle = this.number(AT.idle);
    return {
      redLine,
      revs: Array.from({ length: COLUMNS }, (_, i) => idle + ((limit - idle) * i) / (COLUMNS - 1)),
      torque: Array.from({ length: COLUMNS }, (_, i) =>
        this.column(AT.stock, i) + parts * this.column(AT.gain, i) + uniques * this.column(AT.uniqueEngine, i) +
        TURBO_SHARES[turbo] * this.column(AT.turbo, i) + (this.uniques.has('turbo') ? this.column(AT.uniqueTurbo, i) : 0)),
    };
  }

  /** The gears and final drive a car has before any transmission part; `count` follows the parts. */
  gears(): { count: number; stock: number[]; stockFinalDrive: number } {
    const stage = this.stageOf('gears') ?? 0;
    return {
      count: this.number(LEVELS_AT + stage * PER_LEVEL + 2),
      stock: Array.from({ length: GEARS }, (_, i) => this.number(STOCK_GEARS_AT + i) / RATIO_SCALE),
      stockFinalDrive: this.number(STOCK_GEARS_AT + GEARS) / RATIO_SCALE,
    };
  }

  /** kg */
  mass(): number {
    let left = SHARE_SCALE;
    for (let i = 0; i < WEIGHT_FLAGS; i++) if (this.flags[i]) left -= this.number(LOSSES_AT + i);
    if (this.uniques.has('weight')) left *= 1 - this.number(LOSSES_AT + WEIGHT_FLAGS) / SHARE_SCALE;
    return ((this.number(MASS_AT) / MASS_SCALE) * left) / SHARE_SCALE;
  }

  /** the rear wheels' share of the drive */
  rearShare(): number {
    return this.number(REAR_SHARE_AT) / SHARE_SCALE;
  }
}
