// The roads and barriers of the game's tracks and of the maps added to it, read from their
// track files by src/meta/scripts/game_tracks.py. The game's own code uses the same two
// widths per road point to tell how far a car is past the road's edge (0x401B70 in
// SPEED2.EXE).
import { inflateSync } from 'fflate';
import { GAME_MAPS } from './game-tracks-data';

/** Numbers as deflated, base64-encoded little-endian integers; see the script for their order. */
export interface GameMapData {
  /** the races held on this map */
  tracks: readonly number[];
  /** false for maps added to the game, whose road width is what the map's maker entered */
  isOriginal: boolean;
  roads: string;
  barriers: string;
  barriersOf: Readonly<Record<number, string>>;
  /** of a city: the track number of driving around in it, and where its streets meet (road, point, other road, other point) */
  freeRoam?: { track: number; joints: string };
}

/** A point of a road, metres; `left` and `right` are how far the road reaches from it, seen along the road. */
export interface RoadPoint {
  x: number;
  y: number;
  z: number;
  left: number;
  right: number;
}

/** A city's roads and the pairs of their points that meet. */
export interface StreetNetwork {
  roads: readonly (readonly RoadPoint[])[];
  joints: readonly (readonly [road: number, point: number, otherRoad: number, otherPoint: number])[];
  /** its roundabouts: the middle, and how far (m) the road round it is */
  rounds?: readonly (readonly [x: number, y: number, radius: number])[];
}

/**
 * Every place where the roads of a city's network lead round in a circle and stay on one level,
 * by the track number of its free roam: Bayview's fountain and one in Rockport.
 */
const ROUNDS: Readonly<Record<number, StreetNetwork['rounds']>> = { 4000: [[-326, -545, 41]], 6001: [[-1311, 1055, 49]] };

/** A piece of road between two of its points, metres; widths at both ends to the left and right of a to b. */
interface RoadPiece {
  ax: number;
  ay: number;
  az: number;
  bx: number;
  by: number;
  bz: number;
  left: [number, number];
  right: [number, number];
}
export type Barrier = readonly [x0: number, y0: number, x1: number, y1: number];

const PLACES_PER_M = 8;
const WIDTHS_PER_M = 4;
const NUMBERS_PER_POINT = 4;
const CELL_M = 64;
/** roads are looked for this far either side of a place */
const REACH_M = 45;
/** roads crossing more steeply than this (cosine) are side streets, not the road itself */
const ALONG = 0.6;
/** a road this far above or below is a bridge or a tunnel */
const HEIGHT_M = 7;
/** two roads this close side by side are one surface: a dual carriageway, a slip road */
const GAP_M = 1;
/** longer than any barrier */
const BARRIER_REACH_M = 250;
/** roads end and begin a little apart */
const JOINT_M = 2;

const bytesOf = (text: string): ArrayBuffer =>
  inflateSync(Uint8Array.from(atob(text), (character) => character.charCodeAt(0))).slice().buffer;

export function roadsOfMap(map: GameMapData): RoadPoint[][] {
  const numbers = new Int16Array(bytesOf(map.roads));
  const roads: RoadPoint[][] = [];
  let at = 0;
  while (at < numbers.length) {
    const count = numbers[at++];
    let [x, y, z] = [0, 0, 0];
    roads.push(Array.from({ length: count }, (_, i) => {
      const [stepX, stepY, stepZ, sides] = numbers.subarray(at + i * NUMBERS_PER_POINT, at + (i + 1) * NUMBERS_PER_POINT);
      [x, y, z] = [x + stepX, y + stepY, z + stepZ];
      return { x: x / PLACES_PER_M, y: y / PLACES_PER_M, z: z / PLACES_PER_M, left: (sides & 0xff) / WIDTHS_PER_M, right: ((sides >> 8) & 0xff) / WIDTHS_PER_M };
    }));
    at += count * NUMBERS_PER_POINT;
  }
  return roads;
}

const cities = new Map<number, StreetNetwork | null>();

/** The streets of a city by the track number of its free roam; null for a race and for maps that are no city. */
export function streetNetwork(track: number): StreetNetwork | null {
  const cached = cities.get(track);
  if (cached !== undefined) return cached;
  const map = GAME_MAPS.find(({ freeRoam }) => freeRoam?.track === track);
  let network: StreetNetwork | null = null;
  if (map?.freeRoam) {
    const numbers = new Uint16Array(bytesOf(map.freeRoam.joints));
    network = {
      rounds: ROUNDS[track],
      roads: roadsOfMap(map),
      joints: Array.from({ length: numbers.length / 4 }, (_, i): StreetNetwork['joints'][number] => [numbers[i * 4], numbers[i * 4 + 1], numbers[i * 4 + 2], numbers[i * 4 + 3]]),
    };
  }
  cities.set(track, network);
  return network;
}

/** cells to one side of the middle of a map, more than any map has */
const CELLS_ASIDE = 1 << 15;
const cellKey = (column: number, row: number): number => (column + CELLS_ASIDE) * 2 * CELLS_ASIDE + row + CELLS_ASIDE;

export class GameTrack {
  private readonly cells = new Map<number, RoadPiece[]>();
  readonly barriers: readonly Barrier[];
  readonly isOriginal: boolean;

  /** `track` null: its roads only, as the barriers belong to one race. */
  constructor(map: GameMapData, track: number | null, roads: readonly RoadPoint[][] = roadsOfMap(map)) {
    this.isOriginal = map.isOriginal;
    for (const points of roads) this.addRoad(points);
    const ends = new Int16Array(bytesOf(map.barriers));
    const used = track !== null && map.barriersOf[track] ? new Uint16Array(bytesOf(map.barriersOf[track])) : new Uint16Array();
    this.barriers = Array.from(used, (line): Barrier => {
      const [x0, y0, x1, y1] = ends.subarray(line * 4, line * 4 + 4);
      return [x0 / PLACES_PER_M, y0 / PLACES_PER_M, x1 / PLACES_PER_M, y1 / PLACES_PER_M];
    });
  }

  /** The same in steps, a road each. */
  static *inSteps(map: GameMapData, track: number | null): Generator<void, GameTrack> {
    const built = new GameTrack(map, track, []);
    yield;
    const roads = roadsOfMap(map);
    for (const points of roads) {
      yield;
      built.addRoad(points);
    }
    return built;
  }

  private addRoad(points: RoadPoint[]): void {
    for (let i = 1; i < points.length; i++) {
      const [a, b] = [points[i - 1], points[i]];
      this.addPiece({ ax: a.x, ay: a.y, az: a.z, bx: b.x, by: b.y, bz: b.z, left: [a.left, b.left], right: [a.right, b.right] });
    }
  }

  private addPiece(piece: RoadPiece): void {
    const cell = (value: number): number => Math.floor(value / CELL_M);
    const [x0, x1] = [Math.min(piece.ax, piece.bx) - REACH_M, Math.max(piece.ax, piece.bx) + REACH_M];
    const [y0, y1] = [Math.min(piece.ay, piece.by) - REACH_M, Math.max(piece.ay, piece.by) + REACH_M];
    for (let cx = cell(x0); cx <= cell(x1); cx++)
      for (let cy = cell(y0); cy <= cell(y1); cy++) {
        const key = cellKey(cx, cy);
        const list = this.cells.get(key);
        if (list) list.push(piece);
        else this.cells.set(key, [piece]);
      }
  }

  /**
   * The road across a place: from how many metres to its right (negative) to how many to its
   * left it reaches. `leftX`, `leftY` is the direction to the left, `offset` where on that
   * line a car was; null where the game has no road.
   */
  sides(x: number, y: number, z: number | null, leftX: number, leftY: number, offset = 0): [right: number, left: number] | null {
    const spans: [number, number][] = [];
    for (const piece of this.cells.get(cellKey(Math.floor(x / CELL_M), Math.floor(y / CELL_M))) ?? []) {
      const span = this.across(piece, x, y, z, leftX, leftY);
      if (span) spans.push(span);
    }
    spans.sort((a, b) => a[0] - b[0]);
    const joined: [number, number][] = [];
    for (const [from, to] of spans) {
      const last = joined[joined.length - 1];
      if (last && from <= last[1] + GAP_M) last[1] = Math.max(last[1], to);
      else joined.push([from, to]);
    }
    const away = ([from, to]: [number, number]): number => Math.max(from - offset, offset - to, 0);
    const nearest = joined.reduce<[number, number] | null>((best, span) => (!best || away(span) < away(best) ? span : best), null);
    return nearest;
  }

  /**
   * The part of a road's span that the race's barriers leave open to a car at `car`;
   * a barrier nearer than `room` to the car is one it drove past or through, and is ignored.
   */
  closed([right, left]: [number, number], x: number, y: number, leftX: number, leftY: number, car: number, room: number): [number, number] {
    let [from, to] = [right, left];
    for (const [x0, y0, x1, y1] of this.barriers) {
      if (Math.min(Math.abs(x0 - x), Math.abs(x1 - x)) > BARRIER_REACH_M) continue;
      // along the road from the place to each end: the barrier crosses here when the signs differ
      const [a, b] = [(x0 - x) * leftY - (y0 - y) * leftX, (x1 - x) * leftY - (y1 - y) * leftX];
      if (a * b > 0 || a === b) continue;
      const share = a / (a - b);
      const offset = (x0 + (x1 - x0) * share - x) * leftX + (y0 + (y1 - y0) * share - y) * leftY;
      if (offset > car + room) to = Math.min(to, offset);
      else if (offset < car - room) from = Math.max(from, offset);
    }
    return [from, to];
  }

  /** Where one piece of road crosses the sideways line through a place. */
  private across(piece: RoadPiece, x: number, y: number, z: number | null, leftX: number, leftY: number): [number, number] | null {
    const [dx, dy] = [piece.bx - piece.ax, piece.by - piece.ay];
    const length = Math.hypot(dx, dy);
    if (!length) return null;
    // forward is the left direction turned back a quarter
    const [forwardX, forwardY] = [leftY, -leftX];
    const along = (dx * forwardX + dy * forwardY) / length;
    if (Math.abs(along) < ALONG) return null;
    const share = ((x - piece.ax) * forwardX + (y - piece.ay) * forwardY) / (along * length);
    if (share < -JOINT_M / length || share > 1 + JOINT_M / length) return null;
    const at = Math.max(0, Math.min(1, share));
    if (z !== null && Math.abs(piece.az + (piece.bz - piece.az) * at - z) > HEIGHT_M) return null;
    const middle = (piece.ax + dx * share - x) * leftX + (piece.ay + dy * share - y) * leftY;
    if (Math.abs(middle) > REACH_M) return null;
    const width = (side: [number, number]): number => (side[0] + (side[1] - side[0]) * at) / Math.abs(along);
    const [left, right] = along > 0 ? [width(piece.left), width(piece.right)] : [width(piece.right), width(piece.left)];
    return [middle - right, middle + left];
  }
}

const known = new Map<number, GameTrack | null>();
let everyMap: GameTrack[] | null = null;

/**
 * The map whose roads fit best, for a recording that does not name its track: `fit` is the share
 * of the checked places that are on a map's roads, at least `least` of them have to be.
 */
export function mapByRoads(fit: (map: GameTrack) => number, least: number): GameTrack | null {
  everyMap ??= GAME_MAPS.map((map) => new GameTrack(map, null));
  const best = everyMap.map((map) => ({ map, share: fit(map) })).reduce((a, b) => (b.share > a.share ? b : a));
  return best.share >= least ? best.map : null;
}

const mapOf = (track: number): GameMapData | undefined => GAME_MAPS.find(({ tracks }) => tracks.includes(track));

/** The game's own roads for a race by its number; null when its map is not in the files. */
export function gameTrack(track: number): GameTrack | null {
  const cached = known.get(track);
  if (cached !== undefined) return cached;
  const map = mapOf(track);
  const found = map ? new GameTrack(map, track) : null;
  known.set(track, found);
  return found;
}

/** Reads a race's roads before they are asked for, in slices. */
export async function prepareGameTrack(track: number, pause: () => Promise<void>): Promise<void> {
  const map = mapOf(track);
  if (!map || known.has(track)) return;
  const steps = GameTrack.inSteps(map, track);
  let step = steps.next();
  while (!step.done) {
    await pause();
    step = steps.next();
  }
  known.set(track, step.value);
}
