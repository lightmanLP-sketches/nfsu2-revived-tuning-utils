// Handling balance from the tires themselves.
//
// The recorder gives each tire's sideways slip speed in the tire's own frame,
// so slip angle = atan(sideways slip / speed) is the real slip angle of each
// axle. Understeer: the front axle slips clearly more than the rear while the
// driver steers (and the fronts are past their normal working range).
// Oversteer: the driver countersteers, the body points further into the turn
// than it travels, or the rear slips more than the front while the body is
// rotated past half the setting.
//
// Left out of balance: in the air and 0.6 s after landing, 0.25 s before to
// 0.6 s after a hit, handbrake, any wheel off the ground, below 40 km/h, and
// moments with no real cornering (yaw under 0.12 rad/s).

import { num } from '../format';
import type { BalanceResult, BalanceSamples, Segment } from '../model';
import { yawRateChannel } from './yaw';

const PHASES = ['entry', 'mid', 'exit'] as const;

interface BalanceSettings {
  overAngle?: number;
  underDeg?: number;
}

/** Per-sample classification on the segment, memoised on `s.bal`. */
function balanceSamples(s: Segment, settings: BalanceSettings = {}): BalanceSamples {
  const ua = settings.underDeg ?? 4;
  const oa = settings.overAngle ?? 6;
  const key = oa + '|' + ua;
  if (s.bal && s.bal.key === key) return s.bal;
  const c = s.c;
  // Normalized yaw rate: measured when present, derived × gain otherwise.
  const w = yawRateChannel(s);
  if (!w || !s.slipF) return (s.bal = { key, none: true });

  const sa = c.slip_deg,
    st = c.steer,
    sw = c.steer_deg,
    sp = c.speed_mps,
    air = c.airborne,
    hb = c.handbrake,
    th = c.throttle,
    br = c.brake,
    t = s.t;
  const gr: number[][] = [0, 1, 2, 3]
    .map((k) => c['wheel_ground_' + k] as number[] | undefined)
    .filter((g): g is number[] => !!g);
  const n = s.n;
  const cls = new Int8Array(n),
    ph = new Int8Array(n),
    gap = new Float32Array(n),
    bad = new Uint8Array(n);

  const mark = (i: number, before: number, after: number) => {
    const t0 = t[i];
    for (let j = i; j >= 0 && t[j] >= t0 - before; j--) bad[j] = 1;
    for (let j = i; j < n && t[j] <= t0 + after; j++) bad[j] = 1;
  };
  for (let i = 1; i < n; i++) {
    if (air && air[i - 1] > 0 && !(air[i] > 0)) mark(i, 0, 0.6);
    if (c.events_landings && c.events_landings[i] > c.events_landings[i - 1]) mark(i, 0.1, 0.6);
    if (c.events_impacts && c.events_impacts[i] > c.events_impacts[i - 1]) mark(i, 0.25, 0.6);
  }

  const D = 0.12,
    dt = n > 1 ? Math.max(1e-3, (t[n - 1] - t[0]) / (n - 1)) : 1 / 60,
    k = Math.max(1, Math.round(D / dt)),
    R2D = 57.2958;
  for (let i = 0; i < n; i++) {
    const yr = w[i];
    cls[i] = -9;
    if (bad[i] || Math.abs(yr) < 0.12 || s.kmh[i] < 40) continue;
    if ((air && air[i] > 0) || (hb && hb[i] > 0) || gr.some((g) => !(g[i] > 0))) continue;
    const v = sp ? Math.abs(sp[i]) : s.kmh[i] / 3.6;
    if (v < 1) continue;
    const af = Math.atan2(s.slipF![i], v) * R2D,
      ar = Math.atan2(s.slipR?.[i] || 0, v) * R2D,
      dir = yr > 0 ? 1 : -1;
    // slip_deg is already in degrees in the canonical columns.
    const beta = sa ? sa[i] * dir : 0;
    // countersteer: wheels point out of the turn by more than 3 degrees
    const counter = sw ? sw[i] * dir < -3 : st ? st[i] * yr > 0.05 : false;
    gap[i] = af - ar;
    const over = counter || beta > oa || (ar - af > 2 && beta > oa / 2);
    const under = !over && af - ar > ua && af > 5 && Math.abs(st?.[i] ?? 1) > 0.3;
    cls[i] = over ? 1 : under ? -1 : 0;
    const a0 = Math.abs(w[Math.max(0, i - k)]),
      a1 = Math.abs(w[Math.min(n - 1, i + k)]),
      rising = a1 - a0 > 0.03,
      falling = a0 - a1 > 0.03;
    const T = th ? th[i] : 0,
      B = br ? br[i] : 0;
    ph[i] = B > 0.05 || (rising && T < 0.5) ? 0 : T > 0.5 && falling ? 2 : 1;
  }
  return (s.bal = { key, cls, ph, gap });
}

/** Balance over a speed band and/or road range of a segment. */
export function balanceOf(
  s: Segment,
  settings: BalanceSettings = {},
  lo = 40,
  hi = 1e9,
  from = 0,
  to = Infinity,
): BalanceResult | null {
  const B = balanceSamples(s, settings);
  if (B.none || !B.cls || !B.ph || !B.gap) return null;
  let n = 0,
    o = 0,
    u = 0;
  const P: [number, number, number][] = [
      [0, 0, 0],
      [0, 0, 0],
      [0, 0, 0],
    ],
    gaps: number[] = [];
  for (let i = 0; i < s.n; i++) {
    const cl = B.cls[i];
    if (cl === -9) continue;
    const v = s.kmh[i],
      x = s.x[i];
    if (v < lo || v >= hi || x < from || x > to) continue;
    n++;
    const p = P[B.ph[i]];
    p[0]++;
    if (cl === 1) {
      o++;
      p[1]++;
    } else if (cl === -1) {
      u++;
      p[2]++;
    }
    gaps.push(B.gap[i]);
  }
  if (n < 30) return null;
  const over = (100 * o) / n,
    under = (100 * u) / n;
  const word =
    over >= 12 && over >= under * 1.3
      ? 'Oversteer'
      : under >= 12 && under >= over * 1.3
        ? 'Understeer'
        : over >= 12 && under >= 12
          ? 'Mixed'
          : 'Balanced';
  const phase = Object.fromEntries(
    PHASES.map((key, j) => [
      key,
      P[j][0] >= 15 ? { n: P[j][0], over: (100 * P[j][1]) / P[j][0], under: (100 * P[j][2]) / P[j][0] } : null,
    ]),
  ) as BalanceResult['phase'];
  const key = word === 'Oversteer' ? 'over' : word === 'Understeer' ? 'under' : null;
  let where: string | null = null;
  if (key) {
    let best = 0;
    for (const name of PHASES) {
      const q = phase[name];
      if (q && q[key] > best) {
        best = q[key];
        where = name;
      }
    }
    if (where && phase[where][key] < (key === 'over' ? over : under) * 1.25) where = null;
  }
  gaps.sort((a, b) => a - b);
  const m = gaps.length >> 1;
  return {
    over,
    under,
    word,
    q: (over - under) / 100,
    n,
    phase,
    where,
    gap: gaps.length % 2 ? gaps[m] : (gaps[m - 1] + gaps[m]) / 2,
  };
}

export function balanceText(b: BalanceResult | null): string {
  if (!b) return '–';
  if (b.word === 'Balanced') return 'Balanced';
  return b.word + (b.where ? ' (mostly on ' + b.where + ')' : '') + ' · over ' + num(b.over, 0) + '% / under ' + num(b.under, 0) + '%';
}
