// The parts of a recording that are not the track, though the car was there: a fall, a trip
// into a canyon, whatever it did before the game put it back on the road; and long flights,
// which cross ground that is no road. The game's reset counter alone does not find them: it
// counts from before the recording, and does not say where the trouble began.
import type { RunColumns } from '../model';

/** out of the track until the game put the car back where it had been before */
export const LOST = 1;
/** in the air for long: on its way along the lap, but not on any road */
export const FLOWN = 2;

/** a step is a jump of the car's place when its speed explains less than a third of it */
const EXPLAINED = 3;
const SLACK_M = 2;
/** the game moves the car twice within a few samples */
const ONE_RESET_S = 1;
/** the car is put back at a place it passed this short a while before, this close by */
const LOOK_BACK_S = 20;
const SAME_PLACE_M = 15;
/** more unexplained steps than this share: the recording's speed does not fit its places, so it says nothing */
const MOST_UNEXPLAINED = 0.02;
const LONG_FLIGHT_S = 0.5;
const SHORTEST_STEP_S = 1 / 120;
/** samples between cooperative yields; one slice is a few milliseconds of work */
const CHUNK = 4096;

type Course = { c: Pick<RunColumns, 'time_s' | 'pos_x' | 'pos_y' | 'speed_mps' | 'airborne'>; n: number };

/** Samples at which the car is suddenly somewhere else, one group of [first, last] per reset. */
function* displacementsSteps({ c, n }: Course): Generator<void, [number, number][], void> {
  const groups: [number, number][] = [];
  let unexplained = 0;
  for (let i = 1; i < n; i++) {
    if (i > 0 && (i & (CHUNK - 1)) === 0) yield;
    const step = Math.hypot(c.pos_x[i] - c.pos_x[i - 1], c.pos_y[i] - c.pos_y[i - 1]);
    const seconds = Math.max(SHORTEST_STEP_S, c.time_s[i] - c.time_s[i - 1]);
    if (!(step > EXPLAINED * Math.max(c.speed_mps[i], c.speed_mps[i - 1]) * seconds + SLACK_M)) continue;
    unexplained++;
    const last = groups[groups.length - 1];
    if (last && c.time_s[i] - c.time_s[last[1]] < ONE_RESET_S) last[1] = i;
    else groups.push([i, i]);
  }
  return unexplained > 2 + MOST_UNEXPLAINED * n ? [] : groups;
}

/** Long flights, [first, last] sample in the air. */
function* flightsSteps({ c, n }: Course): Generator<void, [number, number][], void> {
  const found: [number, number][] = [];
  if (!c.airborne) return found;
  let from = -1;
  for (let i = 0; i <= n; i++) {
    if (i > 0 && (i & (CHUNK - 1)) === 0) yield;
    const isUp = i < n && c.airborne[i] > 0;
    if (isUp && from < 0) from = i;
    if (isUp || from < 0) continue;
    if (c.time_s[i - 1] - c.time_s[from] >= LONG_FLIGHT_S) found.push([from, i - 1]);
    from = -1;
  }
  return found;
}

/** Where the car was last at the place it was put back at; null when it never was. */
function* passedBeforeSteps({ c }: Course, moved: number, put: number): Generator<void, number | null, void> {
  let nearest = SAME_PLACE_M;
  let place: number | null = null;
  for (let i = moved - 1; i >= 0 && c.time_s[moved] - c.time_s[i] <= LOOK_BACK_S; i--) {
    if (((moved - i) & (CHUNK - 1)) === 0 && moved - i > 0) yield;
    const distance = Math.hypot(c.pos_x[i] - c.pos_x[put], c.pos_y[i] - c.pos_y[put]);
    if (distance < nearest) [nearest, place] = [distance, i];
  }
  return place;
}

/** LOST, FLOWN or 0 per sample; null when the whole recording is on the track. */
function* lostGroundSteps(run: Course): Generator<void, Uint8Array | null, void> {
  const air = yield* flightsSteps(run);
  const groups = yield* displacementsSteps(run);
  const lost: [number, number][] = [];
  for (const [first, last] of groups) {
    const flight = air.find(([from, to]) => from < first && run.c.time_s[first] - run.c.time_s[to] < LOOK_BACK_S / 2);
    const passed = yield* passedBeforeSteps(run, first, last);
    lost.push([passed ?? flight?.[0] ?? first, last]);
  }
  if (!lost.length && !air.length) return null;
  const marks = new Uint8Array(run.n);
  for (const [from, to] of air) marks.fill(FLOWN, from, to + 1);
  for (const [from, to] of lost) marks.fill(LOST, from, to + 1);
  return marks;
}

function drained<T>(steps: Generator<void, T, void>): T {
  let next = steps.next();
  while (!next.done) next = steps.next();
  return next.value;
}

export function lostGround(run: Course): Uint8Array | null {
  return drained(lostGroundSteps(run));
}

/** The same answer as `lostGround`, yielding to the event loop between chunks. */
export async function lostGroundInSlices(run: Course, pause: () => Promise<void>): Promise<Uint8Array | null> {
  const steps = lostGroundSteps(run);
  let next = steps.next();
  while (!next.done) {
    await pause();
    next = steps.next();
  }
  return next.value;
}
