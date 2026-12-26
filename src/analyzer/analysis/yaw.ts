// Yaw-rate fallback. `ang_vel_z` is the measured channel, but the site's export
// does not carry it; yaw is exported by every logger, so the rate is rebuilt
// from unwrapped yaw. The game's measured channel is 0.82 of d(yaw)/dt, so
// every consumer uses the same normalized scale: measured when present,
// rebuilt-from-yaw × YAW_G otherwise.

/** ang_vel_z / d(yaw)/dt, measured on this game build (see REG-0004). */
export const YAW_G = 0.82;

import type { Segment } from '../model';

export function yawRateOf(seg: Segment): number[] | null {
  const y = seg.c.yaw;
  if (!y) return null;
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

const numeric = (a: unknown): a is number[] | Float64Array =>
  (Array.isArray(a) || a instanceof Float64Array) && Array.from(a as ArrayLike<unknown>).some((v) => typeof v === 'number');

/** True when the take carries a usable measured yaw-rate channel. */
export function hasYawRate(seg: Segment): boolean {
  return numeric(seg.c.ang_vel_z);
}

/** Yaw rate on the measured channel's scale, or null when neither source exists. */
export function yawRateChannel(seg: Segment): number[] | Float64Array | null {
  if (numeric(seg.c.ang_vel_z)) return seg.c.ang_vel_z;
  const rate = yawRateOf(seg);
  return rate ? rate.map((v) => v * YAW_G) : null;
}
