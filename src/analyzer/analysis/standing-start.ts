// A car pulling away, metre by metre. Race starts (from the go) and performance tests (from
// the first movement, on any road) ask different questions of the same thing, so both measure
// it here: how far it got between two samples, when it passed a distance or a speed, and what
// ends a pull that can be timed.
import type { RunColumns } from '../model';

/** slower than this the car is standing (m/s) */
export const STANDING_MPS = 0.5;
/** a pause in the recording ends a pull (s) */
const LONGEST_GAP_S = 0.5;

export const rose = (counter: ArrayLike<number> | undefined, i: number): boolean => Boolean(counter && i > 0 && counter[i] > counter[i - 1]);

/** The recording has a hole here, runs backwards or the car was reset: nothing can be timed across it. */
export function isInterrupted(c: RunColumns, i: number): boolean {
  const step = c.time_s[i] - c.time_s[i - 1];
  return step < 0 || step > LONGEST_GAP_S || rose(c.events_resets, i);
}

/** When a value was passed between two moments. */
const passed = (before: number, after: number, value: number, t0: number, t1: number): number =>
  after === before ? t1 : t0 + (t1 - t0) * Math.max(0, Math.min(1, (value - before) / (after - before)));

/** One stretch between two samples, seconds and metres since the start. */
export interface PullStep {
  from: { at: number; metres: number; speed: number };
  to: { at: number; metres: number; speed: number };
}

/** When a distance (m) was reached on this step; null when it was not. */
export const whenAt = ({ from, to }: PullStep, metres: number): number | null =>
  to.metres >= metres && from.metres <= metres ? passed(from.metres, to.metres, metres, from.at, to.at) : null;

/** When a speed (m/s) was reached on this step, faster or slower; null when it was not. */
export function whenFast({ from, to }: PullStep, speed: number): number | null {
  const isPassed = from.speed <= speed ? to.speed >= speed : to.speed <= speed;
  return isPassed ? passed(from.speed, to.speed, speed, from.at, to.at) : null;
}

export class Pull {
  private last: PullStep['to'];

  constructor(private readonly c: RunColumns, private readonly startedAt: number, speed: number) {
    this.last = { at: 0, metres: 0, speed };
  }

  /** The way from the previous sample taken to this one. */
  to(i: number): PullStep {
    const from = this.last;
    const speed = this.c.speed_mps[i];
    const at = this.c.time_s[i] - this.startedAt;
    this.last = { at, speed, metres: from.metres + ((at - from.at) * (from.speed + speed)) / 2 };
    return { from, to: this.last };
  }
}
