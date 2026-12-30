// The road under the replay, the corner close-ups and the track maps: one smooth grey
// band. On the original game's tracks it has the game's own width (game-tracks.ts). On other
// maps it follows the game's outline of the track, solid where cars drove on the road
// (driven-road.ts) and faint where its width is only assumed; without an outline it follows
// the laps. It always holds every line that was driven on the road. Also the reference-lap
// frame used to widen lines without letting them fold over in a tight bend.
import { hex6 } from '../theme/themes';
import type { AtQuery, CanvasText } from '../contracts';
import type { Channel, NumericChannel, Segment, Settings, ThemePalette } from '../model';
import { CAR_HALF_M, drivenRoad, filled, sidewaysOf } from './driven-road';
import { isOffRoad, offRoadSurfaces } from './road-surface';
import type { Barrier } from './game-tracks';
import { catmullRom } from './catmull-rom';
import { TrackCentre, distanceToPiece } from './track-centre';

export interface RoadCols {
  edge: string;
  fill: string;
  mark: string;
}
export interface RoadFrame {
  x: number;
  y: number;
  tx: number;
  ty: number;
  nx: number;
  ny: number;
}
/** [x, y, extra width in metres; ROAD_M is added on top] */
export type BandPoint = [number, number, number];
/** A street beside the road, all of it as pale: 0 is the road's own colour, 1 what is behind the picture. */
export interface StreetBand {
  fade: number;
  points: BandPoint[];
}
interface StreetsBeside {
  bands: readonly StreetBand[];
  /** what they fade into: the colour behind the picture */
  paper: string;
}
/** The columns the road actually reads: a real lap's columns or a generated line's two channels. */
export interface RoadLineColumns {
  [name: string]: Channel | undefined;
  pos_x: NumericChannel;
  pos_y: NumericChannel;
}
/** Anything the road has to hold: a lap, or the ideal line in the shape of one. */
export interface RoadLine {
  key: string;
  n: number;
  x: number[];
  c: RoadLineColumns;
  offTrack?: Uint8Array | null;
  win?: { a: number; b: number };
}
/** The road as drawn: `driven` is the part of it where cars were on the road; null when that is all of it. */
export interface RoadBand {
  whole: BandPoint[];
  driven: BandPoint[] | null;
}
type Screen = readonly [x: number, y: number, width: number, height: number];
type ToScreen = (x: number, y: number) => [number, number];

export const ROAD_M = 15;
export const SPREAD_M = 15;
/** half the width assumed where no recording says more: the game gives the centre line, not the width */
export const GAME_HALF_M = 8;
/** how far inside the road's edge a driven point sits (m); the line's thickness is added when drawing */
const HOLD_M = 0.6;
/** the most room to the edge (m) that lines spread apart keep */
const ROOM_KEPT_M = 1.5;
/** a point further from the road than this is somewhere else, not wide */
const GAME_ROAD_REACH_M = 40;
const LAP_ROAD_REACH_M = 80;
/** the edges are widened and softened over this much road */
const SMOOTH_M = 14;
const SEARCH_M = 30;
const CACHED_BANDS = 40;
/** the stretch of road looked at to find its edges at one place */
const EDGE_REACH_M = 40;
const EDGE_STEP_M = 4;
/** between the places of the road on a map of the whole track */
const MAP_STEP_M = 5;
/** the game's own width is used when it is known for this share of the places */
const MOSTLY = 0.9;
/** the road's outline has a point about this often on the screen */
const PIECE_PX = 5;
const MOST_PIECES = 12;
/** closer than this on screen, band points are skipped before smoothing: at a whole-track zoom 5 m is under a pixel */
const SCREEN_STEP_PX = 3;
/** the most sideways step (m) between a car and the barrier that closes the road beside it */
const BARRIER_ROOM_M = 1;
const BARRIER_COLOUR = '#ff5a36';
/** from this thickness barriers are drawn striped */
const STRIPED_PX = 4;
/** the inner edge of a bend may get this much shorter than the middle line before it counts as tight */
const GENTLE = 0.6;
/** how far beside the screen a road still is drawn, and how many points further each stretch of it goes */
const OFF_SCREEN_PX = 40;
const MORE_POINTS = 2;
/** how much of the page shows through the part of the road that is only assumed */
const FAINT = 0.55;

const blend = (colour: string, other: string, share: number): string => {
  const [a, b] = [hex6(colour), hex6(other)];
  const channel = (from: number): string => {
    const [x, y] = [parseInt(a.slice(from, from + 2), 16), parseInt(b.slice(from, from + 2), 16)];
    return Math.round(x + (y - x) * share).toString(16).padStart(2, '0');
  };
  return '#' + channel(1) + channel(3) + channel(5);
};

export interface RoadDeps {
  ref: () => Segment;
  len: () => number;
  at: AtQuery;
  S: () => Settings;
  theme: () => ThemePalette;
  /** the game's own road, when the recordings carry it */
  centre?: TrackCentre;
  /** every lap of the route: they know more of the road than the few on the screen */
  laps?: () => RoadLine[];
}

export function createRoad(deps: RoadDeps) {
  const { ref, len, at, S, theme } = deps;
  const gameRoad = () => deps.centre?.points() ?? null;
  interface BandEntry {
    ref: Segment;
    laps: RoadLine[];
    a: number;
    b: number;
    step: number;
    mult: number;
    gameRoad: readonly (readonly number[])[] | null;
    routeLaps: RoadLine[];
    band: RoadBand;
  }
  const bandCache: BandEntry[] = [];
  const sameLines = (a: readonly RoadLine[], b: readonly RoadLine[]): boolean => {
    if (a.length !== b.length) return false;
    for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) return false;
    return true;
  };
  const lineCache: { lap: RoadLine; a: number; b: number; step: number; mult: number; ref: RoadLine | null; points: BandPoint[] }[] = [];
  let barrierCache: { key: string; track: unknown; list: { ends: Barrier; metres: number }[] } = { key: '', track: null, list: [] };

  function roadCols(): RoadCols {
    const s = S();
    if (s.theme === 'custom' && s.custom)
      return {
        edge: hex6(s.custom.colors.line),
        fill: hex6(s.custom.colors.panel),
        mark: hex6(s.custom.colors.dim),
      };
    const by: Record<string, RoadCols> = {
      claude: { edge: '#8f877b', fill: '#353330', mark: '#e8dccb' },
      menu: { edge: '#8d9288', fill: '#2b2d29', mark: '#bfc4b9' },
      min: { edge: '#8b929f', fill: '#2a2f38', mark: '#c3c9d4' },
      retro: { edge: '#b057ff', fill: '#2e1450', mark: '#ff9df0' },
      digi: { edge: '#2b7486', fill: '#0b1a20', mark: '#00e5ff' },
      light: { edge: '#9ea6b4', fill: '#d3d7de', mark: '#ffffff' },
      ug: { edge: '#5f8f87', fill: '#31423f', mark: '#7ea39c' },
    };
    return by[s.theme] || { edge: '#6a7180', fill: '#3b404a', mark: '#767d8b' };
  }

  function strokePath(g: CanvasRenderingContext2D, pts: readonly (readonly number[])[]): void {
    g.beginPath();
    pts.forEach((p, i) => (i ? g.lineTo(p[0], p[1]) : g.moveTo(p[0], p[1])));
  }

  function refIdx(d: number): number {
    const R = ref();
    let lo = 0,
      hi = R.n - 1;
    while (lo < hi) {
      const m = (lo + hi) >> 1;
      if (R.d[m] < d) lo = m + 1;
      else hi = m;
    }
    return lo;
  }

  function refHeading(d: number, h: number): [number, number] {
    const R = ref(),
      P = R.c.pos_x,
      Q = R.c.pos_y,
      a = refIdx(d - h),
      b = Math.max(refIdx(d + h), Math.min(R.n - 1, a + 1)),
      a0 = Math.min(a, Math.max(0, b - 1));
    const tx = P[b] - P[a0],
      ty = Q[b] - Q[a0],
      l = Math.hypot(tx, ty) || 1;
    return [tx / l, ty / l];
  }

  function refFrame(d: number): RoadFrame {
    const R = ref(),
      P = R.c.pos_x,
      Q = R.c.pos_y,
      lo = refIdx(Math.max(0, Math.min(len(), d))),
      [tx, ty] = refHeading(d, 5),
      p = Math.max(0, lo - 1),
      f = (d - R.d[p]) / (R.d[lo] - R.d[p] || 1),
      u = Math.max(0, Math.min(1, f));
    return {
      x: P[p] + (P[lo] - P[p]) * u,
      y: Q[p] + (Q[lo] - Q[p]) * u,
      tx,
      ty,
      nx: ty,
      ny: -tx,
    };
  }

  /**
   * A point `x` metres along the lap, moved sideways so differences between lines show `mult`
   * times larger. No point moves more than SPREAD_M: small gaps get the full factor, lines
   * that are far apart anyway stay near each other and the road stays a road.
   */
  function spreadAt(px: number, py: number, x: number, mult: number): [number, number] {
    if (mult === 1) return [px, py];
    const r = refFrame(x),
      o = (px - r.x) * r.nx + (py - r.y) * r.ny;
    let m = SPREAD_M * Math.tanh(((mult - 1) * o) / SPREAD_M);
    // never past the middle of a tight bend, where a widened line would fold over itself
    const [ax, ay] = refHeading(x - 10, 4),
      [bx, by] = refHeading(x + 10, 4),
      turn = Math.acos(Math.max(-1, Math.min(1, ax * bx + ay * by)));
    if (turn > 0.05) {
      const R = 20 / turn,
        inside = Math.sign((bx - ax) * r.nx + (by - ay) * r.ny),
        room = 0.8 * R;
      if (Math.sign(o + m) === inside && Math.abs(o + m) > room) m = Math.abs(o) >= room ? 0 : inside * room - o;
    }
    return [px + r.nx * m, py + r.ny * m];
  }

  /** One lap's line between a and b; `mult` widens sideway differences smoothly. */
  function linePoints(s: RoadLine, a: number, b: number, step: number, mult = 1): BandPoint[] {
    // A whole-track line is asked for on every replay frame; it only changes when
    // the lap, the stretch or the widening setting does. Short queries (corner
    // close-ups ask one point at a time) skip the cache.
    const writable = b - a >= 50;
    const refLap = writable && mult !== 1 ? ref() : null;
    if (writable) {
      for (const entry of lineCache) {
        if (entry.lap === s && entry.a === a && entry.b === b && entry.step === step && entry.mult === mult && entry.ref === refLap) {
          return entry.points;
        }
      }
    }
    const out: BandPoint[] = [];
    for (let x = a; x <= b + 0.01; x += step) {
      const px = at(s, s.c.pos_x, x),
        py = at(s, s.c.pos_y, x);
      if (px == null || py == null) continue;
      out.push([...spreadAt(px, py, x, mult), x]);
    }
    if (writable) {
      if (lineCache.length >= 12) lineCache.shift();
      lineCache.push({ lap: s, a, b, step, mult, ref: refLap, points: out });
    }
    return out;
  }

  /** Every recorded point of the lines between a and b, as drawn, that was on the road. */
  function* pointsOnRoad(lines: RoadLine[], a: number, b: number, mult: number): Generator<BandPoint> {
    const surfaces = offRoadSurfaces(lines);
    for (const { c, x: along, n, offTrack } of lines)
      for (let i = 0; i < n; i++) {
        const x = along[i];
        if (x < a - 0.01 || x > b + 0.01 || c.pos_x[i] == null || offTrack?.[i] || isOffRoad(c, i, surfaces)) continue;
        yield [...spreadAt(c.pos_x[i], c.pos_y[i], x, mult), x];
      }
  }

  /** Widens each place to its widest neighbour and then softens, so the edges run smoothly. */
  function smoothEdge(values: Float64Array, step: number, widest: (a: number, b: number) => number = Math.max): Float64Array {
    const reach = Math.max(1, Math.round(SMOOTH_M / step));
    const around = (list: Float64Array, i: number): Float64Array => list.subarray(Math.max(0, i - reach), i + reach + 1);
    const wide = values.map((_, i) => around(values, i).reduce((a, b) => widest(a, b)));
    return wide.map((_, i) => {
      const near = around(wide, i);
      return near.reduce((sum, value) => sum + value, 0) / near.length;
    });
  }

  /** How far a point is from the band's centre line around place `i`, and the nearest place. */
  function distanceToBand(centre: readonly number[][], i: number, reach: number, x: number, y: number): [number, number] {
    let best = Infinity,
      place = i;
    for (let j = Math.max(1, i - reach); j <= Math.min(centre.length - 1, i + reach); j++) {
      const { distance, along } = distanceToPiece(x, y, centre[j - 1], centre[j]);
      if (distance < best) {
        best = distance;
        place = along < 0.5 ? j - 1 : j;
      }
    }
    return [best, place];
  }

  /** How much wider than `half` the road has to be at each place to hold every point. */
  function missingWidth(centre: number[][], half: (place: number) => number, points: Iterable<BandPoint>, a: number, step: number, reachMetres: number): Float64Array {
    const missing = new Float64Array(centre.length);
    const reach = Math.max(3, Math.ceil(SEARCH_M / step));
    for (const [x, y, along] of points) {
      const i = Math.max(0, Math.min(centre.length - 1, Math.round((along - a) / step)));
      const [distance, place] = distanceToBand(centre, i, reach, x, y);
      if (distance < reachMetres) missing[place] = Math.max(missing[place], distance + HOLD_M - half(place));
    }
    return smoothEdge(missing, step);
  }

  /** Softens a side of the road without moving it outward. */
  const softened = (values: Float64Array, step: number): Float64Array => {
    const reach = Math.max(1, Math.round(SMOOTH_M / step));
    return values.map((_, i) => {
      const near = values.subarray(Math.max(0, i - reach), i + reach + 1);
      return near.reduce((sum, value) => sum + value, 0) / near.length;
    });
  };

  /**
   * How far the game's road reaches to the right (negative) and to the left of points along
   * the lap; null where the game's files do not have this road. `left` is the direction to
   * the left at each point, `places` its metres along the lap.
   */
  function gameSides(centre: readonly (readonly number[])[], left: readonly (readonly number[])[], places: readonly number[]): [right: Float64Array, left: Float64Array] | null {
    const track = deps.centre?.gameTrack();
    if (!track) return null;
    const heights = ref().c.pos_z;
    const step = places.length > 1 ? (places[places.length - 1] - places[0]) / (places.length - 1) : 1;
    const found = centre.map(([x, y], i) => {
      const [leftX, leftY] = left[i];
      const lap = refFrame(places[i]);
      const car = (lap.x - x) * leftX + (lap.y - y) * leftY;
      const span = track.sides(x, y, heights ? at(ref(), heights, places[i]) : null, leftX, leftY, car);
      return span && track.closed(span, x, y, leftX, leftY, car, BARRIER_ROOM_M);
    });
    if (found.filter(Boolean).length < MOSTLY * found.length) return null;
    const side = (which: 0 | 1): Float64Array | null => {
      const values = filled(Float64Array.from(found, (span) => span?.[which] ?? NaN));
      return values && softened(softened(values, step), step);
    };
    const [toRight, toLeft] = [side(0), side(1)];
    return toRight && toLeft && [toRight, toLeft];
  }

  /**
   * How far each side of the road moves out so that it holds the lines spread by a line
   * difference: nothing where they still fit. A car keeps the room it had to the edge, up to
   * ROOM_KEPT_M, so one that used the whole road still looks like it.
   */
  function spreadGrowth(centre: readonly [number, number][], sideways: readonly (readonly number[])[], left: Float64Array, right: Float64Array, lines: RoadLine[], places: number[], step: number, mult: number): { left: Float64Array; right: Float64Array } {
    const [a, b] = [places[0], places[places.length - 1]];
    const reach = Math.max(3, Math.ceil(SEARCH_M / step));
    const grown = { left: new Float64Array(centre.length), right: new Float64Array(centre.length) };
    const offsetAt = (x: number, y: number, along: number): [offset: number, place: number] => {
      const i = Math.max(0, Math.min(centre.length - 1, Math.round((along - a) / step)));
      const [, place] = distanceToBand(centre, i, reach, x, y);
      return [(x - centre[place][0]) * sideways[place][0] + (y - centre[place][1]) * sideways[place][1], place];
    };
    const was = pointsOnRoad(lines, a, b, 1);
    for (const [x, y, along] of pointsOnRoad(lines, a, b, mult)) {
      const [ownX, ownY] = was.next().value as BandPoint;
      const [own, from] = offsetAt(ownX, ownY, along);
      const [offset, place] = offsetAt(x, y, along);
      const kept = (room: number): number => Math.max(HOLD_M, Math.min(ROOM_KEPT_M, room));
      grown.left[place] = Math.max(grown.left[place], offset + kept(left[from] - own) - left[place]);
      grown.right[place] = Math.max(grown.right[place], -offset + kept(right[from] + own) - right[place]);
    }
    const gentle = (values: Float64Array): Float64Array => softened(smoothEdge(values, step), step);
    return { left: gentle(grown.left), right: gentle(grown.right) };
  }

  /**
   * The band along the game's own road, at the game's width. Where that is not known each side
   * is the assumed width, wider where a car was on the road further out and narrower where a
   * wheel found the road's end. In steps, as a whole track takes a while.
   */
  function* gameBand(road: [number, number][], lines: RoadLine[], places: number[], step: number, mult: number): Generator<void, RoadBand> {
    let hint: number | null = null;
    const centre = places.map((x) => {
      const r = refFrame(x);
      const { point, index } = TrackCentre.onLine(road, r.x, r.y, hint);
      hint = index;
      return point;
    });
    yield;
    const [a, b] = [places[0], places[places.length - 1]];
    const sideways = sidewaysOf(centre, false);
    const real = gameSides(centre, sideways, places);
    yield;
    const known = drivenRoad(centre, sideways, real ? [] : deps.laps?.() ?? lines, a, step);
    const side = (driven: Float64Array, end: Float64Array, sign: 1 | -1): Float64Array =>
      softened(driven.map((offset, i) => Math.min(sign * end[i], Math.max(GAME_HALF_M, Number.isNaN(offset) ? 0 : sign * offset + CAR_HALF_M))), step);
    const left = real ? real[1] : side(known.left, known.leftEnd, 1);
    const right = real ? real[0].map((offset) => -offset) : side(known.right, known.rightEnd, -1);
    const grown = mult === 1 ? null : spreadGrowth(centre, sideways, left, right, lines, places, step, mult);
    const [toLeft, toRight] = grown ? [left.map((side, i) => side + grown.left[i]), right.map((side, i) => side + grown.right[i])] : [left, right];
    const band = centre.map(([x, y], i): BandPoint => {
      const shift = (toLeft[i] - toRight[i]) / 2;
      return [x + sideways[i][0] * shift, y + sideways[i][1] * shift, toLeft[i] + toRight[i] - ROAD_M];
    });
    yield;
    const extra = missingWidth(band, (i) => (ROAD_M + band[i][2]) / 2, pointsOnRoad(lines, a, b, mult), a, step, GAME_ROAD_REACH_M);
    yield;
    const whole = band.map(([x, y, width], i): BandPoint => [x, y, width + 2 * extra[i]]);
    const [outer, inner] = [filled(known.left), filled(known.right)];
    if (!outer || !inner) return { whole, driven: null };
    // the outermost cars on the road, spread like their lines, with a car's width around them
    const spread = (offsets: Float64Array): [number, number][] =>
      [...softened(offsets, step)].map((offset, i) =>
        spreadAt(centre[i][0] + sideways[i][0] * offset, centre[i][1] + sideways[i][1] * offset, places[i], mult));
    const [lefts, rights] = [spread(outer), spread(inner)];
    const driven = lefts.map(([x, y], i): BandPoint => {
      const [toX, toY] = rights[i];
      return [(x + toX) / 2, (y + toY) / 2, Math.hypot(x - toX, y - toY) + 2 * CAR_HALF_M - ROAD_M];
    });
    // (spread apart, the outermost of all laps can lie beyond a road that holds the ones shown)
    if (mult > 1) driven.forEach((place, i) => (place[2] = Math.min(place[2], whole[i][2])));
    return { whole, driven };
  }

  /** The band made from the laps: between the outermost lines at each place. */
  function lapBand(lines: RoadLine[], places: number[], step: number, mult: number): BandPoint[] {
    const [a, b] = [places[0], places[places.length - 1]];
    const points = [...pointsOnRoad(lines, a, b, mult)];
    const right = new Float64Array(places.length),
      left = new Float64Array(places.length);
    for (const [px, py, x] of points) {
      const i = Math.max(0, Math.min(places.length - 1, Math.round((x - a) / step)));
      const r = refFrame(x),
        o = (px - r.x) * r.nx + (py - r.y) * r.ny;
      if (Math.abs(o) > LAP_ROAD_REACH_M) continue;
      right[i] = Math.max(right[i], o);
      left[i] = Math.min(left[i], o);
    }
    const [L, R] = [smoothEdge(left, step, Math.min), smoothEdge(right, step)];
    const band = places.map((x, i): BandPoint => {
      const r = refFrame(x),
        c = (L[i] + R[i]) / 2;
      return [r.x + r.nx * c, r.y + r.ny * c, Math.max(0, R[i] - L[i])];
    });
    // in a tight bend the sideways measure runs short: check every point against the band itself
    const extra = missingWidth(band, (i) => (ROAD_M + band[i][2]) / 2, points, a, step, LAP_ROAD_REACH_M);
    return band.map(([x, y, width], i) => [x, y, width + 2 * extra[i]]);
  }

  /** ONE road for the track between a and b, however many lines are on it. */
  function roadBand(laps: RoadLine[], a: number, b: number, step: number, mult = 1): RoadBand {
    const steps = roadBandInSteps(laps, a, b, step, mult);
    let done = steps.next();
    while (!done.done) done = steps.next();
    return done.value;
  }

  function* roadBandInSteps(laps: RoadLine[], a: number, b: number, step: number, mult: number): Generator<void, RoadBand> {
    const R = ref(),
      road = gameRoad(),
      routeLaps = deps.laps?.() ?? [];
    // Compared field by field rather than through a built key: a composite
    // string key allocates and is hashed on every frame, and two laps' names
    // may collide with the separator.
    for (const entry of bandCache) {
      if (
        entry.ref === R &&
        entry.a === a &&
        entry.b === b &&
        entry.step === step &&
        entry.mult === mult &&
        entry.gameRoad === road &&
        sameLines(entry.laps, laps) &&
        sameLines(entry.routeLaps, routeLaps)
      )
        return entry.band;
    }
    const places = Array.from({ length: Math.max(2, Math.floor((b - a) / step) + 1) }, (_, i) => Math.min(b, a + i * step));
    const band = road ? yield* gameBand(road, laps, places, step, mult) : { whole: lapBand(laps, places, step, mult), driven: null };
    if (bandCache.length >= CACHED_BANDS) bandCache.shift();
    bandCache.push({ ref: R, laps: [...laps], a, b, step, mult, gameRoad: road, routeLaps: [...routeLaps], band });
    return band;
  }

  /** The road under the reference lap, from start to finish: the maps'. */
  const wholeTrack = (): RoadBand => roadBand([ref()], 0, len(), MAP_STEP_M);
  /** The same before it is asked for, a step at a time. */
  const wholeTrackInSteps = (): Generator<void, RoadBand> => roadBandInSteps([ref()], 0, len(), MAP_STEP_M, 1);

  /**
   * Draws a band; `k` is pixels per metre. `linePx` is half the thickness of the widest
   * line drawn on the road: zoomed out, that is more than HOLD_M metres, and the road gets
   * the difference, so no line pokes out of it at any zoom.
   */
  function roadDraw(g: CanvasRenderingContext2D, band: RoadBand, P: ToScreen, k: number, linePx = 0, minPx = 7, screen?: Screen, beside?: StreetsBeside): void {
    const { edge, fill } = roadCols();
    const page = theme().bg;
    const faint = (colour: string): string => (band.driven && page ? blend(colour, page, FAINT) : colour);
    const whole = bandOnScreen(band.whole, P, k, linePx, minPx, screen);
    const edgePx = Math.max(1.25, Math.min(2.5, 0.45 * k));
    // all edges first, then all ground: so a street opens into the road without a line across, and
    // where two streets part, the edge follows the turn between them
    const streets = (beside?.bands ?? []).flatMap(({ fade, points }) => {
      // the streets are the same road: only the way out of the picture is paler
      const paler = (colour: string): string => (beside ? blend(faint(colour), beside.paper, fade) : colour);
      const [streetEdge, streetFill] = [paler(edge), paler(fill)];
      return bandOnScreen(points, P, k, 0, 1, screen).map((stretch) => ({ stretch, streetEdge, streetFill }));
    });
    for (const { stretch, streetEdge } of streets) fillBand(g, stretch, streetEdge, edgePx, false);
    for (const stretch of whole) fillBand(g, stretch, faint(edge), edgePx);
    for (const { stretch, streetFill } of streets) fillBand(g, stretch, streetFill, 0, false);
    for (const stretch of whole) fillBand(g, stretch, faint(fill));
    if (band.driven) for (const stretch of bandOnScreen(band.driven, P, k, linePx, minPx, screen)) fillBand(g, stretch, fill);
  }

  /** What a theme and its own colours make of the road: what a kept picture of it depends on. */
  const looks = (): unknown[] => [...Object.values(roadCols()), theme().bg, theme().fg];

  /** The band in pixels, as the stretches of it that are on the screen; without one, all of it. */
  function bandOnScreen(band: BandPoint[], P: ToScreen, k: number, linePx: number, minPx: number, screen?: Screen): BandPoint[][] {
    const pad = Math.max(0, linePx - HOLD_M * k);
    const mapped = band.map(([x, y, width]): BandPoint => [...P(x, y), Math.max(minPx, (ROAD_M + width) * k + 2 * pad) / 2]);
    return (screen ? stretchesOn(mapped, screen) : [mapped]).map(smoothed);
  }

  /** The stretches of a band that reach into a part of the screen, each with a little more at both ends. */
  function stretchesOn(points: BandPoint[], [left, top, width, height]: Screen): BandPoint[][] {
    const isNear = (a: BandPoint, b: BandPoint): boolean => {
      const room = Math.max(a[2], b[2]) + OFF_SCREEN_PX;
      return Math.max(a[0], b[0]) > left - room && Math.min(a[0], b[0]) < left + width + room
        && Math.max(a[1], b[1]) > top - room && Math.min(a[1], b[1]) < top + height + room;
    };
    const stretches: [from: number, to: number][] = [];
    for (let i = 1; i < points.length; i++) {
      if (!isNear(points[i - 1], points[i])) continue;
      const [from, to] = [Math.max(0, i - 1 - MORE_POINTS), Math.min(points.length - 1, i + MORE_POINTS)];
      const last = stretches[stretches.length - 1];
      if (last && from <= last[1]) last[1] = to;
      else stretches.push([from, to]);
    }
    const [first, end] = [points[0], points[points.length - 1]];
    const isRing = Math.hypot(end[0] - first[0], end[1] - first[1]) < first[2] / 4;
    // a circuit seen in part: where its two ends meet, one goes on under the other
    return stretches.map(([from, to]) => [...(isRing && !from && stretches.length > 1 ? points.slice(-1 - MORE_POINTS, -1) : []), ...points.slice(from, to + 1)]);
  }

  /** The band as [x, y, half its width], with enough points for a smooth edge. */
  function smoothed(mapped: BandPoint[]): BandPoint[] {
    const points: BandPoint[] = [];
    for (let i = 0; i < mapped.length; i++) {
      const point = mapped[i];
      const last = points[points.length - 1];
      if (last && i < mapped.length - 1 && Math.hypot(point[0] - last[0], point[1] - last[1]) < SCREEN_STEP_PX) continue;
      points.push(point);
    }
    const out: BandPoint[] = [];
    for (let i = 0; i < points.length - 1; i++) {
      const [p0, p1, p2, p3] = [points[Math.max(0, i - 1)], points[i], points[i + 1], points[Math.min(points.length - 1, i + 2)]];
      const pieces = Math.max(1, Math.min(MOST_PIECES, Math.ceil(Math.hypot(p2[0] - p1[0], p2[1] - p1[1]) / PIECE_PX)));
      for (let piece = 0; piece < pieces; piece++) {
        const t = piece / pieces;
        out.push([catmullRom(p0[0], p1[0], p2[0], p3[0], t), catmullRom(p0[1], p1[1], p2[1], p3[1], t), p1[2] + (p2[2] - p1[2]) * t]);
      }
    }
    return [...out, points[points.length - 1]];
  }

  /**
   * Fills a band as one shape: ribbons along its two edges, and where a bend is too tight for
   * its inner edge a circle at the point, with a ribbon of its own on either side. All of them turn
   * the same way round, so where they overlap the shape stays whole. The two ends are flat, unless they meet.
   */
  function fillBand(g: CanvasRenderingContext2D, points: BandPoint[], colour: string, wider = 0, hasRoundBends = true): void {
    const count = points.length;
    const [first, last] = [points[0], points[count - 1]];
    // the direction to the left of each piece, and its length
    const pieces: [x: number, y: number, length: number][] = [];
    for (let i = 1; i < count; i++) {
      const [dx, dy] = [points[i][0] - points[i - 1][0], points[i][1] - points[i - 1][1]];
      const length = Math.hypot(dx, dy);
      const before = pieces[pieces.length - 1];
      pieces.push(length < 0.01 ? [before?.[0] ?? 0, before?.[1] ?? 1, length] : [-dy / length, dx / length, length]);
    }
    // back where it began, and not just because it is a short piece of a wide road
    const isRing = Math.hypot(last[0] - first[0], last[1] - first[1]) < first[2] / 4
      && pieces.reduce((sum, [, , length]) => sum + length, 0) > first[2] * 4;
    const isGentle = (i: number): boolean => {
      if (!hasRoundBends) return true;
      const [a, b] = [pieces[i - 1], pieces[i]];
      return Math.hypot(a[0] - b[0], a[1] - b[1]) * (points[i][2] + wider) < GENTLE * Math.min(a[2], b[2]);
    };
    g.beginPath();
    const circle = ([x, y, half]: BandPoint): void => {
      g.moveTo(x + half + wider, y);
      g.arc(x, y, half + wider, 0, 2 * Math.PI, true);
    };
    let lefts: [number, number][] = [];
    let rights: [number, number][] = [];
    const edge = (i: number, nx: number, ny: number): void => {
      const [x, y, half] = points[i];
      const reach = half + wider;
      lefts.push([x + nx * reach, y + ny * reach]);
      rights.push([x - nx * reach, y - ny * reach]);
    };
    // fill() closes each open shape itself
    const ribbon = (): void => {
      lefts.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y)));
      for (let i = rights.length - 1; i >= 0; i--) g.lineTo(rights[i][0], rights[i][1]);
      [lefts, rights] = [[], []];
    };
    if (isRing) circle(first);
    for (let i = 0; i < count; i++) {
      const [before, after] = [pieces[i - 1], pieces[i]];
      if (before && after && isGentle(i)) {
        const length = Math.hypot(before[0] + after[0], before[1] + after[1]) || 1;
        edge(i, (before[0] + after[0]) / length, (before[1] + after[1]) / length);
        continue;
      }
      if (before) {
        edge(i, before[0], before[1]);
        ribbon();
      }
      if (before && after) circle(points[i]);
      if (after) edge(i, after[0], after[1]);
    }
    if (isRing) circle(last);
    g.fillStyle = colour;
    g.fill();
  }

  /** The race's barriers between a and b: the lines with which the game closes side roads. */
  function barriersDraw(g: CanvasRenderingContext2D, P: ToScreen, a: number, b: number, mult = 1, width = 3, lines: RoadLine[] = [ref()]): void {
    if (!barriersShown()) return;
    g.save();
    g.lineCap = 'butt';
    const isStriped = width >= STRIPED_PX;
    for (const { ends: [x0, y0, x1, y1], metres } of barriersOnLap()) {
      if (metres < a || metres > b) continue;
      strokePath(g, [P(...besideRoad(x0, y0, metres, mult, lines)), P(...besideRoad(x1, y1, metres, mult, lines))]);
      const layers: [string, number, number[]][] = [['#000b', width + 2.5, []], [BARRIER_COLOUR, width, []]];
      if (isStriped) layers.push(['#fff', width, [width * 1.4, width * 1.8]]);
      for (const [colour, thickness, dash] of layers) {
        g.strokeStyle = colour;
        g.lineWidth = thickness;
        g.setLineDash(dash);
        g.stroke();
      }
    }
    g.restore();
  }

  /** A point beside the road near `metres`, moved out as far as the road's edge there moves at a line difference. */
  function besideRoad(x: number, y: number, metres: number, mult: number, lines: RoadLine[]): [number, number] {
    if (mult === 1) return [x, y];
    const { pos_x: xs, pos_y: ys } = ref().c;
    let [nearest, at] = [Infinity, metres];
    for (let i = refIdx(metres - SEARCH_M); i <= refIdx(metres + SEARCH_M); i++) {
      const distance = Math.hypot(xs[i] - x, ys[i] - y);
      if (distance < nearest) [nearest, at] = [distance, ref().d[i]];
    }
    const [own, spread] = [edgesAt(at, 1, lines), edgesAt(at, mult, lines)];
    const isLeft = Math.hypot(own.left[0] - x, own.left[1] - y) < Math.hypot(own.right[0] - x, own.right[1] - y);
    const [before, after] = isLeft ? [own.left, spread.left] : [own.right, spread.right];
    return [x + after[0] - before[0], y + after[1] - before[1]];
  }

  /** Each barrier beside the lap with the place on the lap nearest to it. */
  function barriersOnLap(): { ends: Barrier; metres: number }[] {
    const track = deps.centre?.gameTrack() ?? null;
    const R = ref();
    const key = R.key + '|' + R.n;
    if (barrierCache.key === key && barrierCache.track === track) return barrierCache.list;
    const list = (track?.barriers ?? []).flatMap((ends) => {
      const [x, y] = [(ends[0] + ends[2]) / 2, (ends[1] + ends[3]) / 2];
      const half = Math.hypot(ends[2] - ends[0], ends[3] - ends[1]) / 2;
      const { pos_x: xs, pos_y: ys } = R.c;
      let nearest = Infinity;
      let place = 0;
      for (let i = 0; i < R.n; i++) {
        const squared = (xs[i] - x) ** 2 + (ys[i] - y) ** 2;
        if (squared >= nearest) continue;
        nearest = squared;
        place = i;
      }
      return Math.sqrt(nearest) < half + GAME_ROAD_REACH_M ? [{ ends, metres: R.d[place] }] : [];
    });
    barrierCache = { key, track, list };
    return list;
  }

  const barriersShown = (): boolean => S().showBarriers && barriersOnLap().length > 0;

  /** The city's streets that lead off a free roam drive, as bands; none where they are not known or not wanted. */
  let streetBands: { strips: readonly unknown[]; bands: StreetBand[] } = { strips: [], bands: [] };
  function streets(): StreetBand[] {
    const strips = S().showStreets ? deps.centre?.streets() ?? [] : [];
    if (streetBands.strips !== strips) streetBands = { strips, bands: strips.map(({ fade, places }) => ({ fade, points: places.map(([x, y, width]): BandPoint => [x, y, width - ROAD_M]) })) };
    return streetBands.bands;
  }

  const streetsTick = (): string =>
    deps.centre?.streets().length
      ? '<label title="The streets that lead off the one you drove, cut from the city\'s own map"><input type="checkbox" data-streets' + (S().showStreets ? ' checked' : '') + '> City streets</label>'
      : '';

  /** The tick that shows them, where the race has any. */
  const barriersTick = (): string =>
    barriersOnLap().length
      ? '<label title="The lines with which the game closes side roads in this race"><input type="checkbox" data-barriers' + (S().showBarriers ? ' checked' : '') + '> Barriers</label>'
      : '';

  /** The road's two edges at a place on the lap, for marks drawn across it; `lines` are those the road was drawn for. */
  function edgesAt(metres: number, mult = 1, lines: RoadLine[] = [ref()]): { right: [number, number]; left: [number, number] } {
    const from = Math.max(0, metres - EDGE_REACH_M);
    const { whole } = roadBand(lines, from, Math.min(len(), metres + EDGE_REACH_M), EDGE_STEP_M, mult);
    const i = Math.max(0, Math.min(whole.length - 1, Math.round((metres - from) / EDGE_STEP_M)));
    const [x, y, width] = whole[i];
    const [before, after] = [whole[Math.max(0, i - 1)], whole[Math.min(whole.length - 1, i + 1)]];
    const length = Math.hypot(after[0] - before[0], after[1] - before[1]) || 1;
    const [leftX, leftY] = [-(after[1] - before[1]) / length, (after[0] - before[0]) / length];
    const half = (ROAD_M + width) / 2;
    return { right: [x - leftX * half, y - leftY * half], left: [x + leftX * half, y + leftY * half] };
  }

  /** Which way the lap runs: an arrowhead on the road, `size` pixels long either way. */
  function directionArrow(g: CanvasRenderingContext2D, P: ToScreen, metres: number, size: number): void {
    const a = refFrame(Math.max(0, Math.min(len(), metres))),
      b = refFrame(Math.max(0, Math.min(len(), metres + 6))),
      [x, y] = P(a.x, a.y),
      [x2, y2] = P(b.x, b.y),
      length = Math.hypot(x2 - x, y2 - y);
    if (length < 0.5) return;
    const [tx, ty] = [(x2 - x) / length, (y2 - y) / length];
    const corner = (along: number, across: number): [number, number] => [x + size * (tx * along - ty * across), y + size * (ty * along + tx * across)];
    g.save();
    g.fillStyle = theme().fg;
    g.strokeStyle = '#000a';
    g.lineWidth = 1.5;
    strokePath(g, [corner(1, 0), corner(-1, 0.8), corner(-0.35, 0), corner(-1, -0.8), corner(1, 0)]);
    g.stroke();
    g.fill();
    g.restore();
  }

  /**
   * The game's sector lines between a and b, from edge to edge of the road, and at least
   * `reach` pixels either side: on a map of the whole track the road is thinner than the lap
   * drawn on it.
   */
  function sectorLines(g: CanvasRenderingContext2D, P: ToScreen, text: CanvasText, cuts: number[] | null, a: number, b: number, mult = 1, reach = 0, lines?: RoadLine[]): void {
    (cuts ?? []).slice(1, -1).forEach((metres, i) => {
      if (metres < a || metres > b) return;
      const { left, right } = edgesAt(metres, mult, lines),
        edge = P(...right),
        middle = P((left[0] + right[0]) / 2, (left[1] + right[1]) / 2),
        length = Math.hypot(edge[0] - middle[0], edge[1] - middle[1]) || 1,
        scale = Math.max(1, reach / length),
        across = [(edge[0] - middle[0]) * scale, (edge[1] - middle[1]) * scale],
        from: [number, number] = [middle[0] - across[0], middle[1] - across[1]],
        to: [number, number] = [middle[0] + across[0], middle[1] + across[1]];
      g.save();
      g.strokeStyle = theme().fg;
      g.globalAlpha = 0.85;
      g.lineWidth = reach ? 2.5 : 2;
      strokePath(g, [from, to]);
      g.stroke();
      g.restore();
      text(g, 'S' + (i + 1) + ' | S' + (i + 2), to[0] + (across[0] < 0 && reach ? -4 : 6), to[1] - 4, 11, theme().fg, 700, across[0] < 0 && reach ? 'right' : 'left');
    });
  }

  function roadNote(mult: number): string {
    return (
      '<p class="roadnote note">' +
      (deps.centre?.gameTrack()
        ? "The road is the game's own, course and width, read from its track files. Sidewalks, grass and walls beside it are not drawn." +
          (deps.centre.gameTrack()?.isOriginal ? '' : " This map was added to the game: its width is what the map's maker set.") +
          (streets().length ? " The streets that lead off it are the city's own too, from the same files; they fade out after a short way." : '') +
          (barriersShown() ? ' The <b style="color:' + BARRIER_COLOUR + '">orange lines</b> are the barriers the game closes side roads with in this race.' : '')
        : gameRoad()
        ? "The road is the game's own: its outline of the track (recordings from BLACKBOX 5 carry it), smoothed through its points. The game gives the road's centre line but not its width. <b>Solid grey is where cars in your recordings were on the road</b>; the faint part beside it is an assumed width, cut back where a wheel touched a sidewalk or grass. More laps show more of the road."
        : 'The grey road is not to scale. It is one road for the whole track, drawn just wide enough to hold every line shown, and it can be wider or narrower than the real road.') +
      (mult > 1
        ? ' With ×' + mult + ' the gaps between the lines are also drawn ' + mult + ' times wider (less for lines that are far apart already), and the road is widened where it has to hold them.'
        : ' The lines themselves are where the cars really went.') +
      '</p>'
    );
  }

  return {
    ROAD_M, SPREAD_M, roadCols, strokePath, refIdx, refHeading, refFrame, spreadAt, linePoints, roadBand, wholeTrack, wholeTrackInSteps, roadDraw, roadNote, looks,
    gameRoad, gameTrack: () => deps.centre?.gameTrack() ?? null, gameSides, edgesAt, directionArrow, sectorLines, barriersDraw, barriersShown, barriersTick, streets, streetsTick, BARRIER_COLOUR,
  };
}
