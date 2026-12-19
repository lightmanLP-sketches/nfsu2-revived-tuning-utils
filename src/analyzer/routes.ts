// Routes, laps and the geometric work that turns a recording into lap segments.
// Nothing here reads app state: the few settings it needs (crop, circuit mode,
// reference key) arrive as arguments. routeSegs is the one function that writes
// back to its argument: it records g.finish.
import { med, pctl } from './format';

/** Two recordings are the same route when their GPS paths line up. */
export function sameRoute(r, rep) {
  const off = [];
  let fwd = 0;
  const P = rep.c['pos_x'],
    Q = rep.c['pos_y'],
    X = r.c['pos_x'],
    Y = r.c['pos_y'];
  for (let s = 0; s < 40; s++) {
    const i = Math.floor(r.i0 + (s * (r.n - 6 - r.i0)) / 39);
    if (i < 0) return false;
    let m = 1e18,
      at = 0;
    for (let k = 0; k < rep.n; k += 4) {
      const q = (P[k] - X[i]) ** 2 + (Q[k] - Y[i]) ** 2;
      if (q < m) {
        m = q;
        at = k;
      }
    }
    off.push(Math.sqrt(m));
    const a = Math.min(rep.n - 1, at + 6),
      b = Math.max(0, at - 6);
    if ((P[a] - P[b]) * (X[i + 5] - X[i]) + (Q[a] - Q[b]) * (Y[i + 5] - Y[i]) > 0) fwd++;
  }
  return pctl(off, 0.8) < 35 && fwd > 20;
}

/** The start/finish line of a lap: a point and a heading from the first 15 m. */
export function startLine(r) {
  const x = r.c['pos_x'],
    y = r.c['pos_y'],
    i = r.i0;
  let j = i;
  while (j < r.n - 1 && r.d[j] - r.d[i] < 15) j++;
  const l = Math.hypot(x[j] - x[i], y[j] - y[i]) || 1;
  return { x: x[i], y: y[i], hx: (x[j] - x[i]) / l, hy: (y[j] - y[i]) / l };
}

/** Every forward crossing of the line, with the interpolated time. */
export function crossings(r, line) {
  const x = r.c['pos_x'],
    y = r.c['pos_y'],
    out = [];
  let last = r.d[r.i0],
    prev = null;
  for (let i = r.i0; i < r.n; i++) {
    const dx = x[i] - line.x,
      dy = y[i] - line.y,
      s = dx * line.hx + dy * line.hy,
      lat = Math.abs(dx * line.hy - dy * line.hx);
    if (prev != null && prev < 0 && s >= 0 && lat < 45 && r.d[i] - last > 400 && s - prev < 25) {
      const f = -prev / (s - prev || 1);
      out.push({ i, t: r.c.time_s[i - 1] + f * (r.c.time_s[i] - r.c.time_s[i - 1]), d: r.d[i] });
      last = r.d[i];
    }
    prev = s;
  }
  return out;
}

/** A slice of a run that behaves like a lap: own channels, own clock, own distance. */
export function makeSeg(run, lap, i0, i1, o) {
  const c: any = {};
  for (const k in run.c) c[k] = run.c[k].slice(i0, i1 + 1);
  const n = i1 - i0 + 1,
    t0 = o.t0 ?? c.time_s[0];
  const s: any = {
    key: run.id + ':' + lap,
    run,
    lap,
    n,
    c,
    t: c.time_s.map((v) => Math.max(0, v - t0)),
    d: run.d.slice(i0, i1 + 1).map((v) => v - run.d[i0]),
    kmh: c.speed_mps.map((v) => v * 3.6),
    car: run.car,
    complete: o.complete,
    standing: !!o.standing,
    time: o.time,
    i0,
  };
  const avg = (a, b) => (c[a] && c[b] ? c[a].map((v, i) => (Math.abs(v) + Math.abs(c[b][i])) / 2) : null);
  s.slipF = avg('wheel_slip_lat_0', 'wheel_slip_lat_1');
  s.slipR = avg('wheel_slip_lat_2', 'wheel_slip_lat_3');
  s.excluded = run.excl.includes(lap);
  return s;
}

/** Split a recording into laps at the crossings, with the crop rule applied. */
export function lapSegs(run, line, crop) {
  const cr = crossings(run, line),
    start = crop ? run.i0 : 0,
    out = [];
  const full = cr.slice(1).map((c, k) => c.d - cr[k].d);
  const near = Math.hypot(run.c['pos_x'][run.i0] - line.x, run.c['pos_y'][run.i0] - line.y) < 80;
  if (!full.length && cr.length && near) full.push(cr[0].d - run.d[run.i0]);
  const lapLen = med(full) || (cr.length ? cr[0].d - run.d[run.i0] : run.d[run.n - 1]);
  const bounds = [
    { i: start, t: run.c.time_s[start], d: run.d[start] },
    ...cr,
    { i: run.n - 1, t: run.c.time_s[run.n - 1], d: run.d[run.n - 1], end: true },
  ];
  let lap = 0;
  for (let k = 0; k < bounds.length - 1; k++) {
    const a = bounds[k],
      b = bounds[k + 1];
    if (b.i - a.i < 10) continue;
    const len = b.d - a.d,
      complete = !b.end && len > lapLen * 0.92 && len < lapLen * 1.12;
    if (!complete && b.end && crop && lap > 0) continue;
    lap++;
    out.push(
      makeSeg(run, lap, a.i, Math.min(run.n - 1, b.i + 1), {
        t0: a.t,
        time: b.t - a.t,
        complete,
        // FIX 2 (routes): never claim a standing start for a clipped recording.
        standing: k === 0 && !run.partialStart && near && run.c.speed_mps[start] < 3,
      }),
    );
  }
  return out;
}

/** The feed also has the game's own lap times (race.*). Use them when a CSV carries them. */
export function officialTimes(run, segs) {
  const last = run.c['lap_time_s'];
  if (!last) return;
  for (const s of segs) {
    if (!s.complete) continue;
    const i0 = s.i0 + s.n - 1;
    for (let i = Math.max(1, i0 - 90); i < Math.min(run.n, i0 + 180); i++)
      if (last[i] !== last[i - 1] && last[i] > 0 && Math.abs(last[i] - s.time) < 6) {
        s.time = last[i];
        s.official = true;
        break;
      }
  }
}

/** Where a point-to-point run finishes: saved value, then the last impact, then length. */
export function sprintFinish(route) {
  const saved = route.runs.find((r) => r.fin)?.fin;
  if (saved) return saved;
  const rep = route.rep,
    len = (r) => r.d[r.n - 1] - r.d[r.i0],
    dv = rep.c['events_impact_dv'];
  if (dv)
    for (let i = rep.i0 + 1; i < rep.n; i++) {
      const d = rep.d[i] - rep.d[rep.i0];
      if (d > len(rep) * 0.9 && dv[i] > 30 && rep.c['events_impacts'][i] > rep.c['events_impacts'][i - 1])
        return Math.max(100, d - 40);
    }
  const max = Math.max(...route.runs.map(len));
  return Math.min(...route.runs.map(len).filter((v) => v > max * 0.95));
}

export function sprintSeg(run, finish, crop) {
  const a = crop ? run.i0 : 0;
  let b = run.n - 1;
  const d0 = run.d[a],
    reach = run.d[run.n - 1] - run.d[run.i0] >= finish - 8;
  let time = run.c.time_s[run.n - 1] - run.c.time_s[a];
  if (crop && reach) {
    let i = a;
    while (i < run.n - 1 && run.d[i] - d0 < finish) i++;
    b = i;
    const p = Math.max(a, i - 1),
      f = (finish - (run.d[p] - d0)) / (run.d[i] - run.d[p] || 1);
    time = run.c.time_s[p] + Math.max(0, Math.min(1, f)) * (run.c.time_s[i] - run.c.time_s[p]) - run.c.time_s[a];
  }
  // FIX 3 (routes): the sprint segment was hardcoded standing:true.
  const seg = makeSeg(run, 1, a, Math.max(b, a + 1), { time, complete: reach, standing: !run.partialStart });
  seg.partialStart = run.partialStart;
  return seg;
}

/** Value of channel v of segment s at route distance x. */
export function at(s, v, x) {
  const a = s.x,
    hi0 = a.length - 1;
  let lo = 0,
    hi = hi0;
  if (x < a[0] - 12 || x > a[hi0] + 12) return null;
  // The clamp window (clamp, below) is the filtering layer: outside the part of
  // the route the whole group covers a recording has no sample, and the clamp at
  // the end of this search would report the last sample it happens to hold as the
  // value there. That is how a shorter recording used to turn the difference in
  // *recording length* into a difference in driving time.
  const w = s.win;
  if (w && (x < w.a || x > w.b)) return null;
  while (lo < hi) {
    const m = (lo + hi) >> 1;
    if (a[m] < x) lo = m + 1;
    else hi = m;
  }
  if (!lo) return v[0];
  const f = a[lo] === a[lo - 1] ? 0 : (x - a[lo - 1]) / (a[lo] - a[lo - 1]);
  return typeof v[lo] === 'number' ? v[lo - 1] + (v[lo] - v[lo - 1]) * Math.max(0, Math.min(1, f)) : v[lo];
}

/**
 * Start alignment. A segment is clocked from its own first sample, so two
 * recordings of the same run whose windows open at different moments are
 * shifted in time: the one that started earlier is a fraction of a second
 * further along the lap at *every* point of the track. It then looks like a
 * slower car in the replay and shows up as a constant delta in every chart.
 * context/history/analyzer-start-alignment.md measures it on real files.
 *
 * The clock zero of every segment is moved to the moment it reaches a common
 * route distance X0 (the furthest first sample, kept within 25 m of the route
 * start so one window that opens mid-route cannot drag the others), and the two
 * ways to spend the extra time one recording holds and another does not are the
 * Start setting:
 *
 *   'inner' — the earlier window's head is cut, so every segment starts together
 *     at X0: the replay begins when every recording is present.
 *   'outer' — nothing is cut: the window that opens later waits, holding its
 *     first sample until its own data starts, and then runs in step.
 *
 * This is a start-of-track choice only. The playback always runs to the last
 * recorded moment (replay.ts), so nothing stops when one recording ends.
 *
 * s.t stays the display clock that the replay, the charts, the gap and the video
 * all read; s.shift is how far its zero moved, s.trim what that cut off the front
 * and s.end where the segment itself stops. s.tRaw keeps the recorded clock so
 * flipping a setting is lossless.
 */
export function syncStarts(segs, mode) {
  const outer = mode === 'outer';
  for (const s of segs) {
    s.tRaw = s.tRaw || s.t;
    s.t = s.tRaw;
    s.shift = 0;
    s.trim = 0;
    s.end = s.time;
  }
  if (segs.length < 2) return segs;
  const X0 = Math.min(25, Math.max(...segs.map((s) => s.x[0])));
  const reach = segs.map((s) => (s.x[s.n - 1] < X0 ? null : at(s, s.tRaw, X0)));
  const seen = reach.filter((v) => v != null);
  if (!seen.length) return segs;
  // outer keeps every recorded moment, so nobody may move to a negative clock:
  // the whole line is pushed out to the last arrival. inner cuts the heads.
  const zero = outer ? Math.max(...seen) : 0;
  segs.forEach((s, i) => {
    if (reach[i] == null) return;
    const shift = zero - reach[i];
    if (!shift) return;
    s.shift = shift;
    s.trim = Math.max(0, -shift);
    s.t = s.tRaw.map((v) => v + shift);
    s.end = s.time + shift;
  });
  return segs;
}

/**
 * The filtering layer. Every calculation — charts, gaps, corners, sections, head
 * to head, the report — reads the recordings through this window, so a value one
 * recording has is never compared with a value another one does not.
 *
 * The window is a **stretch of road**, and Start/End pick which one:
 *
 *   Start Common — from the furthest first sample: the road every recording drove,
 *                  which is also the point the clocks are aligned to.
 *   Start Full   — from the earliest first sample: the head one recording holds.
 *
 * The far end is the finish line, always: it is the fixed end the race is measured
 * to. The run-out past it is drawn by nothing but the playback clock, which runs
 * to the last recorded moment on its own (replay.ts).
 *
 * That is the whole meaning of the setting: which part of the track is used.
 * They do not touch the clock span — the playback always runs to the last recorded
 * moment and a car without samples there holds its last one and says so (replay.ts).
 * A span that stopped with the first recording was a stall in the middle of the
 * race, not a choice of range.
 *
 * context/history/analyzer-start-alignment.md, 'the filtering layer'.
 */
export function clamp(segs, startMode?, finish?) {
  if (!segs.length) return { a: 0, b: 0 };
  let lo = -Infinity, hi = Infinity, a = Infinity, b = -Infinity;
  for (const s of segs) {
    a = Math.min(a, s.x[0]);
    lo = Math.max(lo, s.x[0]);
    b = Math.max(b, s.x[s.n - 1]);
    hi = Math.min(hi, s.x[s.n - 1]);
  }
  // the absolute bound at() enforces: any road anyone recorded, never beyond it
  for (const s of segs) s.win = { a, b };
  // what the screens draw: from the start the setting asks for, to the finish line
  let wa = startMode === 'outer' ? a : lo,
    wb = Math.min(hi, finish == null ? hi : finish);
  if (!(wb > wa)) ((wa = a), (wb = b));
  return { a: wa, b: wb };
}

/** The road two recordings both drove: the range a comparison between them uses. */
export function shared(segs) {
  let a = -Infinity,
    b = Infinity;
  for (const s of segs) {
    a = Math.max(a, s.x[0]);
    b = Math.min(b, s.x[s.n - 1]);
  }
  if (!(b > a)) ((a = Math.min(...segs.map((s) => s.x[0]))), (b = Math.max(...segs.map((s) => s.x[s.n - 1]))));
  return { a, b };
}

/** Put every lap on one distance scale: the longest recording's. */
export function align(segs, A?) {
  // the scale belongs to the group, never to the lap that happens to be picked as
  // the reference: with the reference's own scale, swapping the two files moved
  // every sample of the other one and changed the measurements (docs, 'reference')
  A = A || segs.reduce((m, s) => (s.d[s.n - 1] > m.d[m.n - 1] ? s : m), segs[0]);
  const ax = A.c['pos_x'],
    ay = A.c['pos_y'];
  for (const s of segs) {
    if (s === A) {
      s.x = A.d;
      continue;
    }
    const bx = s.c['pos_x'],
      by = s.c['pos_y'];
    let j = 0,
      best = 0;
    s.x = [];
    for (let i = 0; i < s.n; i++) {
      let lo = Math.max(j - 50, 0),
        hi = Math.min(j + 250, A.n),
        m = 1e18;
      for (let k = lo; k < hi; k++) {
        const q = (ax[k] - bx[i]) ** 2 + (ay[k] - by[i]) ** 2;
        if (q < m) {
          m = q;
          j = k;
        }
      }
      if (m > 1600)
        for (let k = 0; k < A.n; k += 3) {
          const q = (ax[k] - bx[i]) ** 2 + (ay[k] - by[i]) ** 2;
          if (q < m) {
            m = q;
            j = k;
          }
        }
      best = Math.max(best, A.d[j]);
      s.x.push(best);
    }
    // Samples that come before the reference's first sample have no point on its
    // distance scale — the search clamps them all to A.d[0], so a head start
    // there looks like "standing at the start point". Give that head a negative
    // distance along the segment's own path instead, or which file is the
    // reference decides whether the head is measurable at all: with the later
    // window as the reference the sync silently found nothing to align.
    let head = 0;
    while (head < s.n && s.x[head] <= 0) head++;
    // one zero sample is a normal start; a real head also travelled some distance
    if (head > 1 && s.d[head - 1] > s.d[0] + 0.5) {
      // `|| 0` keeps the join with the reference start at +0, not -0
      for (let i = 0; i < head; i++) s.x[i] = -(s.d[head - 1] - s.d[i]) || 0;
    }
  }
}

/** Group recordings that drove the same route. Returns the new route list. */
export function groupRoutes(all, circuitMode) {
  const routes = [];
  const runs = all.filter((r) => r.d[r.n - 1] >= 200).sort((a, b) => b.d[b.n - 1] - a.d[a.n - 1]);
  for (const r of runs) {
    const g = routes.find((g) => sameRoute(r, g.rep));
    g ? g.runs.push(r) : routes.push({ rep: r, runs: [r] });
  }
  for (const g of routes) {
    g.runs.sort((a, b) => (a.id < b.id ? -1 : 1));
    g.id = g.runs[0].id;
    g.line = startLine(g.rep);
    const cr = g.runs.map((r) => ({ r, c: crossings(r, g.line) }));
    const auto = cr.some((x) => x.c.length >= 2 || (x.c.length === 1 && x.r.d[x.r.n - 1] - x.c[0].d > 200));
    g.circuit = circuitMode === 'on' || (circuitMode === 'auto' && auto);
  }
  routes.sort((a, b) => (a.id < b.id ? -1 : 1));
  return routes;
}

export function routeSegs(g, crop) {
  if (g.circuit)
    return g.runs.flatMap((r) => {
      const l = lapSegs(r, g.line, crop);
      officialTimes(r, l);
      return l;
    });
  const f = sprintFinish(g);
  g.finish = f;
  return g.runs.map((r) => sprintSeg(r, f, crop));
}

/**
 * Pick the lap the rest of the screen compares against, put every segment on its
 * distance scale, and report the route length used for chart axes.
 */
export function chooseRef(g, segs, refKey, crop) {
  // FIX 4 (routes): a run whose start was clipped is systematically faster than
  // the same lap recorded whole, so it must not become the reference by default.
  const eligible = segs.filter((s) => s.complete && !s.excluded);
  const whole = eligible.filter((s) => !s.run.partialStart);
  const ok = (whole.length ? whole : eligible).sort((a, b) => a.time - b.time);
  const A = segs.find((s) => s.key === refKey) || ok[0] || [...segs].sort((a, b) => b.d[b.n - 1] - a.d[a.n - 1])[0];
  align(segs);
  // the route length is the group's, not the reference's, for the same reason:
  // it is the axis every screen draws and the reference must not move it
  const len = g.circuit || !crop ? Math.max(...segs.map((s) => s.x[s.n - 1])) : g.finish;
  return { A, len };
}

export function label(s, isCircuit) {
  return s.avg ? s.name : s.run.name + (isCircuit ? ' · L' + s.lap : '');
}
