// The timing gates of free roam: lines across the streets that never change, so everyone's
// stretches begin and end at the same places. src/meta/scripts/roam_gates.py puts them there.
import { ROAM_CITIES } from './gates-data';

const NUMBERS_PER_GATE = 5;
const CELL_METRES = 100;
/** m of height within which a car is on the gate's street and not on the one above or below */
const LEVEL_METRES = 5;

export interface RoamPlace {
  x: number;
  y: number;
  z: number | null;
}

export interface GateCrossing {
  /** The gate and the way it was crossed: its city, its middle in whole metres, and + or -. */
  key: string;
  /** The same gate, whichever way it is crossed. */
  gate: string;
  /** How far between the two places the gate is, 0 to 1. */
  share: number;
}

interface Gate {
  name: string;
  right: readonly [number, number];
  left: readonly [number, number];
  z: number;
}

export class RoamGates {
  private readonly cells = new Map<string, Gate[]>();
  readonly count: number;

  /** `prefix` tells gates of different cities apart that are at the same place in their own */
  constructor(numbers: readonly number[], prefix = '') {
    this.count = numbers.length / NUMBERS_PER_GATE;
    for (let at = 0; at < numbers.length; at += NUMBERS_PER_GATE) {
      const [x1, y1, x2, y2, z] = numbers.slice(at, at + NUMBERS_PER_GATE);
      const gate: Gate = { name: prefix + Math.round((x1 + x2) / 2) + ',' + Math.round((y1 + y2) / 2), right: [x1, y1], left: [x2, y2], z };
      for (let column = RoamGates.cellOf(Math.min(x1, x2)); column <= RoamGates.cellOf(Math.max(x1, x2)); column++)
        for (let row = RoamGates.cellOf(Math.min(y1, y2)); row <= RoamGates.cellOf(Math.max(y1, y2)); row++) {
          const key = column + ',' + row;
          const cell = this.cells.get(key);
          if (cell) cell.push(gate);
          else this.cells.set(key, [gate]);
        }
    }
  }

  private static cellOf(metres: number): number {
    return Math.floor(metres / CELL_METRES);
  }

  /** The first gate crossed between two places, if any. */
  crossed(from: RoamPlace, to: RoamPlace): GateCrossing | null {
    let first: GateCrossing | null = null;
    const looked = new Set<Gate>();
    for (const { x, y } of [from, to])
      for (const gate of this.cells.get(RoamGates.cellOf(x) + ',' + RoamGates.cellOf(y)) ?? []) {
        if (looked.has(gate)) continue;
        looked.add(gate);
        const crossing = RoamGates.crossing(gate, from, to);
        if (crossing && (!first || crossing.share < first.share)) first = crossing;
      }
    return first;
  }

  private static crossing(gate: Gate, from: RoamPlace, to: RoamPlace): GateCrossing | null {
    if (to.z !== null && Math.abs(to.z - gate.z) > LEVEL_METRES) return null;
    const [moveX, moveY] = [to.x - from.x, to.y - from.y];
    const [lineX, lineY] = [gate.left[0] - gate.right[0], gate.left[1] - gate.right[1]];
    const across = moveX * lineY - moveY * lineX;
    if (!across) return null;
    const [offsetX, offsetY] = [gate.right[0] - from.x, gate.right[1] - from.y];
    const share = (offsetX * lineY - offsetY * lineX) / across;
    const along = (offsetX * moveY - offsetY * moveX) / across;
    // a car that stops right on the line crosses it once: with the step that leaves it behind
    if (share < 0 || share >= 1 || along < 0 || along > 1) return null;
    return { key: gate.name + (across > 0 ? '+' : '-'), gate: gate.name, share };
  }
}

/** A city that can be driven freely. */
export interface RoamCity {
  /** the feed's `map` */
  city: string;
  /** the feed's `track` in its free roam; its races have numbers of their own */
  track: number;
  /** per gate the x and y of its right end, of its left end, and its height, in whole metres */
  gates: readonly number[];
}

/** Its gates are called by their place alone: they were there before the other cities had any. */
const FIRST_CITY = 'bayview';
const known = new Map<RoamCity, RoamGates>();

/** The gates of the city that is driven in, or null for one whose streets are not known here. */
export function gatesOf(map: unknown, track: unknown): RoamGates | null {
  // a city's own race tracks can be driven in free roam too: other ground with another number
  const number = track === undefined || track === null || track === '' ? 0 : Number(track);
  const found = ROAM_CITIES.find((each) => (!map || each.city === map) && (number ? each.track === number : each.city === map));
  if (!found) return null;
  const gates = known.get(found) ?? new RoamGates(found.gates, found.city === FIRST_CITY ? '' : found.city + ':');
  known.set(found, gates);
  return gates;
}
