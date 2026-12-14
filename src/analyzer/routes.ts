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
  while (lo < hi) {
    const m = (lo + hi) >> 1;
    if (a[m] < x) lo = m + 1;
    else hi = m;
  }
  if (!lo) return v[0];
  const f = a[lo] === a[lo - 1] ? 0 : (x - a[lo - 1]) / (a[lo] - a[lo - 1]);
  return typeof v[lo] === 'number' ? v[lo - 1] + (v[lo] - v[lo - 1]) * Math.max(0, Math.min(1, f)) : v[lo];
}

/** Put every lap on the reference lap's distance scale. */
export function align(segs, A) {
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
  align(segs, A);
  const len = g.circuit ? A.d[A.n - 1] : crop ? g.finish : A.d[A.n - 1];
  return { A, len };
}

export function label(s, isCircuit) {
  return s.avg ? s.name : s.run.name + (isCircuit ? ' · L' + s.lap : '');
}
