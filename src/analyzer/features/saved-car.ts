// A car of a save as if it had been recorded: its figures worked out from the parts fitted and the
// tune stored, so that the Dyno card and the tune planner need no recording. What the parts do not
// settle is left out.
import type { CarInfo, DynoSliders } from '../car-info';
import type { Run } from '../model';
import { FittedParts } from '../analysis/game-parts';
import { CarTuning, type SliderRule, shownValue } from '../analysis/game-tuning';
import { TunePlan } from '../analysis/tune-plan';
import { type GameSave, RACE_TYPES, type SavedCar, TUNE_ORDER, type Tune, byteOf, sliderOf } from '../game-save';

const mean = (values: number[]): number => values.reduce((sum, value) => sum + value, 0) / values.length;
/** a level within this fraction below a whole tier still counts as that tier */
const STAGE_TOLERANCE = 0.05;
const positionsOf = (value: number | number[] | undefined): number[] => (Array.isArray(value) ? value : typeof value === 'number' ? [value] : []);

/** The sliders as a recording has them: one number, or one per gear or per thousand revs. */
export function slidersOf(tune: Tune): DynoSliders {
  const sliders: DynoSliders = {};
  TUNE_ORDER.forEach((key, i) => {
    const [slider, column] = key.split('.');
    if (column === undefined) sliders[slider] = sliderOf(tune[i]);
    else {
      const existing = sliders[slider];
      sliders[slider] = [...(Array.isArray(existing) ? existing : []), sliderOf(tune[i])];
    }
  });
  return sliders;
}

/** A recording's sliders as the save keeps them; a slider it does not have comes from `otherwise`. */
export function tuneOf(sliders: DynoSliders, otherwise: Tune): Tune {
  return Uint8Array.from(TUNE_ORDER, (key, i) => {
    const [slider, column] = key.split('.');
    const value = sliders[slider];
    const position = Array.isArray(value) ? value[Number(column)] : value;
    return typeof position === 'number' && Number.isFinite(position) ? byteOf(position) : otherwise[i];
  });
}

/** The engine with its ECU and turbo screens as set: what the columns gain together is taken off all nine alike. */
function tunedTorque(parts: FittedParts, tuning: CarTuning, sliders: DynoSliders, torque: number[]): number[] {
  const gains = torque.map(() => 0);
  for (const screen of ['ecu', 'turbo'] as const) {
    const positions = positionsOf(sliders[screen]);
    const rules: SliderRule[] | null = tuning[screen]();
    // parts of two stages: how far a column goes is not known
    if (!rules && parts.stageOf(screen) === null && positions.some((position) => position !== 0)) return [];
    rules?.forEach((rule, i) => (gains[i] += shownValue(rule, positions[i] ?? 0) - rule.middle));
  }
  const shared = mean(gains);
  return torque.map((value, i) => value + gains[i] - shared);
}

/** the game keeps each gear at least this much shorter than the next (0x5B2ED0) */
const GEAR_STEP = 0.05;

/** The ratios as set. A gear moved into the next one is held off it, and so on down. */
function gearRatios(tuning: CarTuning, stock: number[], positions: number[]): number[] {
  const ratios = stock.map((ratio, gear) => {
    const rule = tuning.gear(gear);
    if (!rule) return ratio;
    const set = rule.middle + (positions[gear] ?? 0) * rule.span;
    // only first gear has nothing before it to run into
    return gear ? set : Math.min(rule.most, set);
  });
  for (let gear = ratios.length - 2; gear >= 0; gear--) ratios[gear] = Math.max(ratios[gear], ratios[gear + 1] + GEAR_STEP);
  return ratios;
}

export function savedCarInfo(car: SavedCar, tune: Tune): CarInfo | null {
  const parts = FittedParts.of(car.model, car.parts, car.uniques);
  if (!parts) return null;
  const sliders = slidersOf(tune);
  const rear = parts.rearShare();
  const engine = parts.engine();
  const gears = parts.gears();
  const info: CarInfo = {
    drivetrain: rear === 1 ? 'RWD' : rear === 0 ? 'FWD' : 'AWD',
    rear_share: rear, mass: parts.mass(), power: null, top_speed: null, gears: gears.count, gear_ratios: [], reverse_ratio: null, final_drive: [],
    curve_rpm: [], curve_torque: [],
    nitrous_max: car.levels.nitrous > 0 ? 1 : null, boost_max: null, dyno_setup: null, dyno_custom: null,
    sliders,
    // a stage counts once some of it is fitted, as the game reports it
    upgrades: { tiers: Object.fromEntries(Object.entries(car.levels).map(([part, level]) => [part, Math.ceil(level - STAGE_TOLERANCE)])), uniques: car.uniques },
    fitted: parts,
  };
  const tuning = CarTuning.of(car.model, info);
  if (!tuning) return null;
  info.gear_ratios = gearRatios(tuning, gears.stock.slice(0, gears.count), positionsOf(sliders.gears));
  const finalDrive = tuning.slider('final_drive', 'transmission');
  info.final_drive = [finalDrive ? shownValue(finalDrive, positionsOf(sliders.final_drive)[0] ?? 0) : gears.stockFinalDrive];
  const torque = engine ? tunedTorque(parts, tuning, sliders, engine.torque) : [];
  if (engine && torque.length) {
    info.curve_rpm = engine.revs;
    info.curve_torque = torque;
    info.top_speed = TunePlan.of(car.model, info, engine.redLine)?.outcome().topSpeed ?? null;
  }
  return info;
}

/** The id of a saved tune where screens ask for a recording's. */
export const SAVED_ID = 'save:';

/** A saved tune as the recording the Dyno card and the planner expect; null for a car that is not known. */
export function savedRun(save: GameSave, car: SavedCar, race: number): Run | null {
  const info = savedCarInfo(car, save.tune(car, race));
  if (!info) return null;
  const redLine = info.fitted?.engine()?.redLine ?? 0;
  return {
    id: SAVED_ID + save.name + ':' + car.id + ':' + race,
    name: save.name + ' · ' + car.place + ' · ' + RACE_TYPES[race],
    text: '', setup: {}, notes: '', routeName: '', fin: null, excl: [], why: '', date: null, trim: null,
    info, info_snapshots: [{ at: 0, info }], outline: null, recorded_at: null, best_lap: null, driver: '',
    seen: {}, input: { pedals: false, steer: false },
    c: { time_s: [], pos_x: [], pos_y: [], speed_mps: [], rpm_redline: redLine ? [redLine] : [], rpm_max: info.curve_rpm.slice(-1) }, n: 0, car: car.model, when: null, d: [], offTrack: null,
    i0: 0, restSamples: 0, partialStart: false, standing: false,
  };
}

