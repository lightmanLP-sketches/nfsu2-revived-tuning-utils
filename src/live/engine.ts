// The engine, from the car-info message: where it pulls hardest, where to change up,
// and where it really stops revving. Shared by the live overlay's rev gauges
// (src/live, separate from Blackbox).
//
// The game reports two rev numbers. rpmRedline is where its own dial turns red, but the
// engine revs on past it to rpmMax, where the limiter cuts in (it bounces just under
// it), and the torque curve goes all the way up to rpmMax. So the real limit is rpmMax.

export interface Curve { rpm: number[]; torque: number[] }

export interface Revs {
  /** where the engine really stops revving (the limiter) */
  limit: number;
  /** where it makes the most torque: the power band starts here */
  peak: number;
  /** the best moment to change up from the gear you are in (the limit in top gear) */
  shift: number;
  /** whether these come from the car's own curve (false: rough shares of the limit) */
  known: boolean;
}

const fin = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);

/** The car's torque curve, if the car-info message has a usable one. */
export function curveOf(info: any): Curve | null {
  const c = info && info.curve;
  if (!c || !Array.isArray(c.rpm) || !Array.isArray(c.torque)) return null;
  const n = Math.min(c.rpm.length, c.torque.length);
  if (n < 3) return null;
  const rpm = c.rpm.slice(0, n), torque = c.torque.slice(0, n);
  if (!rpm.every(fin) || !torque.every(fin)) return null;
  for (let i = 1; i < n; i++) if (rpm[i] <= rpm[i - 1]) return null;
  return { rpm, torque };
}

/** Torque at an engine speed, read off the curve (straight lines between its points). */
export function torqueAt(curve: Curve, r: number): number {
  const { rpm: x, torque: y } = curve;
  if (r <= x[0]) return y[0];
  for (let i = 1; i < x.length; i++) {
    if (r <= x[i]) return y[i - 1] + ((y[i] - y[i - 1]) * (r - x[i - 1])) / (x[i] - x[i - 1]);
  }
  return y[y.length - 1];
}

/** Where to change up from gear g (1 = first): the first rpm at which the next gear
 *  pushes the car as hard as this one, or the limit if this gear always pushes harder. */
export function bestShift(curve: Curve, ratios: number[], g: number, limit: number): number | null {
  const a = ratios[g - 1], b = ratios[g];
  if (!fin(a) || !fin(b) || a <= 0 || b <= 0) return null;
  for (let r = limit * 0.5; r <= limit; r += 25) {
    const after = (r * b) / a;
    if (torqueAt(curve, r) * a <= torqueAt(curve, after) * b) return r;
  }
  return limit;
}

/** The rev bands for this moment: m is the feed's car message, info the car-info message. */
export function revsOf(m: any, info: any): Revs {
  const curve = curveOf(info);
  const max = fin(m && m.rpmMax) && m.rpmMax > 0 ? m.rpmMax : 0;
  const red = fin(m && m.rpmRedline) && m.rpmRedline > 0 ? m.rpmRedline : 0;
  const limit = max || (curve ? curve.rpm[curve.rpm.length - 1] : 0) || red || 8000;
  if (!curve) return { limit, peak: limit * 0.75, shift: limit * 0.97, known: false };
  let peak = curve.rpm[0], most = -Infinity;
  curve.rpm.forEach((r, i) => { if (curve.torque[i] > most && r <= limit) { most = curve.torque[i]; peak = r; } });
  const ratios = info && Array.isArray(info.gearRatios) ? info.gearRatios : [];
  const g = fin(m && m.gear) ? m.gear : 0;
  const shift = (g > 0 && bestShift(curve, ratios, g, limit)) || limit;
  // the power band needs some width, even on an engine whose torque peaks late
  return { limit, peak: Math.min(peak, shift * 0.9), shift, known: true };
}
