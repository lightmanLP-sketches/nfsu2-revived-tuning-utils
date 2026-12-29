// Delta times in free roam. The game has no lap there, so the streets are cut into stretches by
// fixed gates (RoamGates) and every stretch is timed by itself, against the best or the newest
// drive of the same car over it. A run is what is driven without a stop: its total is the sum of
// the stretches that had a time to compare with. Races are RaceTracker's.
import { distance, nearestPoint, shareAlong } from '../DeltaGeometry';
import { profiler } from '@nfsu2/common/diag/Profiler';
import type { CarMessage } from '../DeltaMessage';
import type { DeltaTarget } from '../DeltaTypes';
import { type RoamGates, type RoamPlace, gatesOf } from './RoamGates';
import type { RoamDrive, RoamPoint, RoamStore, RoamStretch } from './RoamStore';

/** m between two kept places of a drive */
const STEP_METRES = 5;
/** m a car may be beside the drive it is compared with: a wide street with two carriageways */
const BESIDE_METRES = 30;
/** a stretch with more of either was no drive from gate to gate: parked, lost, or off the streets */
const LONGEST_METRES = 4000;
const LONGEST_SECONDS = 300;
/** s of standing still that end a run; less is a spin or a wall */
const STOPPED_SECONDS = 3;
const STILL = 1;
/** m between two messages that no car drives: a reset, a tow or a jump on the map */
const JUMP_METRES = 40;
/** places of a drive looked at around the last one, and when that is too far off */
const LOOK_BACK = 8;
const LOOK_AHEAD = 40;

/** 'sprint' is RoamSprints': in a canyon, with no drive of it under way */
export type RoamNote = 'off' | 'no-map' | 'waiting' | 'sprint';

export interface RoamSplit {
  time: number;
  /** against the drive it was compared with; null on a stretch without one */
  gap: number | null;
  isBest: boolean;
  /** performance.now() when the gate was crossed */
  at: number;
}

/** What the overlay gets on top of the delta itself. */
export interface RoamState {
  note?: RoamNote;
  /** this stretch has a drive to compare with */
  isKnown?: boolean;
  /** the total has nothing in it yet */
  isNew?: boolean;
  split?: RoamSplit | null;
}

interface Compared {
  stretch: RoamStretch;
  drive: RoamDrive;
  index: number;
}

interface Under {
  from: string;
  gate: string;
  began: number;
  length: number;
  points: RoamPoint[];
  compared: Compared | null;
  gap: number;
}

interface Before extends RoamPlace {
  time: number;
  car: string;
}

const tenths = (value: number): number => Math.round(value * 10) / 10;
const thousandths = (value: number): number => Math.round(value * 1000) / 1000;

export class RoamTracker {
  private before: Before | null = null;
  private under: Under | null = null;
  /** s over all compared stretches of this run, and how many those were */
  private total = 0;
  private counted = 0;
  private stillSince: number | null = null;
  private split: RoamSplit | null = null;
  private note: RoamNote = 'waiting';
  private isOn = true;

  constructor(
    private readonly store: RoamStore,
    private readonly target: () => DeltaTarget,
  ) {}

  setOn(on: boolean): void {
    this.isOn = on;
    this.end();
    this.before = null;
    this.note = on ? 'waiting' : 'off';
  }

  get on(): boolean {
    return this.isOn;
  }

  /** A race began, or the times were cleared. */
  end(): void {
    this.under = null;
    this.total = 0;
    this.counted = 0;
    this.split = null;
    this.stillSince = null;
  }

  leave(): void {
    this.end();
    this.before = null;
  }

  handle(message: CarMessage): void {
    if (!this.isOn) return;
    const { state, time } = message;
    if (state.paused || state.replay) return;
    const gates = gatesOf(message.map, message.track);
    if (!gates) {
      this.note = 'no-map';
      this.leave();
      return;
    }
    this.note = 'waiting';
    const [x, y, z] = message.pos;
    const here: Before = { x, y, z: Number.isFinite(z) ? z : null, time, car: message.carKey ?? '' };
    const { before } = this;
    this.before = here;
    if (!before) return;
    const step = distance(x, y, before.x, before.y);
    if (time < before.time || step > JUMP_METRES || here.car !== before.car) {
      this.end();
      return;
    }
    if (this.isParked(message)) {
      this.end();
      return;
    }
    if (step) this.drive(gates, before, here, step, message.carModel);
    this.follow(here);
  }

  private isParked({ speed, time }: CarMessage): boolean {
    if (speed >= STILL) {
      this.stillSince = null;
      return false;
    }
    this.stillSince ??= time;
    return time - this.stillSince > STOPPED_SECONDS;
  }

  private drive(gates: RoamGates, before: Before, here: Before, step: number, model: string): void {
    const crossing = gates.crossed(before, here);
    if (!crossing) {
      this.lengthen(here, step);
      return;
    }
    const at: Before = {
      ...here,
      x: before.x + (here.x - before.x) * crossing.share,
      y: before.y + (here.y - before.y) * crossing.share,
      time: before.time + (here.time - before.time) * crossing.share,
    };
    if (this.under && this.under.gate === crossing.gate) {
      // turned round and came back: nothing was driven from one gate to another
      this.end();
    } else if (this.under) {
      this.lengthen(at, step * crossing.share, true);
      this.finish(crossing.key, at.time, here.car, model);
    }
    this.under = { from: crossing.key, gate: crossing.gate, began: at.time, length: 0, points: [[tenths(at.x), tenths(at.y), 0]], compared: null, gap: 0 };
    this.lengthen(here, step * (1 - crossing.share));
  }

  private lengthen({ x, y, time }: Before, step: number, isLast = false): void {
    const { under } = this;
    if (!under) return;
    under.length += step;
    const elapsed = time - under.began;
    if (under.length > LONGEST_METRES || elapsed > LONGEST_SECONDS) {
      this.end();
      return;
    }
    const [lastX, lastY] = under.points[under.points.length - 1];
    if (isLast || distance(x, y, lastX, lastY) >= STEP_METRES) under.points.push([tenths(x), tenths(y), thousandths(elapsed)]);
  }

  private driveOf(stretch: RoamStretch): RoamDrive {
    return this.target().mode === 'newest' ? stretch.newest : stretch.best;
  }

  private finish(to: string, time: number, car: string, model: string): void {
    if (__PROFILE__) profiler.time('delta.roam.finish', () => this.finishTimed(to, time, car, model));
    else this.finishTimed(to, time, car, model);
  }

  private finishTimed(to: string, time: number, car: string, model: string): void {
    const { under } = this;
    if (!under) return;
    const elapsed = thousandths(time - under.began);
    const known = this.store.find(car, under.from, to);
    const gap = known ? elapsed - this.driveOf(known).time : null;
    if (gap !== null) {
      this.total += gap;
      this.counted++;
    }
    const keep = (): boolean => this.store.keep(car, model, under.from, to, { time: elapsed, length: Math.round(under.length), when: Date.now(), points: under.points });
    const isBest = __PROFILE__ ? profiler.time('delta.roam.keep', keep) : keep();
    this.split = { time: elapsed, gap, isBest, at: performance.now() };
  }

  /** How far ahead or behind the car is on the stretch under way. */
  private follow(here: Before): void {
    const { under } = this;
    if (!under) return;
    if (!this.locate(under, here)) under.compared = this.choose(under, here);
    const { compared } = under;
    if (!compared) return;
    under.gap = here.time - under.began - RoamTracker.timeAt(compared, here);
  }

  /** When the drive it is compared with was level with the car. */
  private static timeAt({ drive: { points }, index }: Compared, { x, y }: Before): number {
    // the car is on the way to the nearest place as often as on the way from it
    const isBeforeIt = index > 0 && (index === points.length - 1 || shareAlong(points[index], points[index + 1], x, y) < 0);
    const [from, to] = points.slice(isBeforeIt ? index - 1 : index);
    return from[2] + (to[2] - from[2]) * shareAlong(from, to, x, y);
  }

  /** Whether the car still is where the drive it is compared with went. */
  private locate({ compared }: Under, { x, y }: Before): boolean {
    if (!compared) return false;
    const { points } = compared.drive;
    let hit = nearestPoint(points, x, y, compared.index - LOOK_BACK, compared.index + LOOK_AHEAD);
    if (hit.d > BESIDE_METRES) hit = nearestPoint(points, x, y, compared.index, points.length);
    compared.index = hit.i;
    return hit.d <= BESIDE_METRES;
  }

  /** Where a stretch will end shows only on the way: of the ones begun here, the last driven that fits so far. */
  private choose(under: Under, here: Before): Compared | null {
    for (const stretch of this.store.from(here.car, under.from)) {
      const drive = this.driveOf(stretch);
      if (stretch === under.compared?.stretch) continue;
      const hit = nearestPoint(drive.points, here.x, here.y, 0, drive.points.length);
      if (hit.d <= BESIDE_METRES) return { stretch, drive, index: hit.i };
    }
    return null;
  }

  read(): DeltaState {
    const { under, split } = this;
    if (!this.isOn || !under) return { status: 'roam', stretch: { note: this.note, split } };
    const isKnown = Boolean(under.compared);
    if (!this.counted && !isKnown) return { status: 'learning', mode: this.target().mode, stretch: { isKnown, isNew: true, split } };
    return {
      status: 'ok',
      delta: this.total + (isKnown ? under.gap : 0),
      best: under.compared?.drive.time ?? null,
      tag: this.target().mode === 'newest' ? 'newest' : 'best',
      stretch: { isKnown, split },
    };
  }
}
