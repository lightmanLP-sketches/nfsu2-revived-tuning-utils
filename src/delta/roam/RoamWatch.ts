// Follows a car that drives freely, for whatever times it there: tells a drive that goes on from the
// game's reset, and both from what ends every drive: a jump on the map, a tow, another car.
import { distance } from '../DeltaGeometry';
import type { CarMessage } from '../DeltaMessage';
import type { RoamPlace } from './RoamGates';

/** m between two messages that no car drives */
const JUMP_METRES = 40;
/** m the game's reset puts a car at most: back on the road beside it */
const RESET_METRES = 200;
/** s: it moves the car in two or three goes */
const RESET_SECONDS = 1;
/** m between two messages that a car just put back does not drive */
const HOP_METRES = 10;

export interface CarPlace extends RoamPlace {
  time: number;
  speed: number;
  car: string;
  resets: number;
}

export interface CarStep {
  from: CarPlace;
  to: CarPlace;
  metres: number;
  /** the game put the car back on the road */
  isReset: boolean;
}

export function placeOf({ pos: [x, y, z], time, speed, carKey, events }: CarMessage): CarPlace {
  return { x, y, z: Number.isFinite(z) ? z : null, time, speed, car: carKey ?? '', resets: events?.resets ?? 0 };
}

/** Where and when a car was a share of the way through a step. */
export function placeWithin({ from, to }: Pick<CarStep, 'from' | 'to'>, share: number): CarPlace {
  const between = (a: number, b: number): number => a + (b - a) * share;
  return { ...to, x: between(from.x, to.x), y: between(from.y, to.y), time: between(from.time, to.time), speed: between(from.speed, to.speed) };
}

export class RoamWatch {
  private last: CarPlace | null = null;
  private resetAt = -Infinity;

  forget(): void {
    this.last = null;
  }

  /** The step since the last message; 'broken' when it is no drive, null for the first one. */
  next(message: CarMessage): CarStep | 'broken' | null {
    const { last } = this;
    const here = placeOf(message);
    this.last = here;
    if (!last) return null;
    const metres = distance(here.x, here.y, last.x, last.y);
    const isCounted = here.resets > last.resets;
    if (isCounted) this.resetAt = here.time;
    const isReset = isCounted || (metres > HOP_METRES && here.time >= this.resetAt && here.time - this.resetAt < RESET_SECONDS);
    if (here.time < last.time || here.car !== last.car || metres > (isReset ? RESET_METRES : JUMP_METRES)) {
      this.resetAt = -Infinity;
      return 'broken';
    }
    return { from: last, to: here, metres, isReset };
  }
}
