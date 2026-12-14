// Everything measured inside one lap: events from the feed, the per-lap stat
// block, corner detection on the reference lap, and the comparisons the screens
// use. Settings and the route length are arguments; the only memoisation is the
// per-segment cache the callers already rely on (`s.ev`, `s.st`).
import { km, mean, med, num, pctl, spd, unit } from './format';
import { at as at_ } from './routes';

/** Feed events (impacts, resets, landings, repairs, nitrous) in lap order. */
export function events(s) {
  if (s.ev) return s.ev;
  const c = s.c,
    out = [];
  const inc = (k, lab, info?, speed?) => {
    if (!c[k]) return;
    for (let i = 1; i < s.n; i++)
      if (c[k][i] > c[k][i - 1]) out.push({ i, label: lab, info: info ? info(i) : '', speed: speed?.(i) });
  };
  /* impactDir is the push the car received, in car axes: x forward, y left */
  const side = (i) => {
    if (!c['events_impact_dir_x']) return '';
    const x = c['events_impact_dir_x'][i],
      y = c['events_impact_dir_y'][i];
    return Math.abs(x) >= Math.abs(y) ? (x < 0 ? 'front' : 'rear') : y > 0 ? 'right side' : 'left side';
  };
  inc(
    'events_impacts',
    'Impact',
    (i) =>
      [c['events_impact_with']?.[i], side(i), num(+c['events_impact_dv']?.[i]) + ' m/s change']
        .filter(Boolean)
        .join(', '),
    c['events_impact_speed'] ? (i) => c['events_impact_speed'][i] * 3.6 : null,
  );
  inc('events_resets', 'Reset');
  inc('events_landings', 'Landing', (i) =>
    c['events_landing_air']
      ? num(c['events_landing_air'][i], 2) + ' s in the air, ' + num(c['events_landing_speed'][i]) + ' m/s down'
      : '',
  );
  inc('events_repairs', 'Repair');
  inc('events_nitrous_starts', 'Nitrous');
  return (s.ev = out.sort((a, b) => a.i - b.i));
}

export const isHard = (s, e, hard) =>
  e.label === 'Impact' && s.c['events_impact_dv'] && s.c['events_impact_dv'][e.i] > hard;

/**
 * FIX 5 (stats): yaw is exported by every logger, ang_vel_z is not. Rebuild the
 * yaw rate from yaw so corner detection and lateral g survive an export that
 * drops angVel. yaw wraps at +-PI, so the difference must be unwrapped first:
 * on wrapped yaw the raw derivative correlates with ang_vel_z at -0.06, on
 * unwrapped yaw at 0.93.
 */
const YAW_G = 0.82; // ang_vel_z / d(yaw)/dt, measured on this game build

export function yawRateOf(seg) {
  const y = seg.c.yaw;
  if (!y) return null;
  // The derivative needs no rescaling to find corners: unscaled it reproduces
  // every measured corner within 2 m. The 0.82 gain only matches the physical
  // magnitude (lateral g), and it is a property of the game build, so it should
  // be fitted once from any recording that carries both channels.
  const out = new Array(seg.n).fill(0);
  let prev = y[0];
  for (let i = 1; i < seg.n; i++) {
    let v = y[i];
    const d = v - prev;
    if (d > Math.PI) v -= 2 * Math.PI;
    else if (d < -Math.PI) v += 2 * Math.PI;
    out[i] = (v - prev) / Math.max(1e-4, seg.t[i] - seg.t[i - 1]);
    prev = v;
  }
  return out;
}

/** The stat block for one lap. Memoised on the segment, as before. */
export function stats(s, settings) {
  if (s.st) return s.st;
  const c = s.c,
    w = c['ang_vel_z'] || yawRateOf(s);
  let lock = 0,
    nos = 0,
    nosUsed = 0,
    hand = 0,
    limit = 0,
    T = 0,
    thr = 0,
    brk = 0,
    coast = 0,
    spin = 0,
    both = 0,
    rough = 0,
    air = 0,
    apps = 0,
    taps = 0,
    flips = 0,
    sign = 0;
  const slides = [],
    turn = [],
    g = [],
    shift = {},
    full = settings.full / 100;
  for (let i = 1; i < s.n; i++) {
    const dt = Math.max(0, s.t[i] - s.t[i - 1]),
      th = c.throttle ? c.throttle[i] : 0,
      br = c.brake ? c.brake[i] : 0;
    T += dt;
    if (th > 0.98) thr += dt;
    if (br > 0.5) {
      brk += dt;
      if (c.brake[i - 1] <= 0.5) apps++;
    }
    if (th < 0.05 && br < 0.05) coast += dt;
    if (th > 0.5 && br > 0.5) both += dt;
    /* slipLong is m/s: positive spinning, negative locked */
    if (c['wheel_slip_long_0']) {
      const sl = [0, 1, 2, 3].map((k) => c['wheel_slip_long_' + k][i]);
      if (th > 0.5 && s.kmh[i] > 3 && Math.max(...sl) > 1.5) spin += dt;
      if ((br > 0.1 || c.handbrake?.[i] > 0.1) && s.kmh[i] > 15 && Math.min(...sl) < -1.5) lock += dt;
    }
    if (c.nitrous_on?.[i]) nos += dt;
    if (c.nitrous) nosUsed += Math.max(0, c.nitrous[i - 1] - c.nitrous[i]);
    if (c.handbrake?.[i] > 0.5) hand += dt;
    if (c.rpm_redline && c.gear?.[i] > 0 && th > 0.9 && c.rpm[i] >= c.rpm_redline[i] * 0.995) limit += dt;
    if (c.slip_deg && s.kmh[i] > 40 && !c.airborne?.[i]) slides.push(Math.abs(c.slip_deg[i]));
    if (c['wheel_surface_0'] && [0, 1, 2, 3].some((k) => String(c['wheel_surface_' + k][i]).startsWith('ROUGH')))
      rough += dt;
    if (c.airborne && c.airborne[i]) air += dt;
    if (c.steer) {
      const v = c.steer[i];
      if (Math.abs(v) > full && Math.abs(c.steer[i - 1]) <= full) taps++;
      if (Math.abs(v) > 0.3) {
        const q = Math.sign(v);
        if (sign && q !== sign) flips++;
        sign = q;
      }
      if (s.kmh[i] > 60 && Math.abs(v) > 0.5) turn.push(i);
    }
    // FIX 5b: calibrate the derived rate when it comes from yaw
    if (w) g.push(Math.abs(c.speed_mps[i] * w[i] * (c['ang_vel_z'] ? 1 : YAW_G)) / 9.81);
    if (c.gear && c.rpm && c.gear[i] === c.gear[i - 1] + 1 && c.gear[i - 1] > 0) {
      let top = 0;
      for (let j = Math.max(0, i - 8); j < i; j++) top = Math.max(top, c.rpm[j]);
      (shift[c.gear[i - 1] + '→' + c.gear[i]] ||= []).push(top);
    }
  }
  const pc = (v) => (T ? (100 * v) / T : 0),
    dist = (s.d[s.n - 1] || 1) / 1000,
    hard = events(s).filter((e) => isHard(s, e, settings.hard)).length;
  const us =
    s.slipF && turn.length > 30 ? med(turn.map((i) => s.slipF[i])) / (med(turn.map((i) => s.slipR[i])) || 1) : null;
  // FIX 6 (stats): a channel that is not in the file was reported as a measured
  // zero, which reads as "no wheelspin, no lockup, no impacts". Absent is null.
  const has = (k) => !!c[k];
  return (s.st = {
    time: s.time,
    top: Math.max(...s.kmh),
    avg: s.time ? (s.d[s.n - 1] / s.time) * 3.6 : null,
    thr: pc(thr),
    brk: pc(brk),
    coast,
    spin: has('wheel_slip_long_0') ? spin : null,
    lock: has('wheel_slip_long_0') ? lock : null,
    nos: has('nitrous_on') ? nos : null,
    nosUsed,
    hand,
    limit,
    slide: slides.length ? pctl(slides, 0.99) : null,
    both,
    apps,
    taps: taps / dist,
    flips: flips / dist,
    hits: has('events_impacts') ? hard : null,
    impacts: has('events_impacts') ? events(s).filter((e) => e.label === 'Impact').length : null,
    rough: has('wheel_surface_0') ? pc(rough) : null,
    air: has('airborne') ? air : null,
    g: g.length ? pctl(g, 0.95) : null,
    rpm: c.rpm ? Math.max(...c.rpm) : null,
    us,
    shift: Object.fromEntries(Object.entries(shift).map(([k, v]) => [k, med(v)])),
  });
}

export function segment(s, a, b) {
  // The value at a distance is the sample there, nothing else. There used to be
  // two shortcuts: a section starting at the route start took the segment's first
  // clock, and one ending at the last metre took its recording end. Both turned a
  // distance into 'some clock this file has', so a recording that stopped earlier
  // reported a shorter time at the *same* road position and looked faster. at()
  // now refuses anything outside the clamp window, and the window is what keeps
  // every caller inside its recording.
  const t0 = at_(s, s.t, a),
    t1 = at_(s, s.t, b);
  if (t0 == null || t1 == null) return null;
  let min = 1e9;
  for (let x = a; x <= b; x += 4) {
    const v = at_(s, s.kmh, x);
    if (v != null && v < min) min = v;
  }
  return { time: t1 - t0, in: at_(s, s.kmh, a), min, out: at_(s, s.kmh, b) };
}

/** Fixed-length sections used for the "best possible lap" sum, inside the window. */
export function sections(win, step) {
  const lo = win.a,
    hi = win.b,
    out = [];
  for (let a = lo; a < hi - step * 0.2; a += step) out.push([a, a + step > hi - step * 0.2 ? hi : a + step]);
  return out;
}

/** Corners on the reference lap: steering changes that hold for more than 35 m. */
export function corners(A, len) {
  // corners live inside the clamp window like every other measurement
  const win = A.win || { a: 0, b: len };
  // FIX 7 (stats): derive the rate when ang_vel_z is missing instead of
  // returning no corners at all, and say that the corners are derived.
  const derived = !A.c['ang_vel_z'];
  const w = A.c['ang_vel_z'] || yawRateOf(A),
    raw = [];
  if (!w) return [];
  let start = null,
    sign = 0;
  for (let i = 0; i <= A.n; i++) {
    let v = 0;
    if (i < A.n) {
      let t = 0,
        n = 0;
      for (let k = Math.max(0, i - 8); k < Math.min(A.n, i + 8); k++) {
        t += w[k];
        n++;
      }
      t /= n;
      v = Math.abs(t) > 0.3 && A.kmh[i] > 30 ? Math.sign(t) : 0;
    }
    if (v !== sign) {
      if (sign && A.d[i - 1] - A.d[start] > 35) raw.push([A.d[start], A.d[i - 1], sign]);
      start = i;
      sign = v;
    }
  }
  const m = [];
  for (const [a, b, dir] of raw) {
    const p = m[m.length - 1];
    const same = p && dir > 0 === p.votes[0] > p.votes[1];
    // FIX 8 (stats): the merge existed to rejoin one corner whose smoothed rate
    // dips below the threshold, but a 90 m gap / 450 m span also swallowed four
    // separate corners (98-438 m) and chained unrelated ones. Rejoin only the
    // same sign across a short gap.
    if (p && same && a - p.b < 25 && b - p.a < 250) {
      p.b = b;
      p.votes[dir > 0 ? 0 : 1] += b - a;
    } else m.push({ a, b, votes: dir > 0 ? [b - a, 0] : [0, b - a] });
  }
  // FIX 8 (stats): the old merge kept the last raw sign and flipped the label to
  // 'S-bend' on the first disagreement. A 150 m window with 59 left samples and
  // 42 right ones was being called 'right'.
  const dirOf = (q) =>
    q.votes[0] === q.votes[1] ? 'S-bend' : q.votes[0] > q.votes[1] ? 'left' : 'right';
  const list = [];
  // FIX 11 (stats): a real corner holds its sign; a noisier signal (yaw rate
  // from quantised yaw) drops in and out. Requiring the rate to stay above
  // threshold for 85% of the raw window removed the one false corner a derived
  // rate produced while every measured corner sat at 97-100%. The test runs on
  // the raw extent, before the +-90 m display padding is added.
  const hold = (c) => {
    let on = 0,
      n = 0;
    for (let i = 0; i < A.n; i++) {
      if (A.d[i] < c.a || A.d[i] > c.b) continue;
      n++;
      if (Math.abs(w[i]) > 0.3) on++;
    }
    return n ? on / n >= 0.85 : false;
  };
  const dv = A.c['events_impact_dv'],
    cnt = A.c['events_impacts'];
  // FIX 9b (stats): impactDv is latched - it holds the last hit's value on every
  // later sample - so "dv > 5" matches hundreds of frames. A hit is a counter
  // increment, the rule events() already uses. The test also has to run on the
  // raw extent plus a small margin: the wall hit sat 1.4 m past the raw end of
  // the last corner window.
  // A wall hit ends a corner as often as it fakes one, so the hit only
  // disqualifies the window when it is what started the yaw: within the first
  // 10 m. A corner the driver crashes out of at its exit is still a corner -
  // 1230-1267 m was held at full lock with the yaw rate at -1 rad/s for 36 m,
  // and the car only met the wall at 1267 m.
  const crash = (c) => {
    if (!cnt && !dv) return false;
    const lo = Math.max(0, c.a - 10),
      hi = c.a + 10;
    for (let i = 1; i < A.n; i++) {
      const hit = cnt ? cnt[i] > cnt[i - 1] : dv[i] > 5 && dv[i] !== dv[i - 1];
      if (hit && (!dv || dv[i] > 5) && A.d[i] >= lo && A.d[i] <= hi) return true;
    }
    return false;
  };
  for (const c of m) {
    if (c.a >= win.b) break;
    if (!hold(c) || crash(c)) continue;
    const prev = list.length ? list[list.length - 1].b : win.a;
    const a = Math.max(prev, c.a - 90, win.a),
      b = Math.min(len, win.b, c.b + 40);
    if (b <= a) continue;
    list.push({ a, b, dir: dirOf(c), n: list.length, derived });
  }
  const res = list.filter((c) => c.b - c.a > 30);
  res.forEach((c, i) => (c.n = i));
  return res;
}

export const cornerName = (c) => 'T' + (c.n + 1) + ' ' + c.dir + ' · ' + km(c.a) + ' km';

export function detail(s, a, b, hard) {
  const r = segment(s, a, b);
  if (!r) return null;
  let brake = null,
    apex = a,
    full = null,
    min = 1e9,
    lifted = false;
  for (let x = a; x <= b; x += 2) {
    const v = at_(s, s.kmh, x);
    if (v == null) continue;
    if (v < min) {
      min = v;
      apex = x;
    }
    if (brake == null && s.c.brake && at_(s, s.c.brake, x) > 0.5) brake = x;
  }
  if (s.c.throttle)
    for (let x = a; x <= b; x += 2) {
      const t = at_(s, s.c.throttle, x);
      if (t == null) continue;
      if (t < 0.5) lifted = true;
      else if (lifted && t > 0.95 && x >= apex - 20) {
        full = x;
        break;
      }
    }
  const hit = !s.avg && events(s).some((e) => isHard(s, e, hard) && s.x[e.i] >= a && s.x[e.i] <= b);
  return Object.assign(r, { brake, apex, full, hit });
}

export function reasons(me, best, units) {
  const w = [];
  if (me.hit && !best.hit) w.push('hit a wall');
  if (me.brake != null && best.brake == null) w.push('braked where the faster lap did not');
  else if (me.brake != null && best.brake - me.brake > 8)
    w.push('braked ' + Math.round(best.brake - me.brake) + ' m earlier');
  if (best.in - me.in > 5) w.push('arrived ' + Math.round(spd(best.in - me.in, units)) + ' ' + unit(units) + ' slower');
  if (best.min - me.min > 4)
    w.push('slowest point ' + Math.round(spd(best.min - me.min, units)) + ' ' + unit(units) + ' lower');
  if (me.full != null && best.full != null && me.full - best.full > 10)
    w.push('full throttle ' + Math.round(me.full - best.full) + ' m later');
  if (best.out - me.out > 5)
    w.push('left ' + Math.round(spd(best.out - me.out, units)) + ' ' + unit(units) + ' slower');
  return w.join(', ') || 'small losses throughout';
}

export const fastest = (list) => [...list].sort((a, b) => a.time - b.time)[0] || null;

/** the recording order key: run id, then the lap number padded to sort with it */
export const orderKey = (s) => s.run.id + String(s.lap).padStart(3, '0');
export const byOrder = (a, b) => (orderKey(a) > orderKey(b) ? 1 : orderKey(a) < orderKey(b) ? -1 : 0);

export const newest = (list) => (list.length ? list.reduce((a, b) => (orderKey(a) > orderKey(b) ? a : b)) : null);

export function theoretical(list, secs) {
  if (!list.length) return null;
  // FIX 10 (stats): with a single recording the "best possible" sum is that very
  // lap, so it silently restates the lap time (and any window difference in it).
  // Two copies of the same file are not two laps either.
  if (new Set(list.map((s) => Math.round(s.time * 1000))).size < 2) return null;
  let sum = 0;
  for (const [a, b] of secs) {
    const t = list
      .map((s) => segment(s, a, b))
      .filter(Boolean)
      .map((r) => r.time);
    if (!t.length) return null;
    sum += Math.min(...t);
  }
  return sum;
}

export const spread = (a) => {
  const m = mean(a);
  return a.length > 1 ? Math.sqrt(mean(a.map((v) => (v - m) ** 2))) : null;
};
