// The Dyno sliders as the game reports them: -1 to +1 each, 0 the middle.
//
// How those numbers map onto the in-game Dyno screen is not known (a slider maxed in
// the game can read 0; see context/history/dyno-slider-findings.md), so they are always
// labelled as the game's own numbers. They still tell two tunes apart: a change names
// the sliders that moved.
import type { CarInfo } from '../car-info';

const SLIDER_NAMES: readonly [slider: string, name: string][] = [
  ['front_lowering', 'ride height (front)'], ['rear_lowering', 'ride height (rear)'],
  ['front_springs', 'springs (front)'], ['rear_springs', 'springs (rear)'],
  ['front_shocks', 'shocks (front)'], ['rear_shocks', 'shocks (rear)'],
  ['front_sway_bar', 'sway bar (front)'], ['rear_sway_bar', 'sway bar (rear)'],
  ['steering_ratio', 'steering ratio'], ['final_drive', 'final drive'], ['gears', 'gear ratios'],
  ['front_tire_grip', 'tire grip (front)'], ['rear_tire_grip', 'tire grip (rear)'], ['brake_bias', 'brake bias'],
  ['front_downforce', 'downforce (front)'], ['rear_downforce', 'downforce (rear)'],
  ['ecu', 'ECU'], ['turbo', 'turbo'], ['nos_duration', 'nitrous'], ['nos_torque', 'nitrous torque'],
];
const NOTCHES = 9;
const FNV_OFFSET = 2166136261;
const FNV_PRIME = 16777619;

/** A slider value in words: "+0.51". */
export function sliderText(value: number): string {
  return (value > 0 ? '+' : value < 0 ? '−' : '') + Math.abs(value).toFixed(2);
}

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
    return [[name, list.map((entry) => entry.toFixed(2)).join(' ')]];
  });
}

/** A short name for a whole set of slider values, so a table can say "same" or "different". */
export function sliderSetName(info: CarInfo): string | null {
  const values = sliderValues(info);
  if (!values.length) return null;
  let hash = FNV_OFFSET;
  for (const character of JSON.stringify(values)) hash = Math.imul(hash ^ character.charCodeAt(0), FNV_PRIME) >>> 0;
  return 'set ' + hash.toString(16).toUpperCase().padStart(8, '0').slice(0, 6);
}

/** The names of the sliders whose values differ. */
export function movedSliders(before: CarInfo, after: CarInfo): string[] {
  const was = new Map(sliderValues(before));
  const is = new Map(sliderValues(after));
  return [...new Set([...was.keys(), ...is.keys()])].filter((name) => was.get(name) !== is.get(name));
}
