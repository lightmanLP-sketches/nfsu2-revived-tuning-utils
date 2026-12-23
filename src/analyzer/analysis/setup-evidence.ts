// What the recordings measure that a setup change could answer: which axle locks,
// brake fade, suspension at the end of its travel, time off the road, the limiter in
// top gear, where the engine works, and the nitrous left. Plain measurements; what to
// do about them is features/setup-advice.ts.
import type { Run, RunColumns, Segment } from '../model';
import { med } from '../format';

/** a pause in the recording does not count as driving */
const LONGEST_SAMPLE_S = 0.25;
const LOCKED_SLIP_MPS = -1.5;
const FULL_BRAKE = 0.9;
const FAST_KMH = 200;
const LIMITER_SHARE = 0.985;

const sampleSeconds = (lap: Segment, i: number): number =>
  Math.max(0, Math.min(LONGEST_SAMPLE_S, lap.t[i] - lap.t[i - 1]));
const valueAt = (c: RunColumns, name: string, i: number): number => Number(c[name]?.[i] ?? 0) || 0;

/** Seconds of the laps for which `holds` is true. */
function secondsOf(laps: Segment[], holds: (lap: Segment, i: number) => boolean): number {
  let total = 0;
  for (const lap of laps) for (let i = 1; i < lap.n; i++) if (holds(lap, i)) total += sampleSeconds(lap, i);
  return total;
}

/** Lock-up time per axle while braking without the handbrake. */
export function axleLockSeconds(laps: Segment[]): { front: number; rear: number } | null {
  const measured = laps.filter((lap) => lap.c.wheel_slip_long_0);
  if (!measured.length) return null;
  const isBraking = (lap: Segment, i: number): boolean =>
    valueAt(lap.c, 'brake', i) > 0.1 && lap.kmh[i] > 15 && valueAt(lap.c, 'handbrake', i) <= 0.1;
  const locked = (left: number, right: number): number =>
    secondsOf(measured, (lap, i) => isBraking(lap, i)
      && Math.min(valueAt(lap.c, 'wheel_slip_long_' + left, i), valueAt(lap.c, 'wheel_slip_long_' + right, i)) < LOCKED_SLIP_MPS);
  return { front: locked(0, 1), rear: locked(2, 3) };
}

export interface BrakeFade {
  /** deceleration on full brakes, m/s² */
  cool: number;
  hot: number;
  /** the share of it lost when hot */
  drop: number;
  /** the front brake temperature that counts as hot, °C */
  hotFrom: number;
}

/** How hard the car slows on full brakes with cool and with hot front brakes. */
export function brakeFade(laps: Segment[]): BrakeFade | null {
  const measured = laps.filter((lap) => lap.c.brake_temp_fl && lap.c.accel_x && lap.c.brake);
  const hottest = Math.max(0, ...measured.map((lap) => lap.kmh.reduce((top, _, i) => Math.max(top, valueAt(lap.c, 'brake_temp_fl', i)), 0)));
  if (hottest < 250) return null;
  const cool: number[] = [];
  const hot: number[] = [];
  for (const lap of measured) {
    for (let i = 0; i < lap.n; i++) {
      const slowing = -valueAt(lap.c, 'accel_x', i);
      if (valueAt(lap.c, 'brake', i) < FULL_BRAKE || lap.kmh[i] < 60 || valueAt(lap.c, 'handbrake', i) > 0.1 || slowing <= 0) continue;
      const temperature = valueAt(lap.c, 'brake_temp_fl', i);
      if (temperature < hottest * 0.55) cool.push(slowing);
      else if (temperature > hottest * 0.8) hot.push(slowing);
    }
  }
  if (cool.length < 30 || hot.length < 30) return null;
  const [typicalCool, typicalHot] = [med(cool) as number, med(hot) as number];
  return { cool: typicalCool, hot: typicalHot, drop: (typicalCool - typicalHot) / typicalCool, hotFrom: Math.round(hottest * 0.8) };
}

export interface TravelEnd {
  /** share of the time on the road spent fully compressed */
  overall: number;
  /** the same above 200 km/h, where downforce presses the car down; null with too little data */
  fast: number | null;
}

export function suspensionAtEnd(laps: Segment[], axle: 'front' | 'rear'): TravelEnd | null {
  const wheel = axle === 'front' ? 0 : 2;
  const travel = 'wheel_susp_' + wheel;
  if (!laps.length || laps.some((lap) => !lap.c[travel])) return null;
  const end = Math.max(...laps.map((lap) => lap.kmh.reduce((top, _, i) => Math.max(top, valueAt(lap.c, travel, i)), -Infinity)));
  const isOnRoad = (lap: Segment, i: number): boolean => lap.c['wheel_ground_' + wheel]?.[i] !== 0;
  const isAtEnd = (lap: Segment, i: number): boolean => valueAt(lap.c, travel, i) >= end - 0.001;
  const road = secondsOf(laps, isOnRoad);
  if (!road) return null;
  const fastRoad = secondsOf(laps, (lap, i) => isOnRoad(lap, i) && lap.kmh[i] >= FAST_KMH);
  return {
    overall: secondsOf(laps, (lap, i) => isOnRoad(lap, i) && isAtEnd(lap, i)) / road,
    fast: fastRoad > 5 ? secondsOf(laps, (lap, i) => isOnRoad(lap, i) && isAtEnd(lap, i) && lap.kmh[i] >= FAST_KMH) / fastRoad : null,
  };
}

const AIR = 'AIR';
const ROAD = 'ROAD';
const surfacesAt = (lap: Segment, i: number): string[] => [0, 1, 2, 3].map((wheel) => String(lap.c['wheel_surface_' + wheel]?.[i] ?? ''));

/** Seconds with a wheel on anything but road, jumps left out; and seconds in the air. */
export function offRoadSeconds(laps: Segment[]): { off: number; air: number } | null {
  const measured = laps.filter((lap) => lap.c.wheel_surface_0);
  if (!measured.length) return null;
  const isAir = (lap: Segment, i: number): boolean => surfacesAt(lap, i).every((surface) => surface === AIR);
  return {
    off: secondsOf(measured, (lap, i) => !isAir(lap, i) && surfacesAt(lap, i).some((surface) => surface !== '' && surface !== ROAD && surface !== AIR)),
    air: secondsOf(measured, isAir),
  };
}

const GLOWING = 0.5;

/** Seconds with a brake disc glowing; null when the take does not say. */
export function glowSeconds(laps: Segment[]): number | null {
  const measured = laps.filter((lap) => lap.c.wheel_brake_glow_0);
  if (!measured.length) return null;
  return secondsOf(measured, (lap, i) => [0, 1, 2, 3].some((wheel) => valueAt(lap.c, 'wheel_brake_glow_' + wheel, i) > GLOWING));
}

/** A keyboard's steering is 0 or full lock nearly all the time. */
export function isKeyboardSteering(laps: Segment[]): boolean {
  return laps.every((lap) => {
    const { steer } = lap.c;
    return !steer || steer.filter((value) => value === 0 || Math.abs(value) === 1).length >= 0.9 * steer.length;
  });
}

/** Seconds at full throttle on the rev limiter in a gear. */
export function limiterSeconds(laps: Segment[], gear: number): number {
  return secondsOf(laps, (lap, i) => {
    const limit = valueAt(lap.c, 'rpm_max', i) || valueAt(lap.c, 'rpm_redline', i);
    return limit > 0 && lap.c.gear?.[i] === gear && valueAt(lap.c, 'throttle', i) > 0.9 && valueAt(lap.c, 'rpm', i) >= limit * LIMITER_SHARE;
  });
}

export const highestGear = (laps: Segment[]): number =>
  Math.max(0, ...laps.map((lap) => (lap.c.gear ?? []).reduce((top, gear) => Math.max(top, gear), 0)));

/** The share of full-throttle time nearest to each of the rev points; null with under ten seconds of it. */
export function fullThrottleShares(laps: Segment[], revPoints: number[]): number[] | null {
  const seconds = revPoints.map(() => 0);
  for (const lap of laps) {
    for (let i = 1; i < lap.n; i++) {
      if (valueAt(lap.c, 'throttle', i) < 0.9) continue;
      const rpm = valueAt(lap.c, 'rpm', i);
      const nearest = revPoints.reduce((best, point, j) => (Math.abs(point - rpm) < Math.abs(revPoints[best] - rpm) ? j : best), 0);
      seconds[nearest] += sampleSeconds(lap, i);
    }
  }
  const total = seconds.reduce((sum, value) => sum + value, 0);
  return total > 10 ? seconds.map((value) => value / total) : null;
}

export interface NitrousUse {
  /** the share of the race driven when the bottle ran dry, null when it did not */
  dryAt: number | null;
  /** the share of the bottle left at the finish */
  left: number;
}

/** How the nitrous lasted over a recorded race; null outside races or without nitrous. */
export function nitrousUse(run: Run): NitrousUse | null {
  const { nitrous, race_time_s: raceTime, state_finished: finished, time_s: time } = run.c;
  const bottle = run.info?.nitrous_max ?? 0;
  if (!nitrous || !bottle || !raceTime?.some((value) => typeof value === 'number' && value > 0)) return null;
  const flag = finished?.indexOf(1) ?? -1;
  const end = flag > 0 ? flag : run.n - 1;
  const dry = nitrous.slice(0, end + 1).findIndex((left) => left <= 0.01);
  return {
    dryAt: dry < 0 ? null : (time[dry] - time[0]) / (time[end] - time[0] || 1),
    left: nitrous[end] / bottle,
  };
}
