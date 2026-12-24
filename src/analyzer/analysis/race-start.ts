// A race start as the recording has it: from the moment the race clock starts to the first
// hundred metres. Only what was measured; what made one start better than another is for
// the driver to read off the numbers.
import type { Run, RunColumns } from '../model';

export interface Shift {
  /** seconds after the go */
  at: number;
  rpm: number;
}
export interface RaceStart {
  run: Run;
  /** the sample of the go */
  index: number;
  /** revs at the go */
  revs: number | null;
  /** seconds from the go to the throttle; 0 when it was already down */
  throttleAt: number | null;
  /** seconds to 50 m, 100 m and the speed asked for; null when the car did not get there undisturbed */
  to50: number | null;
  to100: number | null;
  toSpeed: number | null;
  /** m/s at 100 m */
  speedAt100: number | null;
  /** seconds with a driven wheel spinning, up to 100 m */
  wheelspin: number | null;
  /** each shift up, up to 100 m */
  shifts: Shift[];
  /** seconds after the go when nitrous was first used, up to 100 m */
  nitrousAt: number | null;
  wasHit: boolean;
  /** [seconds after the go, m/s] */
  curve: [number, number][];
}

const STANDING_MPS = 0.5;
const THROTTLE_DOWN = 0.5;
/** the same slip that counts as wheelspin in the lap numbers (m/s) */
const SPINNING_MPS = 1.5;
/** a pause in the recording ends the start (s) */
const LONGEST_GAP_S = 0.5;
/** a hit that takes less speed than this is a touch (m/s) */
const FELT_MPS = 1;
const CURVE_S = 8;
/** a start that takes longer than this to 100 m is something else (s) */
const LONGEST_S = 30;
const NEAR_M = 50;
const FAR_M = 100;

const wheels = (c: RunColumns): (number[] | undefined)[] => [0, 1, 2, 3].map((wheel) => c['wheel_slip_long_' + wheel] as number[] | undefined);

/** The samples at which a race clock starts with the car standing still. */
function goes({ c, n }: Run): number[] {
  const speed = c.speed_mps;
  const clock = c.race_time_s as number[] | undefined;
  if (!clock || !speed) return [];
  const found: number[] = [];
  for (let i = 1; i < n; i++)
    if (clock[i] > 0 && !(clock[i - 1] > 0) && clock[i] < 1 && speed[i - 1] < STANDING_MPS) found.push(i);
  return found;
}

/** Every race start in a recording, in order; `speed` (m/s) is the speed to time. */
export function raceStarts(run: Run, speed: number): RaceStart[] {
  return goes(run).flatMap((index) => {
    const start = measure(run, index, speed);
    return start ? [start] : [];
  });
}

/** When a value was passed between two samples. */
const passed = (before: number, after: number, value: number, t0: number, t1: number): number =>
  after === before ? t1 : t0 + ((t1 - t0) * (value - before)) / (after - before);

function measure(run: Run, index: number, wanted: number): RaceStart | null {
  const { c, n } = run;
  const { time_s: time, speed_mps: speed } = c;
  const go = time[index] - (c.race_time_s as number[])[index];
  const slip = wheels(c);
  const start: RaceStart = {
    run, index, revs: c.rpm?.[index - 1] ?? null, throttleAt: null, to50: null, to100: null, toSpeed: null, speedAt100: null,
    wheelspin: slip[0] ? 0 : null, shifts: [], nitrousAt: null, wasHit: false, curve: [[0, 0]],
  };
  if (c.throttle && c.throttle[index - 1] >= THROTTLE_DOWN) start.throttleAt = 0;
  let metres = 0;
  let last = go;
  let lastSpeed = 0;
  for (let i = index; i < n; i++) {
    const at = time[i] - go;
    const step = time[i] - last;
    if (step < 0 || step > LONGEST_GAP_S || at > LONGEST_S || rose(c.events_resets, i)) break;
    const before = metres;
    metres += (step * (speed[i] + lastSpeed)) / 2;
    const since = last - go;
    if (at <= CURVE_S) start.curve.push([at, speed[i]]);
    if (start.toSpeed === null && speed[i] >= wanted) start.toSpeed = passed(lastSpeed, speed[i], wanted, since, at);
    if (start.to50 === null && metres >= NEAR_M) start.to50 = passed(before, metres, NEAR_M, since, at);
    if (start.to100 === null) {
      if (start.throttleAt === null && c.throttle?.[i] >= THROTTLE_DOWN) start.throttleAt = at;
      if (start.nitrousAt === null && Number(c.nitrous_on?.[i]) > 0.5) start.nitrousAt = at;
      if (start.wheelspin !== null && slip.some((wheel) => (wheel?.[i] ?? 0) > SPINNING_MPS)) start.wheelspin += step;
      if (c.gear && i > index && c.gear[i] > c.gear[i - 1] && c.gear[i - 1] >= 1) start.shifts.push({ at, rpm: c.rpm?.[i - 1] ?? 0 });
      if (rose(c.events_impacts, i) && Number(c.events_impact_dv?.[i] ?? Infinity) > FELT_MPS) start.wasHit = true;
      if (metres >= FAR_M) {
        start.to100 = passed(before, metres, FAR_M, since, at);
        start.speedAt100 = speed[i];
      }
    }
    if (start.to100 !== null && start.toSpeed !== null && at > CURVE_S) break;
    last = time[i];
    lastSpeed = speed[i];
  }
  return start.to50 === null ? null : start;
}

const rose = (counter: ArrayLike<number> | undefined, i: number): boolean => Boolean(counter && i > 0 && counter[i] > counter[i - 1]);
