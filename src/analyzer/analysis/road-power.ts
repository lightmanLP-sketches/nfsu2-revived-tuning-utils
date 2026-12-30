// The power that reached the road, measured: what it takes to speed a car of this weight up as
// much as it did. Nothing in it comes from the engine, so it can be held against what the game says the
// engine gives. What is missing between the two went into the air, the tires and the driveline; how much
// into which cannot be told from a recording, and it differs between drives, so it is not split up or
// turned back into an engine figure (ISSUE-0007).
import type { CarInfo } from '../car-info';
import type { Run } from '../model';
import { interp } from './interp';
import { isOffRoadSurface } from './surfaces';

/** One rpm band of a gear. Watts. */
export interface RoadPowerPoint {
  rpm: number;
  power: number;
  /** the middle half of what was measured there */
  from: number;
  to: number;
  /** separate pulls through this band */
  pulls: number;
  /** what the engine gives at this rpm by the game's own curve */
  engine: number;
}

export interface RoadPower {
  gears: { gear: number; points: RoadPowerPoint[] }[];
  /** the engine curve the measured power was held against */
  engine: { rpm: number[]; torque: number[] };
  /** recordings with exactly this weight and engine curve, of all of the car's */
  used: number;
  of: number;
  mass: number;
}

const GRAVITY = 9.81;
const RAD_S_PER_RPM = (2 * Math.PI) / 60;
/** s to either side of a moment its acceleration is measured over */
const HALF_WINDOW_S = 0.15;
const LEAST_SAMPLES = 6;
const WHEELS = [0, 1, 2, 3];
/** a faster turn of the car (rad/s) is a bend, which takes power as well */
const STRAIGHT = 0.06;
/** m/s a wheel may turn faster than the road before it counts as spinning, as in the race starts */
const SPINNING_MPS = 1.5;
/** m/s; below it the weight does not follow the engine yet */
const LEAST_SPEED = 8;
/** hills steeper than this are jumps and ramps */
const STEEP = 0.12;
/** share of the limiter's rpm from where the engine cuts out */
const NEAR_LIMITER = 0.985;
const BAND_RPM = 500;
const LEAST_PULLS = 2;
const LEAST_IN_BAND = 6;
/** the middle half may lie this far apart, as a share of the engine's power there; more is no measurement */
const MOST_SPREAD = 0.15;

type Column = ArrayLike<unknown> | undefined;
const numberAt = (column: Column, i: number): number => Number(column?.[i]) || 0;

/** Slope of a straight line through the values of a window. */
function slopeOf(times: ArrayLike<number>, value: (i: number) => number, from: number, to: number): number {
  const count = to - from + 1;
  let [sumT, sumV] = [0, 0];
  for (let i = from; i <= to; i++) {
    sumT += times[i];
    sumV += value(i);
  }
  const [midT, midV] = [sumT / count, sumV / count];
  let [above, below] = [0, 0];
  for (let i = from; i <= to; i++) {
    above += (times[i] - midT) * (value(i) - midV);
    below += (times[i] - midT) ** 2;
  }
  return below ? above / below : 0;
}

/** Whether nothing but the engine, the hill and the air moved the car at a sample. */
function isClean({ c }: Run, i: number, gear: number, limiter: number, fullAt: number): boolean {
  return Number(c.gear?.[i]) === gear
    && numberAt(c.throttle, i) >= fullAt
    && numberAt(c.brake, i) < 0.02
    && numberAt(c.handbrake, i) < 0.02
    && numberAt(c.nitrous_on, i) < 0.5
    && numberAt(c.airborne, i) < 0.5
    && numberAt(c.clutch, i) < 0.05
    && Math.abs(numberAt(c.ang_vel_z, i)) < STRAIGHT
    && numberAt(c.rpm, i) < limiter * NEAR_LIMITER
    && WHEELS.every((wheel) => Math.abs(numberAt(c['wheel_slip_long_' + wheel], i)) < SPINNING_MPS
      && !isOffRoadSurface(String(c['wheel_surface_' + wheel]?.[i] ?? '')));
}

interface Sample {
  gear: number;
  rpm: number;
  power: number;
  pull: string;
}

function samplesOf(run: Run, mass: number, limiter: number, fullAt: number): Sample[] {
  const { c, n } = run;
  const [times, speeds] = [c.time_s, c.speed_mps];
  const samples: Sample[] = [];
  let start = -1;
  const take = (from: number, to: number): void => {
    let [low, high] = [from, from];
    for (let i = from; i <= to; i++) {
      while (times[i] - times[low] > HALF_WINDOW_S) low++;
      while (high < to && times[high + 1] - times[i] <= HALF_WINDOW_S) high++;
      if (high - low + 1 < LEAST_SAMPLES || times[high] - times[low] < HALF_WINDOW_S * 1.8 || speeds[i] < LEAST_SPEED) continue;
      const climb = c.pos_z ? slopeOf(times, (k) => Number(c.pos_z[k]), low, high) / speeds[i] : 0;
      if (Math.abs(climb) > STEEP) continue;
      const acceleration = slopeOf(times, (k) => speeds[k], low, high) + GRAVITY * climb;
      samples.push({ gear: Number(c.gear[i]), rpm: c.rpm[i], power: mass * acceleration * speeds[i], pull: `${run.id}:${from}` });
    }
  };
  for (let i = 0; i < n; i++) {
    const isOn = start >= 0 && Number(c.events_impacts?.[i] ?? 0) === Number(c.events_impacts?.[start] ?? 0)
      && isClean(run, i, Number(c.gear[start]), limiter, fullAt);
    if (isOn) continue;
    if (start >= 0) take(start, i - 1);
    start = Number(c.gear?.[i]) > 0 && isClean(run, i, Number(c.gear[i]), limiter, fullAt) ? i : -1;
  }
  if (start >= 0) take(start, n - 1);
  return samples;
}

const isUsable = (info: CarInfo | null | undefined): info is CarInfo & { mass: number } =>
  Boolean(info?.mass) && (info as CarInfo).curve_rpm.length > 3 && (info as CarInfo).curve_rpm.length === (info as CarInfo).curve_torque.length;

const isSameEngine = (a: CarInfo, b: CarInfo): boolean =>
  a.mass === b.mass && a.curve_rpm.join() === b.curve_rpm.join() && a.curve_torque.join() === b.curve_torque.join();

/** Of one car, with the engine and weight of its newest recording; null when that is not known or nothing was measured. */
export function roadPower(runs: Run[], fullAt: number): RoadPower | null {
  const known = runs.filter((run) => isUsable(run.info) && !(run.info_snapshots && run.info_snapshots.some(({ info }) => !isSameEngine(info, run.info as CarInfo))));
  if (!known.length) return null;
  const newest = known.reduce((a, b) => (a.id > b.id ? a : b)).info as CarInfo & { mass: number };
  const same = known.filter((run) => isSameEngine(run.info as CarInfo, newest));
  const limiter = Math.max(...newest.curve_rpm);
  const bands = new Map<string, Sample[]>();
  for (const sample of same.flatMap((run) => samplesOf(run, newest.mass, limiter, fullAt))) {
    const key = `${sample.gear}:${Math.round(sample.rpm / BAND_RPM)}`;
    bands.set(key, [...(bands.get(key) ?? []), sample]);
  }
  const gears = new Map<number, RoadPowerPoint[]>();
  for (const samples of bands.values()) {
    const pulls = new Set(samples.map(({ pull }) => pull)).size;
    if (samples.length < LEAST_IN_BAND || pulls < LEAST_PULLS) continue;
    const powers = samples.map(({ power }) => power).sort((a, b) => a - b);
    const at = (share: number): number => powers[Math.round((powers.length - 1) * share)];
    const rpm = samples.reduce((sum, sample) => sum + sample.rpm, 0) / samples.length;
    const engine = interp(newest.curve_rpm, newest.curve_torque, rpm) * rpm * RAD_S_PER_RPM;
    const [from, power, to] = [at(0.25), at(0.5), at(0.75)];
    if (power <= 0 || power > engine || to - from > MOST_SPREAD * engine) continue;
    const { gear } = samples[0];
    gears.set(gear, [...(gears.get(gear) ?? []), { rpm, power, from, to, pulls, engine }]);
  }
  if (!gears.size) return null;
  return {
    gears: [...gears].sort(([a], [b]) => a - b).map(([gear, points]) => ({ gear, points: points.sort((a, b) => a.rpm - b.rpm) })),
    engine: { rpm: newest.curve_rpm, torque: newest.curve_torque },
    used: same.length,
    of: runs.length,
    mass: newest.mass,
  };
}
