// The tune planner's arithmetic: what a car's numbers become when its Dyno sliders move.
// It follows the game's own code (see context/history/0015-0015-dyno-slider-findings.md) and starts
// from what a recording reported, so with nothing moved it gives back the recording.
//
//   torque       the ECU and turbo screens add to each column; whatever the nine columns
//                gain together is then taken off all nine alike (0x59B3C0). Checked against
//                the game's code on random tunes: within 1 N·m
//   gears        speed = revs × wheel radius / (gear ratio × final drive)
//   top speed    the game's own figure (0x5B5930): the last 3 mph step at which the engine
//                still pushes harder than the air; it does not mind the rev limiter
//   brakes       the front wheels get 1 - bias of the braking, the rear ones the bias
import type { CarInfo } from '../car-info';
import { CAR_BODIES, TUNED_CARS } from './game-tuning-data';
import { COLUMNS, CarTuning, type SliderRule, shownValue } from './game-tuning';

/** A slider's name, and its column for the ones that have several. */
export type SliderKey = string;
export const columnKey = (slider: string, column: number): SliderKey => slider + '.' + column;

export interface PlannedSlider {
  key: SliderKey;
  rule: SliderRule;
  /** where the recording had it, on the game's scale */
  was: number;
}
/** what one press moves a slider in the game, as a share of its span */
const PRESS = 0.03;
/** the ECU, turbo and nitrous screens move by a tenth of the way from end to end */
const GRAPH_PRESSES = 10;

/**
 * How far one press moves a slider in the game (on its own scale). The graph screens step by a
 * tenth of their range (`runtime/tunegraph.c`); the others by 3 hundredths, which is how far
 * apart the values in a real save are. Finer values could not be set in the game.
 */
export const stepOf = ({ key, rule }: PlannedSlider): number =>
  key.includes('.') || key.startsWith('nos_') ? (rule.most - rule.least) / GRAPH_PRESSES : PRESS * Math.abs(rule.span);

export interface Outcome {
  /** N·m at the revs of the engine curve */
  torque: number[];
  revs: number[];
  /** m/s at the red line, per gear */
  gearSpeeds: number[];
  ratios: number[];
  finalDrive: number;
  /** m/s: the game's own figure */
  topSpeed: number;
  /** m/s in top gear at the rev limiter, which the car cannot pass */
  limiterSpeed: number;
  /** the front wheels' share of the braking */
  frontBrakes: number | null;
}

const RPM_PER_RAD_S = 60 / (2 * Math.PI);
/** 3 mph in m/s, as the game has it */
const SPEED_STEP = 1.3410819;
/** nothing in the game goes faster (m/s) */
const FASTEST = 200;
const SINGLE: readonly [slider: string, part: string][] = [
  ['front_springs', 'suspension'], ['rear_springs', 'suspension'], ['front_shocks', 'suspension'], ['rear_shocks', 'suspension'],
  ['front_sway_bar', 'suspension'], ['rear_sway_bar', 'suspension'], ['front_lowering', 'suspension'], ['rear_lowering', 'suspension'],
  ['steering_ratio', 'suspension'], ['final_drive', 'transmission'], ['brake_bias', 'brakes'], ['front_tire_grip', 'tires'],
  ['rear_tire_grip', 'tires'], ['front_downforce', 'aero'], ['rear_downforce', 'aero'], ['nos_duration', 'nitrous'],
];

/** Between two known points of the engine curve; flat past its ends, as in the game. */
function torqueAt(revs: readonly number[], torque: readonly number[], rpm: number): number {
  if (rpm <= revs[0]) return torque[0];
  for (let i = 1; i < revs.length; i++)
    if (rpm <= revs[i]) return torque[i - 1] + ((torque[i] - torque[i - 1]) * (rpm - revs[i - 1])) / (revs[i] - revs[i - 1]);
  return torque[torque.length - 1];
}

export class TunePlan {
  readonly sliders: ReadonlyMap<SliderKey, PlannedSlider>;
  private readonly body: readonly [drag: number, radius: number];

  private constructor(private readonly info: CarInfo, car: string, tuning: CarTuning, private readonly redLine: number) {
    this.body = CAR_BODIES[TUNED_CARS.indexOf(car)];
    this.sliders = TunePlan.collect(info, tuning);
  }

  /** Null when the recording does not say how the car was set and what is fitted. */
  static of(car: string, info: CarInfo | null, redLine: number): TunePlan | null {
    const tuning = CarTuning.of(car, info);
    if (!tuning || !info?.sliders || info.curve_torque.length !== COLUMNS || !info.gear_ratios.length || !info.final_drive.length) return null;
    const plan = new TunePlan(info, car, tuning, redLine || info.curve_rpm[COLUMNS - 1]);
    return plan.sliders.size ? plan : null;
  }

  private static collect(info: CarInfo, tuning: CarTuning): Map<SliderKey, PlannedSlider> {
    const sliders = new Map<SliderKey, PlannedSlider>();
    const add = (key: SliderKey, rule: SliderRule | null, position: unknown): void => {
      if (rule && typeof position === 'number') sliders.set(key, { key, rule, was: shownValue(rule, position) });
    };
    for (const [slider, part] of SINGLE) add(slider, tuning.slider(slider, part), info.sliders?.[slider]);
    const columns = (slider: string, rules: (SliderRule | null)[] | null): void => {
      const positions = info.sliders?.[slider];
      if (Array.isArray(positions)) rules?.forEach((rule, i) => add(columnKey(slider, i), rule, positions[i] ?? 0));
    };
    columns('ecu', tuning.ecu());
    columns('turbo', tuning.turbo());
    return sliders;
  }

  /**
   * How far a screen's columns stand from where the game has them when it is about to move one. The
   * sliders' whole steps leave the two screens a little over or under their total, and the game
   * settles that on the ECU's columns first.
   */
  unsettled(screen: string, moved: ReadonlyMap<SliderKey, number>): number {
    if (screen !== 'ecu') return 0;
    const gains = [...this.sliders.values()].filter(({ key }) => key.includes('.')).map(({ key, rule, was }) => (moved.get(key) ?? was) - rule.middle);
    return gains.reduce((sum, gain) => sum + gain, 0) / COLUMNS;
  }

  /** What the car becomes with these sliders moved (values on the game's scale); the rest stay as recorded. */
  outcome(moved: ReadonlyMap<SliderKey, number> = new Map()): Outcome {
    const { info } = this;
    const change = (key: SliderKey): number => {
      const slider = this.sliders.get(key);
      const to = moved.get(key);
      return slider && to !== undefined ? to - slider.was : 0;
    };
    const gains = Array.from({ length: COLUMNS }, (_, i) => change(columnKey('ecu', i)) + change(columnKey('turbo', i)));
    const shared = gains.reduce((sum, gain) => sum + gain, 0) / COLUMNS;
    const torque = info.curve_torque.map((value, i) => value + gains[i] - shared);
    const finalDrive = info.final_drive[0] + change('final_drive');
    const ratios = info.gear_ratios.slice(0, info.gears || undefined);
    const [drag, radius] = this.body;
    const speedAt = (rpm: number, ratio: number): number => (rpm * radius) / (RPM_PER_RAD_S * ratio * finalDrive);
    const revs = info.curve_rpm;
    const topRatio = ratios[ratios.length - 1];
    let topSpeed = 0;
    for (let speed = SPEED_STEP; speed < FASTEST; speed += SPEED_STEP) {
      const push = (torqueAt(revs, torque, (speed * RPM_PER_RAD_S * topRatio * finalDrive) / radius) * topRatio * finalDrive) / radius;
      if (drag * speed * speed <= push) topSpeed = speed;
    }
    const bias = moved.get('brake_bias') ?? this.sliders.get('brake_bias')?.was;
    return {
      torque, revs, ratios, finalDrive, topSpeed,
      gearSpeeds: ratios.map((ratio) => speedAt(this.redLine, ratio)),
      limiterSpeed: speedAt(revs[revs.length - 1], topRatio),
      // the screen's -1 to 1 is half to half: 0 is even, 1 all on the rear wheels
      frontBrakes: bias === undefined ? null : (1 - bias) / 2,
    };
  }
}
