// The game's own road: its outline of the track is a centre line with a point every
// 25 m or more. Smoothed through those points it is the road's real course. It is only
// used when it is this track's outline and lies on the driven line. The game gives no
// width (see context/formats/v4-blackbox.md `info_route_*` and the route message in
// context/game-docs/snapshots/2026-12-21/feeds.txt).
import type { Run, Segment } from '../model';
import type { TrackOutline } from '../track-outline';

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

/** Catmull-Rom through four neighbouring points, `t` from the second to the third. */
const between = (p0: number, p1: number, p2: number, p3: number, t: number): number =>
  0.5 * (2 * p1 + (p2 - p0) * t + (2 * p0 - 5 * p1 + 4 * p2 - p3) * t ** 2 + (3 * p1 - p0 - 3 * p2 + p3) * t ** 3);

function smooth(points: CentrePoint[]): CentrePoint[] {
  const at = (i: number): CentrePoint => points[Math.max(0, Math.min(points.length - 1, i))];
  const out: CentrePoint[] = [];
  for (let i = 0; i < points.length - 1; i++) {
    const [p0, p1, p2, p3] = [at(i - 1), at(i), at(i + 1), at(i + 2)];
    const pieces = Math.max(2, Math.ceil(Math.hypot(p2[0] - p1[0], p2[1] - p1[1]) / SMOOTH_STEP_M));
    for (let piece = 0; piece < pieces; piece++) {
      const t = piece / pieces;
      out.push([between(p0[0], p1[0], p2[0], p3[0], t), between(p0[1], p1[1], p2[1], p3[1], t)]);
    }
  }
  return [...out, points[points.length - 1]];
}

/** Distance from a point to a piece of line. */
export function distanceToPiece(x: number, y: number, [ax, ay]: readonly number[], [bx, by]: readonly number[]): { distance: number; along: number } {
  const [dx, dy] = [bx - ax, by - ay];
  const along = Math.max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy) / (dx * dx + dy * dy || 1)));
  return { distance: Math.hypot(x - ax - along * dx, y - ay - along * dy), along };
}

/** Every track the take was on: one started before the race loads begins on another. */
const tracksOf = (run: Run): Set<string> => new Set((run.c.track ?? []).filter((cell) => cell !== null && cell !== '').map(String));

function liesOn(line: CentrePoint[], lap: Segment): boolean {
  const distances = Array.from({ length: CHECKED_SAMPLES }, (_, k) => {
    const i = Math.floor((k * (lap.n - 1)) / (CHECKED_SAMPLES - 1));
    let nearest = Infinity;
    for (let j = 1; j < line.length; j++) nearest = Math.min(nearest, distanceToPiece(lap.c.pos_x[i], lap.c.pos_y[i], line[j - 1], line[j]).distance);
    return nearest;
  }).sort((a, b) => a - b);
  return distances[CHECKED_SAMPLES / 2] < ON_THE_LINE_M;
}

type TrackCentreDeps = {
  ref: () => Segment | null;
  /** the recordings of the current route */
  runs: () => Run[];
};

export class TrackCentre {
  private cache: { key: string; points: CentrePoint[] | null } = { key: '', points: null };

  constructor(private readonly deps: TrackCentreDeps) {}

  /** The smoothed centre line, a point every 2 m or less; null without an outline of this track. */
  points(): CentrePoint[] | null {
    const lap = this.deps.ref();
    if (!lap) return null;
    const runs = this.deps.runs();
    const key = [lap.key, lap.n, ...runs.map((run) => run.id)].join('|');
    if (this.cache.key !== key) this.cache = { key, points: this.find(lap, runs) };
    return this.cache.points;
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
