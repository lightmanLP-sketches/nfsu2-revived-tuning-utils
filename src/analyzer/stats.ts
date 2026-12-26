// Everything measured inside one lap: events from the feed, the per-lap stat
// block, corner detection on the reference lap, and the comparisons the screens
// use. Settings and the route length are arguments; the only memoisation is the
// per-segment cache the callers already rely on (`s.ev`, `s.st`).
import { amax, km, mean, med, num, pctl, spd, unit } from './format';
import { at as at_ } from './routes';
import { YAW_G, hasYawRate, yawRateChannel, yawRateOf } from './analysis/yaw';
import { balanceOf } from './analysis/balance';
import type { BalanceResult, CarEvent, Channel, ClampWindow, Corner, ManualCorner, RunColumns, Segment, SegmentDetail, SegmentMeasurement, SegmentStats, Settings } from './model';

export { YAW_G, yawRateOf };

interface RawCorner {
  a: number;
  b: number;
  i: number;
  j: number;
  side: 'left' | 'right';
  ang: number;
}
interface MergedCorner {
  a: number;
  b: number;
  i: number;
  j: number;
  parts: RawCorner[];
}

/** Feed events (impacts, bumps, resets, landings, repairs, nitrous) in lap order. */
export function events(s: Segment, units: string = 'kmh'): CarEvent[] {
  if (s.ev && s.evUnits === units) return s.ev;
  const c = s.c,
    out: CarEvent[] = [];
  const inc = (
    key: string,
    label: string,
    info?: (i: number) => string,
    speed?: (i: number) => number | undefined,
  ): void => {
    const values = c[key];
    if (!values) return;
    for (let i = 1; i < s.n; i++)
      if (Number(values[i]) > Number(values[i - 1]))
        out.push({ i, label, info: info ? info(i) : '', speed: speed?.(i) });
  };
  /* impactDir is the push the car received, in car axes: x forward, y left */
  const side = (i: number): string => {
    if (!c['events_impact_dir_x']) return '';
    const x = Number(c['events_impact_dir_x'][i]),
      y = Number(c['events_impact_dir_y'][i]);
    return Math.abs(x) >= Math.abs(y) ? (x < 0 ? 'front' : 'rear') : y > 0 ? 'right side' : 'left side';
  };
  /* a hit is a crash when it is a wall, a car, or anything else that pushed the
     car sideways. The ground pushing it up (kerbs, ramps, landing a jump) is a
     bump, not a crash. */
  const landT: number[] = [];
  if (c.events_landings)
    for (let i = 1; i < s.n; i++)
      if (c.events_landings[i] > c.events_landings[i - 1]) landT.push(s.t[i]);
  const ground = (i: number): boolean => {
    const w = c.events_impact_with?.[i],
      z = c.events_impact_dir_z?.[i];
    if (w === 'wall' || w === 'car') return false;
    if (z != null && Math.abs(z) >= 0.5) return true;
    const t = s.t[i];
    return (
      landT.some((l) => t >= l - 0.15 && t <= l + 0.6) || (c.airborne && c.airborne[Math.max(0, i - 2)] > 0)
    );
  };
  if (c.events_impacts)
    for (let i = 1; i < s.n; i++) {
      if (!(c.events_impacts[i] > c.events_impacts[i - 1])) continue;
      const g_ = ground(i);
      out.push({
        i,
        label: g_ ? 'Bump' : 'Impact',
        info: g_
          ? 'kerb, ramp or landing, ' + num(+c.events_impact_dv?.[i]) + ' m/s'
          : [c.events_impact_with?.[i], side(i), num(+c.events_impact_dv?.[i]) + ' m/s change']
              .filter(Boolean)
              .join(', '),
        speed: c.events_impact_speed ? c.events_impact_speed[i] * 3.6 : undefined,
      });
    }
  inc('events_resets', 'Reset');
  inc('events_landings', 'Landing', (i) =>
    c.events_landing_air
      ? num(c.events_landing_air[i], 2) +
        ' s in the air, ' +
        (c.events_landing_speed
          ? num(spd(c.events_landing_speed[i] * 3.6, units)) + ' ' + unit(units) + ' down'
          : '')
      : '',
  );
  inc('events_repairs', 'Repair');
  inc('events_nitrous_starts', 'Nitrous');
  s.evUnits = units;
  return (s.ev = out.sort((a, b) => a.i - b.i));
}

export const isHard = (s: Segment, e: CarEvent, hard: number): boolean =>
  e.label === 'Impact' && !!s.c.events_impact_dv && Number(s.c.events_impact_dv[e.i]) > hard;

/** The stat block for one lap. Memoised on the segment, as before. */
export type StatsSettings = Partial<Settings>;

export function stats(s: Segment, settings: StatsSettings = {}): SegmentStats {
  const pOn = Math.max(0.015, (settings.pedalOn ?? 5) / 100);
  const fullAt = Math.min(0.999, (settings.fullAt ?? 95) / 100);
  const full = (settings.full ?? 95) / 100;
  const hardLimit = settings.hard ?? 5;
  const stKey = [pOn, fullAt, full, hardLimit, settings.underDeg ?? 4, settings.overAngle ?? 6].join('|');
  if (s.st && s.stKey === stKey) return s.st;
  const c = s.c,
    w = yawRateChannel(s);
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
    sign = 0,
    part = 0,
    bsum = 0,
    trail = 0,
    move = 0;
  const slides: number[] = [],
    turn: number[] = [],
    g: number[] = [],
    shift: Record<string, number[]> = {};
  const kmh = s.kmh,
    slip0 = c.wheel_slip_long_0,
    slip1 = c.wheel_slip_long_0 ? (c.wheel_slip_long_1 as Channel) : null,
    slip2 = c.wheel_slip_long_0 ? (c.wheel_slip_long_2 as Channel) : null,
    slip3 = c.wheel_slip_long_0 ? (c.wheel_slip_long_3 as Channel) : null,
    surf0 = c.wheel_surface_0,
    surf1 = c.wheel_surface_0 ? (c.wheel_surface_1 as Channel) : null,
    surf2 = c.wheel_surface_0 ? (c.wheel_surface_2 as Channel) : null,
    surf3 = c.wheel_surface_0 ? (c.wheel_surface_3 as Channel) : null;
  for (let i = 1; i < s.n; i++) {
    const dt = Math.max(0, s.t[i] - s.t[i - 1]),
      th = c.throttle ? c.throttle[i] : 0,
      br = c.brake ? c.brake[i] : 0,
      speed = kmh[i];
    T += dt;
    if (th >= fullAt) thr += dt;
    else if (th > pOn) part += dt;
    if (br > pOn) {
      brk += dt;
      bsum += br * dt;
      if (c.brake[i - 1] <= pOn) apps++;
    }
    if (th <= pOn && br <= pOn) coast += dt;
    if (th > pOn && br > pOn) both += dt;
    if (br > pOn && Math.abs(c.steer?.[i] || 0) > 0.15) trail += dt;
    if (c.steer) move += Math.abs(c.steer[i] - c.steer[i - 1]);
    /* slipLong is m/s: positive spinning, negative locked */
    if (slip0) {
      const sl0 = Number(slip0[i]),
        sl1 = Number(slip1![i]),
        sl2 = Number(slip2![i]),
        sl3 = Number(slip3![i]);
      if (th > 0.5 && speed > 3 && Math.max(sl0, sl1, sl2, sl3) > 1.5) spin += dt;
      if ((br > 0.1 || (c.handbrake?.[i] ?? 0) > 0.1) && speed > 15 && Math.min(sl0, sl1, sl2, sl3) < -1.5) lock += dt;
    }
    if (c.nitrous_on?.[i]) nos += dt;
    if (c.nitrous) nosUsed += Math.max(0, c.nitrous[i - 1] - c.nitrous[i]);
    if ((c.handbrake?.[i] ?? 0) > 0.5) hand += dt;
    {
      const top = c.rpm_max?.[i] || c.rpm_redline?.[i];
      if (top && (c.gear?.[i] ?? 0) > 0 && th > 0.9 && c.rpm && c.rpm[i] >= top * 0.985) limit += dt;
    }
    if (c.slip_deg && speed > 40 && !c.airborne?.[i]) slides.push(Math.abs(c.slip_deg[i]));
    if (surf0 && (String(surf0[i]).startsWith('ROUGH') || String(surf1![i]).startsWith('ROUGH') || String(surf2![i]).startsWith('ROUGH') || String(surf3![i]).startsWith('ROUGH')))
      rough += dt;
    if (c.airborne && c.airborne[i]) air += dt;
    if (c.steer) {
      const v = c.steer[i];
      if (Math.abs(v) > full && Math.abs(c.steer[i - 1]) <= full) taps++;
      if (Math.abs(v) > 0.12) {
        const q = Math.sign(v);
        if (sign && q !== sign) flips++;
        sign = q;
      }
      if (speed > 60 && Math.abs(v) > 0.5) turn.push(i);
    }
    // w is normalized to the measured ang_vel_z scale (derived uses YAW_G).
    if (w) g.push(Math.abs(c.speed_mps[i] * w[i]) / 9.81);
    if (c.gear && c.rpm && c.gear[i] === c.gear[i - 1] + 1 && c.gear[i - 1] > 0) {
      let top = 0;
      for (let j = Math.max(0, i - 8); j < i; j++) top = Math.max(top, c.rpm[j]);
      (shift[c.gear[i - 1] + '→' + c.gear[i]] ||= []).push(top);
    }
  }
  const pc = (v: number): number => (T ? (100 * v) / T : 0),
    span = T > 0 && s.time > 0 ? s.time / T : 1,
    dur = (v: number): number => v * span,
    dist = (s.d[s.n - 1] || 1) / 1000,
    hard = events(s).filter((e) => isHard(s, e, hardLimit)).length;
  // FIX 6 (stats): a channel that is not in the file was reported as a measured
  // zero, which reads as "no wheelspin, no lockup, no impacts". Absent is null.
  const has = (k: string): boolean => {
    const a = c[k];
    return Boolean(a) && (a instanceof Float64Array || Array.isArray(a)) && Array.from(a as ArrayLike<unknown>).some((v) => v != null && v !== '');
  },
    ped = has('throttle') && has('brake');
  const slipRatio =
    s.slipF && turn.length > 30 && s.slipR
      ? (med(turn.map((i) => s.slipF![i])) ?? 0) / ((med(turn.map((i) => s.slipR![i])) ?? 0) || 1)
      : null;
  const bal = balanceOf(s, settings);
  s.stKey = stKey;
  return (s.st = {
    time: s.time,
    top: amax(s.kmh),
    avg: s.time ? (s.d[s.n - 1] / s.time) * 3.6 : null,
    thr: ped ? pc(thr) : null,
    brk: ped ? pc(brk) : null,
    part: ped ? pc(part) : null,
    bavg: ped && brk ? (100 * bsum) / brk : null,
    trail: ped ? dur(trail) : null,
    move: move / dist,
    coast: ped ? dur(coast) : null,
    spin: has('wheel_slip_long_0') ? dur(spin) : null,
    lock: has('wheel_slip_long_0') ? dur(lock) : null,
    nos: has('nitrous_on') ? dur(nos) : null,
    nosUsed: has('nitrous') ? nosUsed : null,
    hand: has('handbrake') ? dur(hand) : null,
    limit: has('rpm_max') || has('rpm_redline') ? dur(limit) : null,
    slide: slides.length ? pctl(slides, 0.99) : null,
    both: ped ? dur(both) : null,
    apps: ped ? apps : null,
    taps: taps / dist,
    flips: flips / dist,
    hits: has('events_impacts') ? hard : null,
    impacts: has('events_impacts') ? events(s).filter((e) => e.label === 'Impact').length : null,
    rough: has('wheel_surface_0') ? pc(rough) : null,
    air: has('airborne') ? dur(air) : null,
    g: g.length ? pctl(g, 0.95) : null,
    rpm: c.rpm ? amax(c.rpm) : null,
    /** handling balance share (oversteer minus understeer), -1..1 */
    us: bal ? bal.q : null,
    slipRatio,
    balance: bal ? bal.q : null,
    bal,
    shift: Object.fromEntries(Object.entries(shift).map(([k, v]) => [k, med(v) ?? 0])),
  });
}

export function segment(s: Segment, a: number, b: number): SegmentMeasurement | null {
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
export function sections(win: ClampWindow, step: number): [number, number][] {
  const lo = win.a,
    hi = win.b,
    out: [number, number][] = [];
  if (!(step > 0)) return hi > lo ? [[lo, hi]] : [];
  for (let a = lo; a < hi - step * 0.2; a += step) out.push([a, a + step > hi - step * 0.2 ? hi : a + step]);
  return out;
}

/** Corners on the reference lap: steering changes that hold for more than 35 m. */
export function corners(A: Segment, len: number, pedalOn = 0.05): Corner[] {
  // corners live inside the clamp window like every other measurement
  const win = A.win || { a: 0, b: len };
  // FIX 7 (stats): derive the rate when ang_vel_z is missing instead of
  // returning no corners at all, and say that the corners are derived.
  const derived = !hasYawRate(A);
  const w: number[] | Float64Array | null = yawRateChannel(A),
    raw: RawCorner[] = [];
  if (!w) return [];
  let start: number | null = null,
    sign = 0,
    turned = 0,
    rate = 0;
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
      rate = Math.abs(t);
      v = rate > 0.3 && A.kmh[i] > 30 ? Math.sign(t) : 0;
    }
    if (v !== sign) {
      if (sign && A.d[i - 1] - A.d[start] > 35)
        raw.push({
          a: A.d[start],
          b: A.d[i - 1],
          i: start,
          j: i - 1,
          side: sign > 0 ? 'left' : 'right',
          ang: turned,
        });
      start = i;
      sign = v;
      turned = 0;
    }
    if (sign && i > 0 && i < A.n)
      turned += rate * Math.max(0, A.t[i] - A.t[i - 1]) * (180 / Math.PI);
  }
  /* Was the driver on the brake or off the throttle anywhere across the join?
     Then the pieces are one complex corner (an S-bend or a chicane), not two
     corners that happen to follow each other. FIX 8 still holds: a gap alone
     never fuses separate corners; the merge needs a real sign change across the
     join or a short gap, and the total span stays under 450 m. */
  const busy = (p: { j: number }, q: { i: number }): boolean => {
    for (let i = Math.max(0, p.j - 20); i < Math.min(A.n, q.i + 20); i++)
      if ((A.c.brake?.[i] > pedalOn) || (A.c.throttle && A.c.throttle[i] < 0.6)) return true;
    return false;
  };
  const m: MergedCorner[] = [];
  for (const c of raw) {
    const p = m[m.length - 1],
      gap = p ? c.a - p.b : 1e9;
    const join =
      p &&
      gap < 90 &&
      c.b - p.a < 450 &&
      (busy(p, c) ||
        (gap < 40 &&
          (Math.min(c.ang, p.parts[p.parts.length - 1].ang) < 35 ||
            c.side === p.parts[p.parts.length - 1].side)));
    if (join) {
      p.b = c.b;
      p.j = c.j;
      p.parts.push(c);
    } else m.push({ a: c.a, b: c.b, i: c.i, j: c.j, parts: [c] });
  }
  const turnName = (c: MergedCorner): string => {
    const sides = c.parts.map((p) => p.side).filter((v, i, a) => v !== a[i - 1]),
      ang = c.parts.reduce((sum, p) => sum + p.ang, 0),
      span = c.parts.reduce((sum, p) => sum + (p.b - p.a), 0),
      radius = span / Math.max(0.05, (ang * Math.PI) / 180);
    if (sides.length > 2) return 'Esses (' + sides.map((v) => v[0].toUpperCase()).join('-') + ')';
    if (sides.length === 2) {
      const lr = sides.map((v) => v[0].toUpperCase()).join('-');
      return (c.b - c.a < 150 ? 'Chicane ' : 'S-bend ') + lr;
    }
    const side = sides[0],
      Side = side[0].toUpperCase() + side.slice(1);
    if (ang >= 130) return radius < 70 ? 'Hairpin ' + side : 'Long ' + side;
    if (ang < 30) return 'Kink ' + side;
    if (radius < 55) return 'Tight ' + side;
    if (radius > 170) return 'Fast ' + side;
    return Side;
  };
  // FIX 11 (stats): a real corner holds its sign; a noisier signal (yaw rate
  // from quantised yaw) drops in and out. Requiring the rate to stay above
  // threshold for 85% of the raw window removed the one false corner a derived
  // rate produced while every measured corner sat at 97-100%. The test runs on
  // the raw extent, before the +-90 m display padding is added, and only on the
  // turning pieces: between the two halves of an S-bend the car goes straight, and
  // counting that dropped S-bends, chicanes and esses altogether (REG-90002).
  const hold = (c: MergedCorner): boolean => {
    let on = 0,
      n = 0;
    for (const part of c.parts)
      for (let i = part.i; i <= part.j; i++) {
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
  const crash = (c: MergedCorner): boolean => {
    if (!cnt && !dv) return false;
    const lo = Math.max(0, c.a - 10),
      hi = c.a + 10;
    for (let i = 1; i < A.n; i++) {
      const hit = cnt ? cnt[i] > cnt[i - 1] : dv[i] > 5 && dv[i] !== dv[i - 1];
      if (hit && (!dv || dv[i] > 5) && A.d[i] >= lo && A.d[i] <= hi) return true;
    }
    return false;
  };
  const list: Corner[] = [];
  for (const c of m) {
    if (c.a >= win.b) break;
    if (!hold(c) || crash(c)) continue;
    const prev = list.length ? list[list.length - 1].b : win.a;
    const a = Math.max(prev, c.a - 90, win.a),
      b = Math.min(len, win.b, c.b + 40);
    if (b <= a) continue;
    const sides = new Set(c.parts.map((p) => p.side));
    list.push({
      a, b, dir: turnName(c), n: list.length, derived,
      core: [c.a, c.b],
      side: sides.size === 1 ? c.parts[0].side : null,
      turn: c.parts.reduce((sum, p) => sum + p.ang, 0),
    });
  }
  const res = list.filter((c) => c.b - c.a > 30);
  res.forEach((c, i) => (c.n = i));
  return res;
}

export const cornerName = (c: Corner): string =>
  (c.manual ? 'M' + c.k : 'T' + ((c.n ?? 0) + 1)) + ' ' + (c.dir ?? '') + ' · ' + km(c.a) + ' km';

/** Detected turns plus the stretches picked by hand (kept after them, so numbers do not shift). */
export function allCorners(auto: Corner[], manual: ManualCorner[] | undefined, len: number): Corner[] {
  const mine = (manual || [])
    .filter((m) => m.a < len)
    .map((m, i) => ({
      a: m.a,
      b: Math.min(len, m.b),
      dir: m.name,
      manual: true,
      id: m.id,
      k: i + 1,
    }));
  return [...auto, ...mine.map((c, i) => ({ ...c, n: auto.length + i }))];
}

export function detail(s: Segment, a: number, b: number, hard: number, settings: StatsSettings = {}): SegmentDetail | null {
  const r = segment(s, a, b);
  if (!r) return null;
  const pOn = Math.max(0.015, (settings.pedalOn ?? 5) / 100),
    fullAt = Math.min(0.999, (settings.fullAt ?? 95) / 100);
  let brake: number | null = null,
    apex = a,
    full: number | null = null,
    min = 1e9,
    lifted = false;
  for (let x = a; x <= b; x += 2) {
    const v = at_(s, s.kmh, x);
    if (v == null) continue;
    if (v < min) {
      min = v;
      apex = x;
    }
    if (
      brake == null &&
      s.c.brake &&
      at_(s, s.c.brake, x) > pOn &&
      at_(s, s.c.brake, Math.min(b, x + 4)) > pOn
    )
      brake = x;
  }
  if (s.c.throttle)
    for (let x = a; x <= b; x += 2) {
      const t = at_(s, s.c.throttle, x);
      if (t == null) continue;
      if (t < fullAt - 0.15) lifted = true;
      else if (lifted && t >= fullAt && x >= apex - 20) {
        full = x;
        break;
      }
    }
  const hit = !s.avg && events(s).some((e) => isHard(s, e, hard) && s.x[e.i] >= a && s.x[e.i] <= b);
  // Average speed through the stretch (km/h), as the corners table shows it.
  const avg = r.time > 0 ? ((b - a) / r.time) * 3.6 : null;
  return Object.assign(r, { brake, apex, full, hit, avg });
}

export function reasons(me: SegmentDetail, best: SegmentDetail, units: string): string {
  const w: string[] = [];
  if (me.hit && !best.hit) w.push('hit a wall');
  if (me.brake != null && best.brake == null) w.push('braked where the faster lap did not');
  else if (me.brake != null && best.brake - me.brake > 8)
    w.push('braked ' + Math.round(best.brake - me.brake) + ' m earlier');
  if (me.in != null && best.in != null && best.in - me.in > 5)
    w.push('arrived ' + Math.round(spd(best.in - me.in, units) ?? 0) + ' ' + unit(units) + ' slower');
  if (best.min - me.min > 4)
    w.push('slowest point ' + Math.round(spd(best.min - me.min, units) ?? 0) + ' ' + unit(units) + ' lower');
  if (me.full != null && best.full != null && me.full - best.full > 10)
    w.push('full throttle ' + Math.round(me.full - best.full) + ' m later');
  if (me.out != null && best.out != null && best.out - me.out > 5)
    w.push('left ' + Math.round(spd(best.out - me.out, units) ?? 0) + ' ' + unit(units) + ' slower');
  return w.join(', ') || 'small losses throughout';
}

export const fastest = <T extends Segment>(list: T[]): T | null =>
  [...list].sort((a, b) => a.time - b.time)[0] || null;

/** the recording order key: run id, then the lap number padded to sort with it */
export const orderKey = (s: Segment): string => s.run.id + String(s.lap).padStart(3, '0');
export const byOrder = (a: Segment, b: Segment): number => (orderKey(a) > orderKey(b) ? 1 : orderKey(a) < orderKey(b) ? -1 : 0);

export const newest = <T extends Segment>(list: T[]): T | null =>
  list.length ? list.reduce((a, b) => (orderKey(a) > orderKey(b) ? a : b)) : null;

export const spread = (a: number[]): number | null => {
  const m = mean(a);
  return a.length > 1 && m != null ? Math.sqrt(mean(a.map((v) => (v - m) ** 2)) ?? 0) : null;
};
