// Whole drives of a canyon in free roam: from one end to the other, each way a course of its own.
// They are kept as laps are (LapBook), so everything a race lap can do they can do as well.
import { distance } from '../DeltaGeometry';
import type { CarMessage } from '../DeltaMessage';
import type { DeltaRun } from '../DeltaRaceTypes';
import { LapBook } from '../LapBook';
import { PedalPoints } from '../PedalPoints';
import { RoamGates } from './RoamGates';
import { type CarPlace, type CarStep, RoamWatch, placeWithin } from './RoamWatch';
import { SPRINT_ROADS } from './sprint-data';

/** A canyon: one road, and the line across it near each end. */
export interface SprintRoad {
  /** the feed's `track` */
  track: number;
  /** metres of road from line to line */
  length: number;
  /** right end, left end and height of each, seen by a car that comes from its end of the road */
  lines: readonly [readonly number[], readonly number[]];
}

type End = 0 | 1;

/** the names of the canyons the game does not say in free roam */
const NAMES: Readonly<Record<number, string>> = { 7007: 'Deadfall Junction' };
const STEP_METRES = 3;
const MOST_POINTS = 8000;
const STILL = 1;
/** m before a line in which a car that moves off begins a standing start */
const START_ZONE_METRES = 200;
const START_ZONE_HEIGHT = 30;
const LONGEST_SECONDS = 1200;
/** a drive this much shorter than the road left it on the way */
const SHORTEST_SHARE = 0.75;

const tenths = (value: number): number => Math.round(value * 10) / 10;
const hundredths = (value: number): number => Math.round(value * 100) / 100;

class Course {
  private readonly gates: readonly RoamGates[];

  constructor(readonly road: SprintRoad) {
    this.gates = road.lines.map((line) => new RoamGates(line));
  }

  /** Whether the car stands before a line, on the piece of road that leads to nothing but it. */
  isAtStart(end: End, { x, y, z }: CarPlace): boolean {
    const [rightX, rightY, leftX, leftY, height] = this.road.lines[end];
    const [middleX, middleY] = [(rightX + leftX) / 2, (rightY + leftY) / 2];
    // positive once the line is behind the car
    const past = (x - middleX) * (leftY - rightY) - (y - middleY) * (leftX - rightX);
    return past <= 0 && distance(x, y, middleX, middleY) < START_ZONE_METRES && (z === null || Math.abs(z - height) < START_ZONE_HEIGHT);
  }

  /** A line crossed on this step: which, whether onto the course, and how far through the step. */
  crossed({ from, to }: CarStep): { end: End; isOnto: boolean; share: number } | null {
    for (const end of [0, 1] as const) {
      const crossing = this.gates[end].crossed(from, to);
      if (crossing) return { end, isOnto: crossing.key.endsWith('+'), share: crossing.share };
    }
    return null;
  }

  isUphill(begin: End): boolean {
    const [first, second] = this.road.lines.map((line) => line[4]);
    return begin === 0 ? second > first : first > second;
  }
}

const courses = new Map(SPRINT_ROADS.map((road) => [road.track, new Course(road)]));

export class RoamSprints {
  private readonly watch = new RoamWatch();
  private readonly pedals = new PedalPoints();
  private course: Course | null = null;
  /** the end the car stands at, ready to go */
  private waiting: { end: End; place: CarPlace } | null = null;
  private run: DeltaRun | null = null;
  private begin: End = 0;
  private state: DeltaState | null = null;

  constructor(private readonly book: LapBook) {}

  invalidateReference(record: LapRecord | null, force: boolean): void {
    if (this.run) LapBook.forgetReference(this.run, record, force);
  }

  leave(): void {
    this.abandon();
    this.waiting = null;
    this.course = null;
    this.watch.forget();
  }

  /** True while the car is in a canyon. */
  handle(message: CarMessage): boolean {
    const course = courses.get(Number(message.track)) ?? null;
    if (course !== this.course) {
      this.leave();
      this.course = course;
    }
    if (!course) return false;
    if (message.state.paused || message.state.replay) return true;
    const step = this.watch.next(message);
    if (!step) return true;
    if (step === 'broken') {
      this.abandon();
      this.waiting = null;
      return true;
    }
    this.pedals.take(message);
    this.drive(course, step, message);
    return true;
  }

  private drive(course: Course, step: CarStep, message: CarMessage): void {
    const { from, to } = step;
    // as in a race: such a drive is kept, but is never a best
    if (step.isReset && this.run) this.run.invalid = true;
    if (to.speed < STILL || message.state.countdown) {
      const end = ([0, 1] as const).find((each) => course.isAtStart(each, to));
      if (end !== undefined) {
        // back at a start: whatever was under way is over
        this.abandon();
        this.waiting = { end, place: to };
        return;
      }
    } else if (this.waiting) {
      const { end, place } = this.waiting;
      this.waiting = null;
      this.start(course, end, { ...place, time: from.time }, message, false);
    }
    const line = course.crossed(step);
    if (line && !line.isOnto && this.run && line.end !== this.begin) {
      this.finish(course, step, line.share);
      return;
    }
    if (line) {
      const place = placeWithin(step, line.share);
      const isUnderWay = this.run && line.end === this.begin && line.isOnto && this.run.rolling === false;
      if (!line.isOnto) this.abandon();
      else if (!isUnderWay) this.start(course, line.end, place, message, true);
    }
    if (!this.run) return;
    this.lengthen(this.run, step);
    if (to.time - this.run.t0 > LONGEST_SECONDS) {
      this.abandon();
      return;
    }
    this.state = this.book.compare(this.run, to.x, to.y, to.time - this.run.t0, to.speed);
  }

  private start(course: Course, end: End, place: CarPlace, message: CarMessage, isRolling: boolean): void {
    this.abandon();
    const { track } = course.road;
    const way = course.isUphill(end) ? 'uphill' : 'downhill';
    const [rightX, rightY, leftX, leftY] = course.road.lines[end];
    const width = distance(rightX, rightY, leftX, leftY);
    const routeKey = `canyon:${track}:${way === 'uphill' ? 'up' : 'down'}`;
    const name = NAMES[track] ?? (message.place || `Canyon ${track}`);
    this.begin = end;
    this.run = {
      car: place.car,
      model: message.carModel,
      race: `${name} ${way}|f`,
      raceKind: 'canyon',
      routeKey,
      t0: place.time,
      x0: place.x,
      y0: place.y,
      dir: [(leftY - rightY) / width, (rightX - leftX) / width],
      uid: this.book.store.newId(),
      len: 0,
      pts: [this.pedals.point(tenths(place.x), tenths(place.y), 0, Math.round(place.speed * 3.6))],
      ref: null,
      index: 0,
      index0: 0,
      rolling: isRolling,
    };
    this.book.tell({ phase: 'start', race: this.run.race });
  }

  private lengthen(run: DeltaRun, { to, metres }: Pick<CarStep, 'to' | 'metres'>, isLast = false): void {
    run.len += metres;
    const [lastX, lastY] = run.pts[run.pts.length - 1];
    if (run.pts.length >= MOST_POINTS || (!isLast && distance(to.x, to.y, lastX, lastY) < STEP_METRES)) return;
    run.pts.push(this.pedals.point(tenths(to.x), tenths(to.y), hundredths(to.time - run.t0), Math.round(to.speed * 3.6)));
  }

  private finish(course: Course, step: CarStep, share: number): void {
    const { run } = this;
    if (!run) return;
    const at = placeWithin(step, share);
    this.lengthen(run, { to: at, metres: step.metres * share }, true);
    this.run = null;
    this.state = null;
    if (run.len < course.road.length * SHORTEST_SHARE) {
      this.book.note(at.time - run.t0, 'run not counted: shorter than the road');
      this.book.tell({ phase: 'abandon' });
      return;
    }
    this.book.finish(run, at.time - run.t0);
  }

  private abandon(): void {
    if (this.run) this.book.tell({ phase: 'abandon' });
    this.run = null;
    this.state = null;
  }

  /** null outside of a canyon. */
  read(): DeltaState | null {
    if (!this.course) return null;
    return this.state ?? { status: 'roam', stretch: { note: 'sprint' } };
  }
}
