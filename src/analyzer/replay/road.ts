// The road under the replay, the corner close-ups and the track maps: one smooth grey
// band. Where the game's outline of the track is known the band follows it; otherwise it
// follows the laps. Either way it is just wide enough to hold every line that was driven
// on the road. Also the reference-lap frame used to widen lines without letting them fold
// over in a tight bend.
import { hex6 } from '../theme/themes';
import type { AtQuery, CanvasText } from '../contracts';
import type { Channel, Segment, Settings, ThemePalette } from '../model';
import { isOffRoad, offRoadSurfaces } from './road-surface';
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
/** The columns the road actually reads: a real lap's columns or a generated line's two channels. */
export interface RoadLineColumns {
  [name: string]: Channel | undefined;
  pos_x: number[];
  pos_y: number[];
}
/** Anything the road has to hold: a lap, or the ideal line in the shape of one. */
export interface RoadLine {
  key: string;
  n: number;
  x: number[];
  c: RoadLineColumns;
  win?: { a: number; b: number };
}
type ToScreen = (x: number, y: number) => [number, number];

export const ROAD_M = 15;
export const SPREAD_M = 15;
/** half the width of the game's own road; it gives the centre line, not the width */
export const GAME_HALF_M = 8;
/** half the width shown where the road is made from the laps, for lines drawn across it */
const LAP_HALF_M = 6;
/** how far inside the road's edge a driven point sits (m); the line's thickness is added when drawing */
const HOLD_M = 0.6;
/** a point further from the road than this is somewhere else, not wide */
const GAME_ROAD_REACH_M = 40;
const LAP_ROAD_REACH_M = 80;
/** the edges are widened and softened over this much road */
const SMOOTH_M = 14;
const SEARCH_M = 30;
const CACHED_BANDS = 40;

export interface RoadDeps {
  ref: () => Segment;
  len: () => number;
  at: AtQuery;
  S: () => Settings;
  theme: () => ThemePalette;
  /** the game's own road, when the recordings carry it */
  centre?: TrackCentre;
}

export function createRoad(deps: RoadDeps) {
  const { ref, len, at, S, theme } = deps;
  const gameRoad = () => deps.centre?.points() ?? null;
  const bandCache = new Map<string, BandPoint[]>();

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

  /** A point `x` metres along the lap, moved sideways so differences between lines show `mult` times larger. */
  function spreadAt(px: number, py: number, x: number, mult: number): [number, number] {
    if (mult === 1) return [px, py];
    const r = refFrame(x),
      o = (px - r.x) * r.nx + (py - r.y) * r.ny;
    let m = (mult - 1) * SPREAD_M * Math.tanh(o / SPREAD_M);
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
    const out: BandPoint[] = [];
    for (let x = a; x <= b + 0.01; x += step) {
      const px = at(s, s.c.pos_x, x),
        py = at(s, s.c.pos_y, x);
      if (px == null || py == null) continue;
      out.push([...spreadAt(px, py, x, mult), x]);
    }
    return out;
  }

  /** Every recorded point of the lines between a and b, as drawn, that was on the road. */
  function* pointsOnRoad(lines: RoadLine[], a: number, b: number, mult: number): Generator<BandPoint> {
    const surfaces = offRoadSurfaces(lines);
    for (const { c, x: along, n } of lines)
      for (let i = 0; i < n; i++) {
        const x = along[i];
        if (x < a - 0.01 || x > b + 0.01 || c.pos_x[i] == null || isOffRoad(c, i, surfaces)) continue;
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

  /** The band along the game's own road, widened only where a lap ran wider. */
  function gameBand(road: [number, number][], lines: RoadLine[], places: number[], step: number, mult: number): BandPoint[] {
    let hint: number | null = null;
    const centre = places.map((x) => {
      const r = refFrame(x);
      hint = TrackCentre.nearest(road, r.x, r.y, hint);
      return road[hint];
    });
    const half = GAME_HALF_M * mult;
    const [a, b] = [places[0], places[places.length - 1]];
    const extra = missingWidth(centre, () => half, pointsOnRoad(lines, a, b, mult), a, step, GAME_ROAD_REACH_M * mult);
    return centre.map(([x, y], i) => [x, y, Math.max(0, 2 * (half + extra[i]) - ROAD_M)]);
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
  function roadBand(laps: RoadLine[], a: number, b: number, step: number, mult = 1): BandPoint[] {
    const R = ref(),
      road = gameRoad();
    const key =
      R.key + '|' + R.n + '|' + laps.map((s) => s.key + ':' + s.n).join(',') + '|' + a.toFixed(1) + '|' + b.toFixed(1) + '|' + step + '|' + mult + '|' + (road?.length ?? 0);
    const hit = bandCache.get(key);
    if (hit) return hit;
    const places = Array.from({ length: Math.max(2, Math.floor((b - a) / step) + 1) }, (_, i) => Math.min(b, a + i * step));
    const band = road ? gameBand(road, laps, places, step, mult) : lapBand(laps, places, step, mult);
    if (bandCache.size > CACHED_BANDS) bandCache.clear();
    bandCache.set(key, band);
    return band;
  }

  /**
   * Draws a band; `k` is pixels per metre. `linePx` is half the thickness of the widest
   * line drawn on the road: zoomed out, that is more than HOLD_M metres, and the road gets
   * the difference, so no line pokes out of it at any zoom.
   */
  function roadDraw(g: CanvasRenderingContext2D, band: BandPoint[], P: ToScreen, k: number, linePx = 0, minPx = 7): void {
    const c = roadCols(),
      pad = Math.max(0, linePx - HOLD_M * k),
      pts = band.map((p) => {
        const [u, v] = P(p[0], p[1]);
        return [u, v, Math.max(minPx, (ROAD_M + p[2]) * k + 2 * pad)] as [number, number, number];
      });
    g.lineJoin = g.lineCap = 'round';
    for (const [col, extra] of [
      [c.edge, Math.max(2, Math.min(5, k))],
      [c.fill, 0],
    ] as [string, number][]) {
      g.strokeStyle = col;
      let i = 1;
      while (i < pts.length) {
        const w = Math.round(pts[i][2] * 2) / 2;
        g.lineWidth = w + extra;
        g.beginPath();
        g.moveTo(pts[i - 1][0], pts[i - 1][1]);
        // (always one step on, so a width that is not a number cannot hold the loop)
        do {
          g.lineTo(pts[i][0], pts[i][1]);
          i++;
        } while (i < pts.length && Math.abs(Math.round(pts[i][2] * 2) / 2 - w) < 0.01);
        g.stroke();
      }
    }
  }

  /** Half the road's width at a line difference, for things drawn across it (m). */
  const halfWidth = (mult = 1): number => (gameRoad() ? GAME_HALF_M : LAP_HALF_M) * mult;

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
   * The game's sector lines between a and b, across a road `half` metres either side of its
   * middle, and at least `reach` pixels either side: on a map of the whole track the road is
   * thinner than the lap drawn on it.
   */
  function sectorLines(g: CanvasRenderingContext2D, P: ToScreen, text: CanvasText, cuts: number[] | null, a: number, b: number, half: number, reach = 0): void {
    (cuts ?? []).slice(1, -1).forEach((metres, i) => {
      if (metres < a || metres > b) return;
      const r = refFrame(metres),
        middle = P(r.x, r.y),
        edge = P(r.x + r.nx * half, r.y + r.ny * half),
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
      (gameRoad()
        ? "The road is the game's own: its outline of the track (recordings from BLACKBOX 5 carry it), smoothed through its points. The game gives the road's centre line but not its width, so it is drawn at a standard width, widened only where your lines run wider."
        : 'The grey road is not to scale. It is one road for the whole track, drawn just wide enough to hold every line shown, and it can be wider or narrower than the real road.') +
      (mult > 1
        ? ' With ×' + mult + ' the gaps between the lines are also drawn ' + mult + ' times wider, so the road widens with them.'
        : ' The lines themselves are where the cars really went.') +
      '</p>'
    );
  }

  return {
    ROAD_M, SPREAD_M, roadCols, strokePath, refIdx, refHeading, refFrame, spreadAt, linePoints, roadBand, roadDraw, roadNote,
    gameRoad, halfWidth, directionArrow, sectorLines,
  };
}
