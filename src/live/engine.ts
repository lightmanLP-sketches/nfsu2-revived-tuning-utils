// Engine calculations from the car-info message: where it pulls hardest, where to
// change up, and where it really stops revving. Shared by the live overlay's rev gauges.
import type { CarCurve, CarInfo, CarMessage } from './types';

export interface Curve {
  rpm: number[];
  torque: number[];
}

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

const finite = (value: unknown): value is number => typeof value === 'number' && Number.isFinite(value);

/** The car's torque curve, if the car-info message has a usable one. */
export function curveOf(info: CarInfo | null | undefined): Curve | null {
  const curve = info?.curve as CarCurve | undefined;
  if (!curve || !Array.isArray(curve.rpm) || !Array.isArray(curve.torque)) return null;
  const count = Math.min(curve.rpm.length, curve.torque.length);
  if (count < 3) return null;
  const rpm = curve.rpm.slice(0, count);
  const torque = curve.torque.slice(0, count);
  if (!rpm.every(finite) || !torque.every(finite)) return null;
  for (let index = 1; index < count; index++) {
    if (rpm[index] <= rpm[index - 1]) return null;
  }
  return { rpm, torque };
}

/** Torque at an engine speed, read off the curve (straight lines between its points). */
export function torqueAt(curve: Curve, engineSpeed: number): number {
  const { rpm, torque } = curve;
  if (engineSpeed <= rpm[0]) return torque[0];
  for (let index = 1; index < rpm.length; index++) {
    if (engineSpeed <= rpm[index]) {
      return torque[index - 1]
        + ((torque[index] - torque[index - 1]) * (engineSpeed - rpm[index - 1])) / (rpm[index] - rpm[index - 1]);
    }
  }
  return torque[torque.length - 1];
}

/** Where to change up from gear (1 = first): the first rpm at which the next gear
 *  pushes the car as hard as this one, or the limit if this gear always pushes harder. */
export function bestShift(curve: Curve, ratios: number[], gear: number, limit: number): number | null {
  const currentRatio = ratios[gear - 1];
  const nextRatio = ratios[gear];
  if (!finite(currentRatio) || !finite(nextRatio) || currentRatio <= 0 || nextRatio <= 0) return null;
  for (let rpm = limit * 0.5; rpm <= limit; rpm += 25) {
    const rpmAfterShift = (rpm * nextRatio) / currentRatio;
    if (torqueAt(curve, rpm) * currentRatio <= torqueAt(curve, rpmAfterShift) * nextRatio) return rpm;
  }
  return limit;
}

/** The rev bands for this moment: car is the feed's car message, info the car-info message. */
export function revsOf(car: CarMessage | null | undefined, info: CarInfo | null | undefined): Revs {
  const curve = curveOf(info);
  const maxRpm = finite(car?.rpmMax) && car.rpmMax > 0 ? car.rpmMax : 0;
  const redline = finite(car?.rpmRedline) && car.rpmRedline > 0 ? car.rpmRedline : 0;
  const limit = maxRpm || (curve ? curve.rpm[curve.rpm.length - 1] : 0) || redline || 8000;
  if (!curve) return { limit, peak: limit * 0.75, shift: limit * 0.97, known: false };
  let peak = curve.rpm[0];
  let mostTorque = -Infinity;
  curve.rpm.forEach((rpm, index) => {
    if (curve.torque[index] > mostTorque && rpm <= limit) {
      mostTorque = curve.torque[index];
      peak = rpm;
    }
  });
  const ratios = Array.isArray(info?.gearRatios) ? info.gearRatios : [];
  const gear = finite(car?.gear) ? car.gear : 0;
  const shift = (gear > 0 && bestShift(curve, ratios, gear, limit)) || limit;
  // The power band needs some width, even on an engine whose torque peaks late.
  return { limit, peak: Math.min(peak, shift * 0.9), shift, known: true };
}
