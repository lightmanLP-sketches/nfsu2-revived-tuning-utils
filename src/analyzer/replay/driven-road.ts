// What the recordings themselves say about the road's width. The game gives its centre
// line only, but every sample has the car's place and the material under each wheel. So
// where a car was on the road, there is road; and where only its left or its right wheels
// were on something else, the road ends there on that side. Nothing here is guessed.
import type { RoadLine } from './road';
import { isAirSurface } from '../analysis/surfaces';
import { isOffRoad, offRoadSurfaces } from './road-surface';
import { distanceToPiece } from './track-centre';

/** half a car's width (m): from its middle, which is what a recording has, to its side */
export const CAR_HALF_M = 0.9;
const SEARCH_M = 30;
/** a sample further from the centre line than this is on another road */
const REACH_M = 40;
/** plenty to know a road, and it keeps many recordings fast */
const MOST_LAPS = 40;
const LEFT_WHEELS = [0, 2];
const RIGHT_WHEELS = [1, 3];

/** Per place along the centre line, metres sideways of it, left positive. NaN: no car was there on the road. */
export interface DrivenRoad {
  left: Float64Array;
  right: Float64Array;
  /** where a wheel found the road's end; infinite where none did */
  leftEnd: Float64Array;
  rightEnd: Float64Array;
}

/** The direction to the left of the road at each place. */
export function sidewaysOf(centre: readonly (readonly number[])[], isClosed: boolean, reach = 2): [number, number][] {
  const count = centre.length;
  const place = (i: number): number => (isClosed ? (i + count) % count : Math.max(0, Math.min(count - 1, i)));
  return centre.map((_, i) => {
    const [before, after] = [centre[place(i - reach)], centre[place(i + reach)]];
    const length = Math.hypot(after[0] - before[0], after[1] - before[1]) || 1;
    return [-(after[1] - before[1]) / length, (after[0] - before[0]) / length];
  });
}

/** The place on the centre line nearest to a point, looked for around place `near`. */
function nearestPlace(centre: readonly (readonly number[])[], near: number, reach: number, x: number, y: number): number {
  let best = Infinity;
  let place = near;
  for (let i = Math.max(1, near - reach); i <= Math.min(centre.length - 1, near + reach); i++) {
    const { distance, along } = distanceToPiece(x, y, centre[i - 1], centre[i]);
    if (distance < best) {
      best = distance;
      place = along < 0.5 ? i - 1 : i;
    }
  }
  return place;
}

/** `centre` has a point every `step` metres from `from` metres along the lap. */
export function drivenRoad(centre: readonly (readonly number[])[], sideways: readonly (readonly number[])[], laps: RoadLine[], from: number, step: number): DrivenRoad {
  const count = centre.length;
  const driven: DrivenRoad = {
    left: new Float64Array(count).fill(NaN), right: new Float64Array(count).fill(NaN),
    leftEnd: new Float64Array(count).fill(Infinity), rightEnd: new Float64Array(count).fill(-Infinity),
  };
  const used = laps.slice(0, MOST_LAPS);
  const loose = offRoadSurfaces(used);
  const reach = Math.max(3, Math.ceil(SEARCH_M / step));
  const until = from + (count - 1) * step;
  for (const { c, x: along, n, offTrack } of used) {
    const surfaceAt = (wheel: number, i: number): string => String(c['wheel_surface_' + wheel]?.[i] ?? '');
    const isLoose = (wheels: number[], i: number): boolean => wheels.some((wheel) => loose.has(surfaceAt(wheel, i)));
    for (let i = 0; i < n; i++) {
      if (along[i] < from - step || along[i] > until + step || c.pos_x[i] == null || offTrack?.[i]) continue;
      if ([...LEFT_WHEELS, ...RIGHT_WHEELS].every((wheel) => isAirSurface(surfaceAt(wheel, i)))) continue;
      const near = Math.max(0, Math.min(count - 1, Math.round((along[i] - from) / step)));
      const place = nearestPlace(centre, near, reach, c.pos_x[i], c.pos_y[i]);
      const offset = (c.pos_x[i] - centre[place][0]) * sideways[place][0] + (c.pos_y[i] - centre[place][1]) * sideways[place][1];
      if (Math.abs(offset) > REACH_M) continue;
      if (!isOffRoad(c, i, loose)) {
        driven.left[place] = Math.max(offset, Number.isNaN(driven.left[place]) ? -Infinity : driven.left[place]);
        driven.right[place] = Math.min(offset, Number.isNaN(driven.right[place]) ? Infinity : driven.right[place]);
        continue;
      }
      // half on the road: its end is under the car, on the side whose wheels left it
      const [isLeftOff, isRightOff] = [isLoose(LEFT_WHEELS, i), isLoose(RIGHT_WHEELS, i)];
      if (isLeftOff && !isRightOff) driven.leftEnd[place] = Math.min(driven.leftEnd[place], offset + CAR_HALF_M);
      if (isRightOff && !isLeftOff) driven.rightEnd[place] = Math.max(driven.rightEnd[place], offset - CAR_HALF_M);
    }
  }
  // a car that was on the road there knows better than the edge of another place beside it
  for (let i = 0; i < count; i++) {
    if (Number.isNaN(driven.left[i])) continue;
    driven.leftEnd[i] = Math.max(driven.leftEnd[i], driven.left[i] + CAR_HALF_M);
    driven.rightEnd[i] = Math.min(driven.rightEnd[i], driven.right[i] - CAR_HALF_M);
  }
  return driven;
}

/** Places nobody drove take the values of the nearest place somebody did; null when there is none at all. */
export function filled(values: Float64Array): Float64Array | null {
  const known = [...values.keys()].filter((i) => !Number.isNaN(values[i]));
  if (!known.length) return null;
  let next = 0;
  return values.map((value, i) => {
    if (!Number.isNaN(value)) return value;
    while (next + 1 < known.length && Math.abs(known[next + 1] - i) <= Math.abs(known[next] - i)) next++;
    return values[known[next]];
  });
}
