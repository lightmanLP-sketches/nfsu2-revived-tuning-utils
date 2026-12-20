// Gears and shifting: where to change up, from the engine curve and gear
// ratios the 4.2 recorder saves, or from how hard the car actually pulled in
// each gear when no curve is present.

import { med } from '../format';
import type { CarInfo } from '../car-info';
import type { Run } from '../model';

export const interp = (xs: number[], ys: number[], x: number): number => {
  if (x <= xs[0]) return ys[0];
  for (let i = 1; i < xs.length; i++)
    if (x <= xs[i]) return ys[i - 1] + ((ys[i] - ys[i - 1]) * (x - xs[i - 1])) / (xs[i] - xs[i - 1] || 1);
  return ys[ys.length - 1];
};

export interface GearSettings {
  fullAt: number;
}

export interface GearData {
  k: Record<string, number>;
  curve: Record<string, [number, number][]>;
  shifts: Record<string, number[]>;
  red: number;
  max: number;
  info: CarInfo | null | undefined;
  n: Record<string, number>;
}

export function gearData(runs: Run[], settings: GearSettings = { fullAt: 95 }): GearData {
  const rpk: Record<string, number[]> = {},
    pull: Record<string, Record<number, number[]>> = {},
    shifts: Record<string, number[]> = {};
  let red = 0,
    max = 0;
  const lim: Record<number, number[]> = {};
  const fullAt = Math.min(0.999, settings.fullAt / 100);
  for (const r of runs) {
    const c = r.c;
    if (!c.gear || !c.rpm) continue;
    if (c.rpm_redline) red = Math.max(red, c.rpm_redline[0]);
    if (c.rpm_max) max = Math.max(max, c.rpm_max[0]);
    for (let i = 12; i < r.n - 12; i++) {
      const g = c.gear[i],
        v = c.speed_mps[i];
      if (
        g > 0 &&
        c.gear[i - 1] === g &&
        c.gear[i + 1] === g &&
        v > 8 &&
        !(c.clutch?.[i] > 0.1) &&
        !c.airborne?.[i] &&
        (!c.wheel_slip_long_0 ||
          [0, 1, 2, 3].every((k) => Math.abs(Number(c['wheel_slip_long_' + k][i])) < 1))
      )
        (rpk[g] ||= []).push(c.rpm[i] / v);
      if (g > 0 && c.gear[i + 1] === g + 1) {
        let top = 0;
        for (let j = i - 8; j <= i; j++) top = Math.max(top, c.rpm[j]);
        (shifts[g] ||= []).push(top);
      }
      // full-throttle, straight, unaided: how hard does it pull at this speed?
      if (
        i % 3 === 0 &&
        g > 0 &&
        c.throttle?.[i] >= fullAt &&
        !(c.brake?.[i] > 0.05) &&
        !(c.handbrake?.[i] > 0.1) &&
        Math.abs(c.steer?.[i] || 0) < 0.15 &&
        !(c.nitrous_on?.[i] > 0.5) &&
        !c.airborne?.[i] &&
        c.gear[i - 9] === g &&
        c.gear[i + 9] === g &&
        v > 5
      ) {
        const a = i - 9,
          b = i + 9,
          dt = c.time_s[b] - c.time_s[a];
        if (dt <= 0 || dt > 1) continue;
        const dist = v * dt,
          slope = c.pos_z && dist > 1 ? (c.pos_z[b] - c.pos_z[a]) / dist : 0;
        if (Math.abs(slope) > 0.12) continue;
        const acc = (c.speed_mps[b] - c.speed_mps[a]) / dt + 9.81 * slope;
        if (acc > -1 && acc < 20) ((pull[g] ||= {})[Math.round(v / 2)] ||= []).push(acc);
        if (c.rpm_redline && c.rpm[i] >= c.rpm_redline[i] * 0.99) (lim[g] ||= []).push(acc);
      }
    }
  }
  const k: Record<string, number> = {};
  for (const g in rpk) if (rpk[g].length > 20) k[g] = med(rpk[g]) as number;
  const curve: Record<string, [number, number][]> = {};
  for (const g in pull)
    curve[g] = Object.entries(pull[g])
      .filter(([, a]) => a.length >= 3)
      .map(([v, a]) => [+v * 2, med(a) as number] as [number, number])
      .sort((a, b) => a[0] - b[0]);
  const info = runs
    .flatMap((r) => (r.info_snapshots?.length ? r.info_snapshots.map((s) => s.info) : [r.info]))
    .find((i): i is CarInfo => !!i && i.gear_ratios.length > 0 && i.curve_rpm.length > 3);
  return {
    k,
    curve,
    shifts,
    red,
    max,
    info,
    n: Object.fromEntries(Object.entries(pull).map(([g, o]) => [g, Object.values(o).reduce((s, a) => s + a.length, 0)])),
  };
}

/** Where the next gear starts to push harder than the one the car is in. */
export interface ShiftSuggestion {
  rpm: number;
  how: string;
  after: number;
  limit?: boolean;
}

export function bestShift(d: GearData, g: number): ShiftSuggestion | null {
  const { info, red, max, k, curve } = d;
  if (info && info.gear_ratios[g]) {
    const a = info.gear_ratios[g - 1],
      b = info.gear_ratios[g],
      /* the engine revs on past the red line to its limiter, and the game's curve goes up to it */
      top = Math.min(max || red || 1e9, info.curve_rpm[info.curve_rpm.length - 1]) || red;
    for (let r = top * 0.5; r <= top; r += 25)
      if (
        interp(info.curve_rpm, info.curve_torque, r) * a <= interp(info.curve_rpm, info.curve_torque, r * (b / a)) * b &&
        interp(info.curve_rpm, info.curve_torque, r * (b / a)) > 0
      )
        return { rpm: r, how: 'engine curve', after: r * (b / a) };
    return { rpm: top, how: 'engine curve', after: top * (b / a), limit: true };
  }
  const A = curve[g],
    B = curve[g + 1];
  if (!A || !B || !k[g] || !k[g + 1]) return null;
  const overlap = A.filter(([v]) => B.length && v >= B[0][0] && v <= B[B.length - 1][0]);
  if (overlap.length < 3) return null;
  for (let i = 1; i < overlap.length; i++) {
    const q = (j: number) =>
      interp(
        B.map((p) => p[0]),
        B.map((p) => p[1]),
        overlap[j][0],
      ) >= overlap[j][1];
    if (q(i) && q(i - 1))
      return { rpm: overlap[i - 1][0] * k[g], how: 'measured pull', after: overlap[i - 1][0] * k[g + 1] };
  }
  const v = A[A.length - 1][0];
  return { rpm: v * k[g], how: 'measured pull', after: v * k[g + 1], limit: true };
}
