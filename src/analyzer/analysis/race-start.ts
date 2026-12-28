// A race start as the recording has it: from the moment the race clock starts to the first
// hundred metres. Only what was measured; what made one start better than another is for
// the driver to read off the numbers.
import type { Run, RunColumns } from '../model';
import { Pull, STANDING_MPS, isInterrupted, rose, whenAt, whenFast } from './standing-start';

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
  /** seconds from the go until the car rolls, and until it is 10 m away */
  movedAt: number | null;
  to10: number | null;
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
  /** seconds off the throttle after it was first down, up to 100 m */
  lifted: number;
  /** seconds with both front wheels in the air and a rear wheel down, up to 100 m; null without wheel data */
  noseUp: number | null;
  /** what the hydraulics did from the countdown to 100 m; empty when nothing, or not recorded */
  hydraulics: string[];
  /** the game filled nitrous up between the go and 100 m, which it does for style points */
  isNitrousRefilled: boolean;
  wasHit: boolean;
  /** [seconds after the go, m/s] */
  curve: [number, number][];
}

const THROTTLE_DOWN = 0.5;
const THROTTLE_OFF = 0.1;
/** hydraulics are worked during the countdown (s before the go) */
const COUNTDOWN_S = 4;
/** nitrous flickers by less than this */
const REFILL = 0.02;
/** the same slip that counts as wheelspin in the lap numbers (m/s) */
const SPINNING_MPS = 1.5;
/** a hit that takes less speed than this is a touch (m/s) */
const FELT_MPS = 1;
const CURVE_S = 8;
/** a start that takes longer than this to 100 m is something else (s) */
const LONGEST_S = 30;
const CLOSE_M = 10;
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

function measure(run: Run, index: number, wanted: number): RaceStart | null {
  const { c, n } = run;
  const { time_s: time, speed_mps: speed } = c;
  const go = time[index] - (c.race_time_s as number[])[index];
  const slip = wheels(c);
  const start: RaceStart = {
    run, index, revs: c.rpm?.[index - 1] ?? null, throttleAt: null, movedAt: null, to10: null, to50: null, to100: null, toSpeed: null, speedAt100: null,
    wheelspin: slip[0] ? 0 : null, shifts: [], nitrousAt: null, lifted: 0, noseUp: c.wheel_ground_0 ? 0 : null, hydraulics: [], isNitrousRefilled: false, wasHit: false, curve: [[0, 0]],
  };
  if (c.throttle && c.throttle[index - 1] >= THROTTLE_DOWN) start.throttleAt = 0;
  const pull = new Pull(c, go, 0);
  for (let i = index; i < n; i++) {
    if (isInterrupted(c, i) || time[i] - go > LONGEST_S) break;
    const step = pull.to(i);
    const { at } = step.to;
    if (at <= CURVE_S) start.curve.push([at, speed[i]]);
    start.toSpeed ??= speed[i] >= wanted ? whenFast(step, wanted) : null;
    start.movedAt ??= whenFast(step, STANDING_MPS);
    start.to10 ??= whenAt(step, CLOSE_M);
    start.to50 ??= whenAt(step, NEAR_M);
    if (start.to100 === null) {
      if (start.throttleAt === null && c.throttle?.[i] >= THROTTLE_DOWN) start.throttleAt = at;
      if (start.nitrousAt === null && Number(c.nitrous_on?.[i]) > 0.5) start.nitrousAt = at;
      if (start.wheelspin !== null && slip.some((wheel) => (wheel?.[i] ?? 0) > SPINNING_MPS)) start.wheelspin += at - step.from.at;
      if (c.gear && i > index && c.gear[i] > c.gear[i - 1] && c.gear[i - 1] >= 1) start.shifts.push({ at, rpm: c.rpm?.[i - 1] ?? 0 });
      if (rose(c.events_impacts, i) && Number(c.events_impact_dv?.[i] ?? Infinity) > FELT_MPS) start.wasHit = true;
      const seconds = at - step.from.at;
      if (start.throttleAt !== null && c.throttle?.[i] < THROTTLE_OFF) start.lifted += seconds;
      if (start.noseUp !== null && isNoseUp(c, i)) start.noseUp += seconds;
      start.to100 = whenAt(step, FAR_M);
      if (start.to100 !== null) Object.assign(start, styleAt(c, go, i));
      if (start.to100 !== null) start.speedAt100 = speed[i];
    }
    if (start.to100 !== null && start.toSpeed !== null && at > CURVE_S) break;
  }
  return start.to50 === null ? null : start;
}

const isDown = (c: RunColumns, wheel: number, i: number): boolean => Number(c['wheel_ground_' + wheel]?.[i]) > 0;
const isNoseUp = (c: RunColumns, i: number): boolean => !isDown(c, 0, i) && !isDown(c, 1, i) && (isDown(c, 2, i) || isDown(c, 3, i));

/** What the hydraulics did from the countdown, and the nitrous from the go (the game fills it before), to a sample. */
function styleAt(c: RunColumns, go: number, last: number): Pick<RaceStart, 'hydraulics' | 'isNitrousRefilled'> {
  const modes = new Set<string>();
  let isNitrousRefilled = false;
  for (let i = last; i > 0 && c.time_s[i] >= go - COUNTDOWN_S; i--) {
    const mode = String(c.hydraulics_mode?.[i] ?? '');
    if (mode && mode !== 'off' && mode !== 'none') modes.add(mode);
    if (c.time_s[i] > go && Number(c.nitrous?.[i]) - Number(c.nitrous?.[i - 1]) > REFILL) isNitrousRefilled = true;
  }
  return { hydraulics: [...modes], isNitrousRefilled };
}
