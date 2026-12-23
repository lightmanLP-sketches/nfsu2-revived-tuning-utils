// Where a corner bends most, and how each lap's apex compares with it.
//
// The bend is measured on the game's own road when the recordings carry its outline,
// otherwise on the reference lap's line. Every corner has its tightest points (one per
// bend of an S-bend); an apex is judged only in a one-way corner with one clear apex.
import type { AtQuery, DetailQuery } from '../contracts';
import type { Corner, Segment } from '../model';
import type { createRoad } from '../replay/road';
import { type CentrePoint, TrackCentre } from '../replay/track-centre';

export type Side = 'left' | 'right';
export interface TightPoint {
  /** metres along the lap */
  at: number;
  side: Side;
}
export interface Apex {
  /** metres past the corner's tightest point; negative before it */
  offset: number;
  /** null when no verdict is fair: a gentle bend, or a line that did not take this apex */
  verdict: 'early' | 'on' | 'late' | null;
  measuredOn: 'road' | 'line';
}

const STEP_M = 2;
/** the bend at a point of the road is measured over this many points either side (2 m each) */
const ROAD_REACH = 6;
const LINE_REACH_M = 8;
/** a corner that turns for longer than this has no single apex */
const LONGEST_SINGLE_M = 160;
const LONGEST_HAIRPIN_M = 240;
const HAIRPIN_DEG = 120;
const GENTLEST_JUDGED_DEG = 40;
const SURE_M = 40;
const ON_APEX_M = 8;
const MOST_POINTS = 3;
const CLOSEST_POINTS_M = 30;

type GeometryDeps = {
  ref: () => Segment | null;
  len: () => number;
  road: ReturnType<typeof createRoad>;
  at: AtQuery;
  detail: DetailQuery;
};

/** The signed angle from one direction to another, radians; positive to the left. */
const turnBetween = ([ax, ay]: readonly number[], [bx, by]: readonly number[]): number => Math.atan2(ax * by - ay * bx, ax * bx + ay * by);
const strongest = <T extends { bend: number }>(list: T[]): T => list.reduce((a, b) => (Math.abs(b.bend) > Math.abs(a.bend) ? b : a));

interface BendPoint {
  at: number;
  bend: number;
}
interface BendPart extends BendPoint {
  start: number;
  end: number;
}

export class CornerGeometry {
  private cache = { key: '', tightest: new Map<string, TightPoint[]>() };

  constructor(private readonly deps: GeometryDeps) {}

  /** The bend at every step of a stretch, positive to the left. */
  private bends(from: number, to: number): BendPoint[] {
    const { road, len } = this.deps;
    const centre = road.gameRoad();
    const points: BendPoint[] = [];
    let hint: number | null = null;
    for (let at = Math.max(0, from); at <= Math.min(len(), to); at += STEP_M) {
      if (!centre) {
        points.push({ at, bend: turnBetween(road.refHeading(at - LINE_REACH_M, 4), road.refHeading(at + LINE_REACH_M, 4)) });
        continue;
      }
      const frame = road.refFrame(at);
      const k: number = TrackCentre.nearest(centre, frame.x, frame.y, hint);
      hint = k;
      points.push({ at, bend: bendOf(centre, k) });
    }
    return points;
  }

  /** Every tightest point of a corner: one per bend, a second one the same way only when it is nearly as tight. */
  tightest(corner: Corner): TightPoint[] {
    const key = [this.deps.ref()?.key, this.deps.len(), this.deps.road.gameRoad()?.length ?? 0].join('|');
    if (this.cache.key !== key) this.cache = { key, tightest: new Map() };
    const id = corner.a + ':' + corner.b;
    let points = this.cache.tightest.get(id);
    if (!points) this.cache.tightest.set(id, (points = this.findTightest(corner)));
    return points;
  }

  private findTightest(corner: Corner): TightPoint[] {
    const [from, to] = corner.core ?? [corner.a, corner.b];
    const points = this.bends(from, to);
    if (!points.length) return [];
    const parts = bendParts(points);
    if (!parts.length) return [];
    const main = strongest(parts);
    const peak = Math.abs(main.bend);
    const worth = parts
      .filter((part) => part === main || Math.abs(part.bend) >= peak * (Math.sign(part.bend) === Math.sign(main.bend) ? 0.7 : 0.45))
      .sort((a, b) => Math.abs(b.bend) - Math.abs(a.bend));
    const kept: BendPart[] = [];
    for (const part of worth) if (kept.every((other) => Math.abs(other.at - part.at) >= CLOSEST_POINTS_M)) kept.push(part);
    return kept
      .slice(0, MOST_POINTS)
      .sort((a, b) => a.at - b.at)
      .map((part) => ({ at: part.at, side: part.bend > 0 ? 'left' : 'right' }));
  }

  /** A lap's apex in a corner against the corner's tightest point; null where there is no single apex to judge. */
  apexOf(lap: Segment, corner: Corner): Apex | null {
    const { side, core, turn = 0 } = corner;
    if (!side || !core || corner.manual || core[1] - core[0] > (turn >= HAIRPIN_DEG ? LONGEST_HAIRPIN_M : LONGEST_SINGLE_M)) return null;
    const bends = this.bends(core[0], core[1]);
    if (!bends.length) return null;
    const tightest = strongest(bends).at;
    const centre = this.deps.road.gameRoad();
    const own = centre ? this.closestToInside(lap, core, side, tightest, centre) : (this.deps.detail(lap, corner.a, corner.b)?.apex ?? null);
    if (own === null) return null;
    const offset = own - tightest;
    const isFair = turn >= GENTLEST_JUDGED_DEG && Math.abs(offset) <= SURE_M;
    const word = offset < -ON_APEX_M ? 'early' : offset > ON_APEX_M ? 'late' : 'on';
    return { offset, verdict: isFair ? word : null, measuredOn: centre ? 'road' : 'line' };
  }

  /** Where the lap's line comes closest to the inside of the bend, measured from the road's middle. */
  private closestToInside(lap: Segment, core: [number, number], side: Side, tightest: number, centre: CentrePoint[]): number | null {
    const { road, len, at } = this.deps;
    const inside = side === 'left' ? -1 : 1;
    let best = -Infinity;
    let where: number | null = null;
    let hint: number | null = null;
    for (let x = Math.max(0, core[0] - 15, tightest - 50); x <= Math.min(len(), core[1] + 15, tightest + 50); x += STEP_M) {
      const [px, py] = [at(lap, lap.c.pos_x, x), at(lap, lap.c.pos_y, x)];
      if (px == null || py == null) continue;
      const frame = road.refFrame(x);
      const k: number = TrackCentre.nearest(centre, frame.x, frame.y, hint);
      hint = k;
      const offset = inside * ((px - centre[k][0]) * frame.nx + (py - centre[k][1]) * frame.ny);
      if (offset > best) {
        best = offset;
        where = x;
      }
    }
    return where;
  }
}

function bendOf(centre: CentrePoint[], k: number): number {
  const [before, here, after] = [centre[Math.max(0, k - ROAD_REACH)], centre[k], centre[Math.min(centre.length - 1, k + ROAD_REACH)]];
  return turnBetween([here[0] - before[0], here[1] - before[1]], [after[0] - here[0], after[1] - here[1]]);
}

/** Stretches bending one way past a third of the sharpest bend, each with its sharpest spot; close ones of one way joined. */
function bendParts(points: BendPoint[]): BendPart[] {
  const least = Math.max(0.02, Math.abs(strongest(points).bend) * 0.35);
  const parts: BendPart[] = [];
  let isOpen = false;
  for (const point of points) {
    if (Math.abs(point.bend) < least) {
      isOpen = false;
      continue;
    }
    const last = parts[parts.length - 1];
    const isSameWay = last && Math.sign(last.bend) === Math.sign(point.bend);
    if (isSameWay && (isOpen || point.at - last.end < 40)) {
      last.end = point.at;
      if (Math.abs(point.bend) > Math.abs(last.bend)) Object.assign(last, { at: point.at, bend: point.bend });
    } else parts.push({ ...point, start: point.at, end: point.at });
    isOpen = true;
  }
  return parts;
}
