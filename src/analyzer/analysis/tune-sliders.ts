// The Dyno sliders as the game reports them: -1 to +1 each, 0 the middle.
//
// How those numbers map onto the in-game Dyno screen is not known (a slider maxed in
// the game can read 0; see context/history/dyno-slider-findings.md), so they are always
// labelled as the game's own numbers. They still tell two tunes apart: a change names
// the sliders that moved.
import type { CarInfo } from '../car-info';

const SLIDER_NAMES: readonly [slider: string, name: string][] = [
  ['frontLowering', 'ride height (front)'], ['rearLowering', 'ride height (rear)'],
  ['frontSprings', 'springs (front)'], ['rearSprings', 'springs (rear)'],
  ['frontShocks', 'shocks (front)'], ['rearShocks', 'shocks (rear)'],
  ['frontSwayBar', 'sway bar (front)'], ['rearSwayBar', 'sway bar (rear)'],
  ['steeringRatio', 'steering ratio'], ['finalDrive', 'final drive'], ['gears', 'gear ratios'],
  ['frontTireGrip', 'tire grip (front)'], ['rearTireGrip', 'tire grip (rear)'], ['brakeBias', 'brake bias'],
  ['frontDownforce', 'downforce (front)'], ['rearDownforce', 'downforce (rear)'],
  ['ecu', 'ECU'], ['turbo', 'turbo'], ['nosDuration', 'nitrous'], ['nosTorque', 'nitrous torque'],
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
    (slider !== 'turbo' || (info.boost_max ?? 0) > 0) && (!slider.startsWith('nos') || (info.nitrous_max ?? 0) > 0);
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
