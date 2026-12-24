// Where a lap was against the edges of the game's own road: how long the car was past
// them, and how close it came to the inside of a corner. Only on tracks whose road is in
// the game's files (replay/game-tracks.ts); everything here is null elsewhere.
//
// The game's widths and the surface under a wheel are two different things: the sidewalk at
// a junction lies inside the widths, a kerb outside them can be road. So the edge is
// counted for the middle of the car, which is also how the game itself uses the widths.
import type { AtQuery } from '../contracts';
import type { Corner, Segment } from '../model';
import { CAR_HALF_M } from '../replay/driven-road';
import type { GameTrack } from '../replay/game-tracks';
import type { createRoad } from '../replay/road';
import type { TightPoint } from './corner-geometry';

export interface PastEdge {
  seconds: number;
  times: number;
}

/** the car is looked at this often (s) */
const LOOK_S = 0.1;
/** a pause in the recording does not count as driving */
const LONGEST_SAMPLE_S = 0.25;
/** touching the edge for less than this is not a time past it (s) */
const SHORTEST_S = 0.2;
/** the inside edge is looked for this far (m) either side of a corner's tightest point */
const APEX_REACH_M = 25;
const APEX_STEP_M = 1;
/** at junctions the game's edge jumps for a few metres: the middle value over this stretch either side counts */
const SPIKE_M = 6;
const SPIKE_STEP_M = 2;
/** a barrier nearer than this to the car is one it drove past */
const BARRIER_ROOM_M = 1;

type RoadEdgesDeps = {
  ref: () => Segment | null;
  at: AtQuery;
  road: Pick<ReturnType<typeof createRoad>, 'gameTrack' | 'refFrame'>;
  tightest: (corner: Corner) => TightPoint[];
};

const middleOf = (values: number[]): number => values.sort((a, b) => a - b)[values.length >> 1];

export class RoadEdges {
  private cache = { key: '', past: new WeakMap<Segment, { past: PastEdge | null }>() };

  constructor(private readonly deps: RoadEdgesDeps) {}

  /** How long, and how often, the middle of the car was past the road's edge. */
  past(lap: Segment): PastEdge | null {
    const key = String(this.deps.ref()?.key);
    if (this.cache.key !== key) this.cache = { key, past: new WeakMap() };
    let found = this.cache.past.get(lap);
    if (!found) this.cache.past.set(lap, (found = { past: this.measurePast(lap) }));
    return found.past;
  }

  private measurePast(lap: Segment): PastEdge | null {
    const track = this.deps.road.gameTrack();
    if (!track || !lap.c.pos_x) return null;
    const spells: number[] = [];
    let wasPast = false;
    for (let i = 1, before = 0; i < lap.n; i++) {
      const seconds = lap.t[i] - lap.t[before];
      if (seconds < LOOK_S) continue;
      before = i;
      const isPast = this.isPast(track, lap, i);
      if (isPast && wasPast) spells[spells.length - 1] += Math.min(LONGEST_SAMPLE_S, seconds);
      else if (isPast) spells.push(Math.min(LONGEST_SAMPLE_S, seconds));
      wasPast = isPast;
    }
    const counted = spells.filter((seconds) => seconds >= SHORTEST_S);
    return { seconds: counted.reduce((sum, seconds) => sum + seconds, 0), times: counted.length };
  }

  private isPast(track: GameTrack, lap: Segment, i: number): boolean {
    const { c } = lap;
    const { nx, ny } = this.deps.road.refFrame(lap.x[i]);
    const sides = track.sides(c.pos_x[i], c.pos_y[i], c.pos_z?.[i] ?? null, -nx, -ny);
    return sides !== null && (sides[0] > 0 || sides[1] < 0);
  }

  /**
   * How near the car's side came to the inside edge of the road (or the barrier in front of
   * it) at each tightest point of a corner, in metres; below 0 it hung over it. Null for a
   * point where the game has no road or the lap has no line.
   */
  insideGaps(lap: Segment, corner: Corner): (number | null)[] {
    const track = this.deps.road.gameTrack();
    if (!track) return [];
    return this.deps.tightest(corner).map(({ at: apex, side }) => {
      let nearest: number | null = null;
      const sideways = side === 'left' ? 1 : -1;
      const edges = new Map<number, number | null>();
      const edgeAt = (metres: number): number | null => {
        if (!edges.has(metres)) edges.set(metres, this.edgeAt(track, lap, metres, sideways));
        return edges.get(metres) ?? null;
      };
      for (let metres = apex - APEX_REACH_M; metres <= apex + APEX_REACH_M; metres += APEX_STEP_M) {
        const gap = this.gapAt(lap, metres, sideways, edgeAt);
        if (gap !== null && (nearest === null || gap < nearest)) nearest = gap;
      }
      return nearest === null ? null : nearest - CAR_HALF_M;
    });
  }

  /** From the middle of the car to the edge on one side (1 left, -1 right). */
  private gapAt(lap: Segment, metres: number, side: 1 | -1, edgeAt: (metres: number) => number | null): number | null {
    const car = this.offsetOf(lap, metres);
    if (car === null) return null;
    const edges: number[] = [];
    for (let away = -SPIKE_M; away <= SPIKE_M; away += SPIKE_STEP_M) {
      const edge = edgeAt(metres + away);
      if (edge !== null) edges.push(edge);
    }
    return edges.length ? side * (middleOf(edges) - car) : null;
  }

  /** Metres to the left of the reference line. */
  private offsetOf(lap: Segment, metres: number): number | null {
    const { at, road } = this.deps;
    const [x, y] = [at(lap, lap.c.pos_x, metres), at(lap, lap.c.pos_y, metres)];
    if (x == null || y == null) return null;
    const frame = road.refFrame(metres);
    return -((x - frame.x) * frame.nx + (y - frame.y) * frame.ny);
  }

  /** The road's edge on one side of a lap's line, in metres to the left of the reference line. */
  private edgeAt(track: GameTrack, lap: Segment, metres: number, side: 1 | -1): number | null {
    const { at, road } = this.deps;
    const [x, y] = [at(lap, lap.c.pos_x, metres), at(lap, lap.c.pos_y, metres)];
    const offset = this.offsetOf(lap, metres);
    if (x == null || y == null || offset === null) return null;
    const { nx, ny } = road.refFrame(metres);
    const sides = track.sides(x, y, lap.c.pos_z ? at(lap, lap.c.pos_z, metres) : null, -nx, -ny);
    return sides && offset + track.closed(sides, x, y, -nx, -ny, 0, BARRIER_ROOM_M)[side === 1 ? 1 : 0];
  }
}
