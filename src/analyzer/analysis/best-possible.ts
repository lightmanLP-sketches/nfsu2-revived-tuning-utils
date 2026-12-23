// Best possible: the fastest pieces of every lap stitched into one lap.
//
// A piece does not count if the car left the road of the reference there or
// was reset; and with `join` the next piece may not start more than 8 km/h
// faster than the last one ended, so the result is a line a car could drive.
// The stitching is a dynamic programme over the cuts (sections or corners).

import type { AtQuery, SegmentQuery } from '../contracts';
import type { Corner, Segment } from '../model';

interface BestPossibleDeps {
  ref: () => Segment | null;
  len: () => number;
  at: AtQuery;
  segment: SegmentQuery;
  corners: () => Corner[];
  section: () => number;
  /** the game's sector limits, when those are the sections in use */
  sectorCuts?: () => number[] | null;
}

export interface BestLine {
  time: number;
  fast: Segment;
  pieces: Array<{ a: number; b: number; s: Segment; time: number }>;
}

export function createBestPossible(deps: BestPossibleDeps) {
  const { ref, len, at, segment, corners, section, sectorCuts } = deps;
  const cache = new Map<string, BestLine | null>();

  /** Places where a lap left the reference's road or was reset. */
  function badSpots(s: Segment): number[] {
    const A = ref();
    if (!A) return [];
    if (s.bad && s.bad.key === A.key) return s.bad.list;
    const P = A.c.pos_x,
      Q = A.c.pos_y,
      list: number[] = [];
    let j = 0;
    for (let i = 0; i < s.n; i += 12) {
      while (j < A.n - 1 && A.d[j] < s.x[i]) j++;
      let m = 1e18;
      for (let k = Math.max(0, j - 60); k < Math.min(A.n, j + 60); k += 3) {
        const dx = P[k] - s.c.pos_x[i],
          dy = Q[k] - s.c.pos_y[i];
        m = Math.min(m, dx * dx + dy * dy);
      }
      if (m > 35 * 35) list.push(s.x[i]);
    }
    const rs = s.c.events_resets;
    if (rs) for (let i = 1; i < s.n; i++) if (rs[i] > rs[i - 1]) list.push(s.x[i]);
    s.bad = { key: A.key, list };
    return list;
  }

  function bestBounds(mode: string): number[] {
    let cuts: number[];
    const sectors = mode === 'sections' ? sectorCuts?.() : null;
    if (mode === 'corners') cuts = [0, ...corners().flatMap((c) => [c.a, c.b]), len()];
    else if (sectors) cuts = [0, ...sectors.slice(1, -1), len()];
    else {
      const step = mode === 'fine' ? 100 : section();
      cuts = [];
      for (let a = 0; a < len() - step * 0.2; a += step) cuts.push(a);
      cuts.push(len());
    }
    const out: number[] = cuts.length ? [cuts[0]] : [0];
    for (let i = 1; i < cuts.length; i++) {
      const v = cuts[i];
      if (i === cuts.length - 1) {
        // The final cut is always the route end; a short tail stays a section.
        if (v > out[out.length - 1]) out.push(v);
        else out[out.length - 1] = v;
      } else if (v - out[out.length - 1] > 25) out.push(v);
    }
    return out;
  }

  function bestLine(list: Segment[], mode = 'sections', join = true): BestLine | null {
    list = list.filter((s) => s.complete && !s.avg && !s.excluded);
    const A = ref();
    if (!list.length || !A) return null;
    corners();
    const cornerKey =
      mode === 'corners'
        ? corners()
            .map((c) => [c.a, c.b, c.manual ? 1 : 0, c.id ?? ''].join(':'))
            .join(',')
        : '';
    const stateKey = [A, ...list]
      .map((s) => {
        const w = s.win;
        return [
          s.key,
          w ? w.a + ':' + w.b : '',
          s.x[0],
          s.x[s.n - 1],
          s.t[0],
          s.t[s.n - 1],
          s.i0,
          s.n,
        ].join(':');
      })
      .join('|');
    const key = [mode, join, section(), sectorCuts?.()?.join(',') ?? '', len(), A.key, cornerKey, stateKey, ...list.map((s) => s.key)].join('|');
    if (cache.has(key)) return cache.get(key) ?? null;
    const cuts = bestBounds(mode),
      N = cuts.length - 1;
    const times: (number | null)[][] = list.map((s) =>
      Array.from({ length: N }, (_, j): number | null => {
        const a = cuts[j],
          b = cuts[j + 1],
          r = segment(s, a, b);
        if (!r || badSpots(s).some((x) => x > a && x < b)) return null;
        return r.time;
      }),
    );
    const entry: (number | null)[][] = list.map((s) => cuts.map((x) => at(s, s.kmh, x)));
    let cost: Array<number | null> = list.map((_, i) => times[i][0]);
    const back: number[][] = [];
    for (let j = 1; j < N; j++) {
      const next: Array<number | null> = [],
        from: number[] = [];
      for (let q = 0; q < list.length; q++) {
        let best: number | null = null,
          who = -1;
        if (times[q][j] != null) {
          for (let p = 0; p < list.length; p++) {
            if (cost[p] == null) continue;
            const enter = entry[q][j],
              prevEntry = entry[p][j];
            if (join && p !== q && enter != null && prevEntry != null && enter > prevEntry + 8) continue;
            if (best == null || (cost[p] as number) < best) {
              best = cost[p] as number;
              who = p;
            }
          }
        }
        next.push(best == null ? null : best + (times[q][j] as number));
        from.push(who);
      }
      cost = next;
      back.push(from);
    }
    let end = -1;
    cost.forEach((v, i) => {
      if (v != null && (end < 0 || v < (cost[end] as number))) end = i;
    });
    let out: BestLine | null = null;
    if (end >= 0) {
      const pick = [end];
      for (let j = back.length - 1; j >= 0; j--) pick.unshift(back[j][pick[0]]);
      const fast = [...list].sort((a, b) => a.time - b.time)[0];
      out = {
        time: Math.min(cost[end] as number, fast.time),
        fast,
        pieces: pick.map((p, j) => ({ a: cuts[j], b: cuts[j + 1], s: list[p], time: times[p][j] as number })),
      };
    }
    if (cache.size > 40) cache.clear();
    cache.set(key, out);
    return out;
  }

  /** The best possible time, or null unless at least two different laps exist. */
  function theoretical(list: Segment[], mode = 'sections', join = true): number | null {
    if (new Set(list.filter((s) => s.complete && !s.avg && !s.excluded).map((s) => s.time.toFixed(3))).size < 2)
      return null;
    return bestLine(list, mode, join)?.time ?? null;
  }

  return { badSpots, bestBounds, bestLine, theoretical };
}
