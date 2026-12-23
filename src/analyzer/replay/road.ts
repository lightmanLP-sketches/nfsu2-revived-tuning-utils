// The road under the replay and corner close-ups: one smooth grey band, wide
// enough for every driven line, plus the reference-lap frame used to widen lines
// without letting them fold over in a tight bend.
import { hex6 } from '../theme/themes';
import type { AtQuery } from '../contracts';
import type { Segment, Settings, ThemePalette } from '../model';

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
export type BandPoint = [number, number, number];

export const ROAD_M = 15;
export const SPREAD_M = 15;

export interface RoadDeps {
  ref: () => Segment;
  len: () => number;
  at: AtQuery;
  S: () => Settings;
  theme: () => ThemePalette;
}

export function createRoad(deps: RoadDeps) {
  const { ref, len, at, S } = deps;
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

  /** One lap's line between a and b; `mult` widens sideway differences smoothly. */
  function linePoints(s: Segment, a: number, b: number, step: number, mult = 1): BandPoint[] {
    const out: BandPoint[] = [];
    for (let x = a; x <= b + 0.01; x += step) {
      const px = at(s, s.c.pos_x, x),
        py = at(s, s.c.pos_y, x);
      if (px == null) continue;
      if (mult === 1) {
        out.push([px, py, x]);
        continue;
      }
      const r = refFrame(x),
        o = (px - r.x) * r.nx + (py - r.y) * r.ny;
      let m = (mult - 1) * SPREAD_M * Math.tanh(o / SPREAD_M);
      const [ax, ay] = refHeading(x - 10, 4),
        [bx, by] = refHeading(x + 10, 4),
        turn = Math.acos(Math.max(-1, Math.min(1, ax * bx + ay * by)));
      if (turn > 0.05) {
        const R = 20 / turn,
          inside = Math.sign((bx - ax) * r.nx + (by - ay) * r.ny),
          room = 0.8 * R;
        if (Math.sign(o + m) === inside && Math.abs(o + m) > room) m = Math.abs(o) >= room ? 0 : inside * room - o;
      }
      out.push([px + r.nx * m, py + r.ny * m, x]);
    }
    return out;
  }

  /** Points are [x, y, extra width in metres]; ROAD_M is added on top. */
  function roadBand(laps: Segment[], a: number, b: number, step: number, mult = 1): BandPoint[] {
    const R = ref();
    const key =
      R.key + '|' + R.n + '|' + laps.map((s) => s.key + ':' + s.n).join(',') + '|' + a.toFixed(1) + '|' + b.toFixed(1) + '|' + step + '|' + mult;
    const hit = bandCache.get(key);
    if (hit) return hit;
    const n = Math.max(2, Math.floor((b - a) / step) + 1),
      lo = new Float64Array(n).fill(1e9),
      hi = new Float64Array(n).fill(-1e9);
    for (const s of laps)
      for (const p of linePoints(s, a, b, step, mult)) {
        const i = Math.round((p[2] - a) / step);
        if (i < 0 || i >= n) continue;
        const r = refFrame(p[2]),
          o = (p[0] - r.x) * r.nx + (p[1] - r.y) * r.ny;
        if (Math.abs(o) > 80) continue;
        if (o < lo[i]) lo[i] = o;
        if (o > hi[i]) hi[i] = o;
      }
    for (let i = 0; i < n; i++) {
      if (lo[i] > hi[i]) {
        lo[i] = 0;
        hi[i] = 0;
      }
    }
    const h = Math.max(1, Math.round(14 / step));
    const wide = (v: Float64Array, f: (a: number, b: number) => number): Float64Array =>
        Float64Array.from(v, (_, i) => {
          let m = v[i];
          for (let j = Math.max(0, i - h); j <= Math.min(n - 1, i + h); j++) m = f(m, v[j]);
          return m;
        }),
      soft = (v: Float64Array): Float64Array =>
        Float64Array.from(v, (_, i) => {
          let t = 0,
            c = 0;
          for (let j = Math.max(0, i - h); j <= Math.min(n - 1, i + h); j++) {
            t += v[j];
            c++;
          }
          return t / c;
        });
    const L = soft(wide(lo, Math.min)),
      H = soft(wide(hi, Math.max));
    const band: BandPoint[] = [];
    for (let i = 0; i < n; i++) {
      const x = Math.min(b, a + i * step),
        r = refFrame(x),
        c = (L[i] + H[i]) / 2;
      band.push([r.x + r.nx * c, r.y + r.ny * c, Math.max(0, H[i] - L[i])]);
    }
    if (bandCache.size > 40) bandCache.clear();
    bandCache.set(key, band);
    return band;
  }

  function roadDraw(
    g: CanvasRenderingContext2D,
    band: BandPoint[],
    P: (x: number, y: number) => [number, number],
    k: number,
  ): void {
    const c = roadCols(),
      pts = band.map((p) => {
        const [u, v] = P(p[0], p[1]);
        return [u, v, Math.max(7, (ROAD_M + p[2]) * k)] as [number, number, number];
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
        while (i < pts.length && Math.abs(Math.round(pts[i][2] * 2) / 2 - w) < 0.01) {
          g.lineTo(pts[i][0], pts[i][1]);
          i++;
        }
        g.stroke();
      }
    }
  }

  function roadNote(mult: number): string {
    return (
      '<p class="roadnote">The grey road is not to scale. It is one road for the whole track, drawn just wide enough to hold every line shown, and it can be wider or narrower than the real road.' +
      (mult > 1
        ? ' With ×' + mult + ' the gaps between the lines are also drawn ' + mult + ' times wider, so the road widens with them.'
        : ' The lines themselves are where the cars really went.') +
      '</p>'
    );
  }

  return { ROAD_M, SPREAD_M, roadCols, strokePath, refIdx, refHeading, refFrame, linePoints, roadBand, roadDraw, roadNote };
}
