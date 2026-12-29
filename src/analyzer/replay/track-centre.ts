// The game's own road: its outline of the track is a centre line with a point every
// 25 m or more. Smoothed through those points it is the road's real course. It is only
// used when it is this track's outline and lies on the driven line. Recordings without an
// outline get the middle of the game's roads under the lap instead (game-tracks.ts), which
// is also where the road's width comes from: the outline has none.
import type { Run, Segment } from '../model';
import type { TrackOutline } from '../track-outline';
import { catmullRom } from './catmull-rom';
import { type GameTrack, gameTrack, mapByRoads, streetNetwork } from './game-tracks';
import { type DrivenPlace, type StreetStrip, cutStreets } from './street-piece';
import { LOST } from '../analysis/lost-ground';

export type CentrePoint = [x: number, y: number];

const MIN_POINTS = 4;
/** the outline has to lie this close (m) to the middle one of the checked samples */
const ON_THE_LINE_M = 20;
const CHECKED_SAMPLES = 40;
const SMOOTH_STEP_M = 2;
/** how far along the centre line a search starts looking, in points */
const NEARBY_POINTS = 80;
/** further than this from the nearby points: the line jumped, so all points are searched */
const LOST_M = 30;
/** the lap has to be on this share of the checked places on the game's roads */
const ON_THE_ROADS = 0.8;
/** between two points of a centre line made from the roads (m) */
const ROAD_POINT_M = 20;

function smooth(points: CentrePoint[]): CentrePoint[] {
  const at = (i: number): CentrePoint => points[Math.max(0, Math.min(points.length - 1, i))];
  const out: CentrePoint[] = [];
  for (let i = 0; i < points.length - 1; i++) {
    const [p0, p1, p2, p3] = [at(i - 1), at(i), at(i + 1), at(i + 2)];
    const pieces = Math.max(2, Math.ceil(Math.hypot(p2[0] - p1[0], p2[1] - p1[1]) / SMOOTH_STEP_M));
    for (let piece = 0; piece < pieces; piece++) {
      const t = piece / pieces;
      out.push([catmullRom(p0[0], p1[0], p2[0], p3[0], t), catmullRom(p0[1], p1[1], p2[1], p3[1], t)]);
    }
  }
  return [...out, points[points.length - 1]];
}

/** Distance from a point to a piece of line. */
export function distanceToPiece(x: number, y: number, from: readonly number[], to: readonly number[]): { distance: number; along: number } {
  // asked for a hundred thousand times for one picture: no lists made on the way, and no Math.hypot
  const dx = to[0] - from[0];
  const dy = to[1] - from[1];
  const along = Math.max(0, Math.min(1, ((x - from[0]) * dx + (y - from[1]) * dy) / (dx * dx + dy * dy || 1)));
  const besideX = x - from[0] - along * dx;
  const besideY = y - from[1] - along * dy;
  return { distance: Math.sqrt(besideX * besideX + besideY * besideY), along };
}

/** Every track the take was on: one started before the race loads begins on another. */
const tracksOf = ({ c }: Pick<Run, 'c'>): Set<string> => {
  const tracks = new Set<string>();
  const column = c.track;
  if (!column) return tracks;
  for (let i = 0; i < column.length; i++) {
    const cell = column[i];
    if (cell !== null && cell !== '') tracks.add(String(cell));
  }
  return tracks;
};

function liesOn(line: CentrePoint[], lap: Segment): boolean {
  const distances = Array.from({ length: CHECKED_SAMPLES }, (_, k) => {
    const i = Math.floor((k * (lap.n - 1)) / (CHECKED_SAMPLES - 1));
    let nearest = Infinity;
    for (let j = 1; j < line.length; j++) nearest = Math.min(nearest, distanceToPiece(lap.c.pos_x[i], lap.c.pos_y[i], line[j - 1], line[j]).distance);
    return nearest;
  }).sort((a, b) => a - b);
  return distances[CHECKED_SAMPLES / 2] < ON_THE_LINE_M;
}

/** The direction to the left of a lap at one of its samples, over `reach` samples either way. */
function leftOf(lap: Segment, i: number, reach: number): [number, number] {
  const { pos_x: x, pos_y: y } = lap.c;
  const [a, b] = [Math.max(0, i - reach), Math.min(lap.n - 1, i + reach)];
  const length = Math.hypot(x[b] - x[a], y[b] - y[a]) || 1;
  return [-(y[b] - y[a]) / length, (x[b] - x[a]) / length];
}

/** The road across a lap at one of its samples. */
function roadAcross(track: GameTrack, lap: Segment, i: number): { sides: [number, number]; left: [number, number] } | null {
  // a few samples either way: at a standstill the lap has no direction
  const left = leftOf(lap, i, 5);
  if (!left[0] && !left[1]) return null;
  const sides = track.sides(lap.c.pos_x[i], lap.c.pos_y[i], lap.c.pos_z?.[i] ?? null, left[0], left[1]);
  return sides && { sides, left };
}

/** The share of the checked places of a lap where this map has a road. */
function shareOnRoads(track: GameTrack, lap: Segment): number {
  const found = Array.from({ length: CHECKED_SAMPLES }, (_, k) => roadAcross(track, lap, Math.floor((k * (lap.n - 1)) / (CHECKED_SAMPLES - 1))));
  return found.filter(Boolean).length / CHECKED_SAMPLES;
}

/** The middle of the road under a lap, for recordings that carry no outline. */
function middleOfRoads(track: GameTrack, lap: Segment): CentrePoint[] {
  const middles: CentrePoint[] = [];
  let next = 0;
  for (let i = 0; i < lap.n; i++) {
    if (lap.d[i] < next || lap.offTrack?.[i] === LOST) continue;
    const across = roadAcross(track, lap, i);
    if (!across) continue;
    const middle = (across.sides[0] + across.sides[1]) / 2;
    middles.push([lap.c.pos_x[i] + across.left[0] * middle, lap.c.pos_y[i] + across.left[1] * middle]);
    next = lap.d[i] + ROAD_POINT_M;
  }
  // where a second road joins or leaves, the middle steps sideways: soften it
  const at = (i: number): CentrePoint => middles[Math.max(0, Math.min(middles.length - 1, i))];
  return middles.map((point, i): CentrePoint => [(at(i - 1)[0] + 2 * point[0] + at(i + 1)[0]) / 4, (at(i - 1)[1] + 2 * point[1] + at(i + 1)[1]) / 4]);
}

/** m between the places of a drive that the streets around it are looked for at */
const DRIVEN_PLACE_M = 4;
/** half the road (m) where the car was beside every road of the network */
const NO_ROAD_HALF_M = 6;

/** The way a drive took, with the road under it. */
function drivenPlaces(track: GameTrack, lap: Segment): DrivenPlace[] {
  const places: DrivenPlace[] = [];
  let next = 0;
  for (let i = 0; i < lap.n; i++) {
    if (lap.d[i] < next || lap.offTrack?.[i] === LOST) continue;
    const left = leftOf(lap, i, 5);
    if (!left[0] && !left[1]) continue;
    const sides = roadAcross(track, lap, i)?.sides ?? [-NO_ROAD_HALF_M, NO_ROAD_HALF_M];
    places.push({ x: lap.c.pos_x[i], y: lap.c.pos_y[i], z: lap.c.pos_z?.[i] ?? 0, alongX: left[1], alongY: -left[0], right: sides[0], left: sides[1] });
    next = lap.d[i] + DRIVEN_PLACE_M;
  }
  return places;
}

type TrackCentreDeps = {
  ref: () => Segment | null;
  /** the recordings of the current route */
  runs: () => Run[];
};

export class TrackCentre {
  private piece: { lap: Segment | null; streets: StreetStrip[] } = { lap: null, streets: [] };
  private cache: { lap: Segment | null; runs: Run[]; points: CentrePoint[] | null; track: GameTrack | null } = {
    lap: null,
    runs: [],
    points: null,
    track: null,
  };

  constructor(private readonly deps: TrackCentreDeps) {}

  /** The smoothed centre line, a point every 2 m or less; null when this track's road is not known. */
  points(): CentrePoint[] | null {
    return this.current().points;
  }

  /** The numbers of the tracks the lap's recording was on. */
  tracks(): number[] {
    const run = this.deps.ref()?.run;
    return run ? [...tracksOf(run)].map(Number) : [];
  }

  /** The game's roads and barriers of this race; null on maps that are not the original game's. */
  gameTrack(): GameTrack | null {
    return this.current().track;
  }

  /** The city's streets around a free roam drive; none for a race, and where the city's network is not known. */
  streets(): StreetStrip[] {
    const { lap, track } = this.current();
    if (!lap || !track) return [];
    if (this.piece.lap !== lap) {
      const names = [...tracksOf(lap)];
      const network = lap.c.pos_z && names.length === 1 ? streetNetwork(Number(names[0])) : null;
      this.piece = { lap, streets: network ? cutStreets(network, drivenPlaces(track, lap)) : [] };
    }
    return this.piece.streets;
  }

  private current(): { lap?: Segment | null; points: CentrePoint[] | null; track: GameTrack | null } {
    const lap = this.deps.ref();
    if (!lap) return { points: null, track: null };
    const runs = this.deps.runs();
    const sameRuns = this.cache.lap === lap && this.cache.runs.length === runs.length && this.cache.runs.every((run, i) => run === runs[i]);
    if (!sameRuns) {
      const track = this.trackOf(lap);
      const outline = this.find(lap, runs);
      const middle = !outline && track ? middleOfRoads(track, lap) : [];
      this.cache = { lap, runs: [...runs], track, points: outline ?? (middle.length >= MIN_POINTS ? smooth(middle) : null) };
    }
    return this.cache;
  }

  private trackOf(lap: Segment): GameTrack | null {
    const names = lap.run ? tracksOf(lap.run) : new Set<string>();
    // older recordings do not say which track they are from; their course does
    if (!names.size) return mapByRoads((map) => shareOnRoads(map, lap), ON_THE_ROADS);
    for (const name of names) {
      const track = gameTrack(Number(name));
      if (track && shareOnRoads(track, lap) >= ON_THE_ROADS) return track;
    }
    return null;
  }

  private find(lap: Segment, runs: Run[]): CentrePoint[] | null {
    const tracks = lap.run ? tracksOf(lap.run) : new Set<string>();
    const isOurs = (outline: TrackOutline | null | undefined): outline is TrackOutline =>
      Boolean(outline) && (outline as TrackOutline).points.length >= MIN_POINTS
      && (!tracks.size || !(outline as TrackOutline).track || tracks.has((outline as TrackOutline).track));
    for (const { outline } of runs) {
      if (!isOurs(outline)) continue;
      const line = outline.closed ? [...outline.points, outline.points[0]] : outline.points;
      if (liesOn(line, lap)) return smooth(line);
    }
    return null;
  }

  /** The place on the line nearest to (x, y), between its points, with the index it was found at. */
  static onLine(points: CentrePoint[], x: number, y: number, hint: number | null): { point: CentrePoint; index: number } {
    const index = TrackCentre.nearest(points, x, y, hint);
    let best = Infinity;
    let point = points[index];
    for (const i of [index, index + 1]) {
      if (i < 1 || i >= points.length) continue;
      const [a, b] = [points[i - 1], points[i]];
      const { distance, along } = distanceToPiece(x, y, a, b);
      if (distance >= best) continue;
      best = distance;
      point = [a[0] + (b[0] - a[0]) * along, a[1] + (b[1] - a[1]) * along];
    }
    return { point, index };
  }

  /** The index of the point nearest to (x, y), looking around `hint` first. */
  static nearest(points: CentrePoint[], x: number, y: number, hint: number | null): number {
    const from = hint === null ? 0 : Math.max(0, hint - NEARBY_POINTS);
    const to = hint === null ? points.length : Math.min(points.length, hint + NEARBY_POINTS);
    let best = Infinity;
    let index = from;
    for (let i = from; i < to; i++) {
      const squared = (points[i][0] - x) ** 2 + (points[i][1] - y) ** 2;
      if (squared < best) {
        best = squared;
        index = i;
      }
    }
    return hint !== null && best > LOST_M ** 2 ? TrackCentre.nearest(points, x, y, null) : index;
  }
}
