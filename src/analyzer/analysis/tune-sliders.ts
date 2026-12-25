// The Dyno sliders of a recording: what they show on the game's Dyno, and which of them
// differ between two tunes.
//
// The game reports each slider as -1 to 1. With the car and its parts known, game-tuning.ts
// turns that into the value of the Dyno screen. Without them the numbers are not shown (0
// can be a slider at its end); they still tell two tunes apart by the names that moved.
import type { CarInfo } from '../car-info';
import { CarTuning, shownValue } from './game-tuning';
import { NOTCHES, SLIDER_DEFINITIONS } from './tuning-catalog';

const SLIDER_NAMES: readonly [slider: string, name: string][] = SLIDER_DEFINITIONS.map(({ key, name }) => [key, name]);
const FNV_OFFSET = 2166136261;
const FNV_PRIME = 16777619;

/** The sliders of the parts the car has, as [name, values]: no turbo row without a turbo, one value per gear. */
function sliderValues(info: CarInfo): [string, string][] {
  const sliders = info.sliders ?? {};
  const gears = info.gears ?? info.gear_ratios.length;
  const isFitted = (slider: string): boolean =>
    (slider !== 'turbo' || (info.boost_max ?? 0) > 0) && (!slider.startsWith('nos_') || (info.nitrous_max ?? 0) > 0);
  return SLIDER_NAMES.flatMap(([slider, name]): [string, string][] => {
    const value = sliders[slider];
    if (value === undefined || !isFitted(slider)) return [];
    const list = Array.isArray(value) ? value.slice(0, slider === 'gears' ? gears || NOTCHES : NOTCHES) : [value];
    return [[name, list.map((entry) => String(entry)).join(' ')]];
  });
}

/** A short name for a whole set of slider values, so a table can say "same" or "different". */
export function sliderSetName(info: CarInfo): string | null {
  const values = sliderValues(info);
  if (!values.length) return null;
  let hash = FNV_OFFSET;
  for (const character of JSON.stringify(values)) hash = Math.imul(hash ^ character.charCodeAt(0), FNV_PRIME) >>> 0;
  return 'set ' + hash.toString(16).toUpperCase().padStart(8, '0');
}

/** The names of the sliders whose values differ. */
export function movedSliders(before: CarInfo, after: CarInfo): string[] {
  const was = new Map(sliderValues(before));
  const is = new Map(sliderValues(after));
  return [...new Set([...was.keys(), ...is.keys()])].filter((name) => was.get(name) !== is.get(name));
}

/** One slider as the Dyno shows it: a number, or for the ECU and turbo the torque per thousand revs. */
export interface ShownSlider {
  name: string;
  values: number[];
  text: string;
  /** the same for two tunes the game treats alike */
  key: string;
}

/** The gears and the final drive have rows of their own, from the ratios the game reports. */
const SHOWN_ELSEWHERE = ['final_drive', 'gears', 'nos_torque'];
/** a torque column moved by less than this is the same column (N·m); one step of the slider is more */
export const SAME_TORQUE = 0.5;
/** one end of a slider moved less than this shows the same number in the game */
export const SAME_VALUE = 0.005;
const capital = (name: string): string => name[0].toUpperCase() + name.slice(1);

/** The sliders as on the game's Dyno, for the parts that are fitted; empty when they cannot be known. */
export function shownSliders(car: string, info: CarInfo): ShownSlider[] {
  const tuning = CarTuning.of(car, info);
  const { sliders } = info;
  if (!tuning || !sliders) return [];
  return SLIDER_DEFINITIONS.filter(({ key }) => !SHOWN_ELSEWHERE.includes(key)).flatMap(({ key, name, part }): ShownSlider[] => {
    const position = sliders[key];
    if (key === 'ecu' || key === 'turbo') {
      const rules = tuning[key]();
      if (!rules || !Array.isArray(position)) return [];
      const values = rules.map((rule, column) => shownValue(rule, position[column] ?? 0));
      const text = values.map((value) => value.toFixed(0)).join(' ') + ' N·m (1,000 to 9,000 rpm)';
      return [{ name: capital(name), values, text, key: values.map((value) => value.toFixed(1)).join(' ') }];
    }
    const rule = tuning.slider(key, part);
    if (!rule || typeof position !== 'number') return [];
    const value = shownValue(rule, position);
    const text = key === 'nos_duration' ? value.toFixed(1) + ' s' : value.toFixed(2);
    return [{ name: key === 'nos_duration' ? 'Nitrous duration' : capital(name), values: [value], text, key: text }];
  });
}

/** "Springs (front) 3.35 → 2.35" for each slider that shows something else; the columns that moved for the ECU and turbo. */
export function sliderChanges(before: ShownSlider[], after: ShownSlider[]): string[] {
  const was = new Map(before.map((slider) => [slider.name, slider]));
  const is = new Map(after.map((slider) => [slider.name, slider]));
  return [...new Set([...was.keys(), ...is.keys()])].flatMap((name): string[] => {
    const [from, to] = [was.get(name), is.get(name)];
    if (from?.key === to?.key) return [];
    if (!from || !to || from.values.length < 2) return [name + ' ' + (from?.text ?? 'stock') + ' → ' + (to?.text ?? 'stock')];
    const columns = from.values.flatMap((value, column) =>
      Math.abs(value - to.values[column]) < SAME_TORQUE ? [] : [column + 1 + ',000 rpm ' + value.toFixed(0) + ' → ' + to.values[column].toFixed(0)]);
    return columns.length ? [name + ' ' + columns.join(', ') + ' N·m'] : [];
  });
}
