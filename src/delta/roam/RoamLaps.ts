// Laps in free roam. Whoever comes back to a gate the way it was crossed before has driven a loop.
// Its name is the gates on it in their order, wherever it was joined, so the same loop is known
// again another day. It is timed from one of them, its line: the first gate ever crossed twice on
// it. The laps are kept as race laps are (LapBook) and can do all they can do.
import { distance } from '../DeltaGeometry';
import type { CarMessage } from '../DeltaMessage';
import type { DeltaRun } from '../DeltaRaceTypes';
import { LapBook } from '../LapBook';
import { PedalPoints } from '../PedalPoints';
import { gatesOf } from './RoamGates';
import { type CarPlace, type CarStep, RoamWatch, placeWithin } from './RoamWatch';

const STEP_METRES = 5;
const MOST_POINTS = 8000;
/** a shorter way back to the same gate is a turn on the spot or a roundabout */
const SHORTEST_METRES = 500;
/** s of standing still that end a drive, as for the stretches */
const STOPPED_SECONDS = 3;
const STILL = 1;

const CITY_NAMES: Readonly<Record<string, string>> = { bayview: 'Bayview', ug1: 'Olympic City', rockport: 'Rockport', palmont: 'Palmont' };

interface Crossing {
  gate: string;
  key: string;
  place: CarPlace;
  /** m driven, and how many places were kept, when it was crossed */
  metres: number;
  index: number;
}

/** What is known of a loop. */
interface Loop {
  routeKey: string;
  race: string;
  /** short for the gate that is its line */
  line: string;
}

/** Eight letters and digits for any text (FNV-1a). */
function shortFor(text: string): string {
  let hash = 0x811c9dc5;
  for (let at = 0; at < text.length; at++) hash = Math.imul(hash ^ text.charCodeAt(at), 0x01000193);
  return (hash >>> 0).toString(16).padStart(8, '0');
}

/** The same for a loop wherever it is begun: of all its turns the one that sorts first. */
function loopOf(keys: readonly string[]): string {
  const turns = keys.map((_, at) => [...keys.slice(at), ...keys.slice(0, at)].join(' '));
  return shortFor(turns.reduce((first, turn) => (turn < first ? turn : first)));
}

const tenths = (value: number): number => Math.round(value * 10) / 10;
const hundredths = (value: number): number => Math.round(value * 100) / 100;

export class RoamLaps {
  private readonly watch = new RoamWatch();
  private readonly pedals = new PedalPoints();
  private crossings: Crossing[] = [];
  /** the places driven since the first of the crossings, with the feed's own time */
  private trail: DeltaPoint[] = [];
  private metres = 0;
  private stillSince: number | null = null;
  /** the lap under way, once a loop is driven for the second time */
  private run: DeltaRun | null = null;
  private state: DeltaState | null = null;

  constructor(private readonly book: LapBook) {}

  invalidateReference(record: LapRecord | null, force: boolean): void {
    if (this.run) LapBook.forgetReference(this.run, record, force);
  }

  leave(): void {
    this.end();
    this.watch.forget();
  }

  private end(): void {
    this.quitLap();
    this.crossings = [];
    this.trail = [];
    this.metres = 0;
    this.stillSince = null;
  }

  private quitLap(): void {
    if (this.run) this.book.tell({ phase: 'abandon' });
    this.run = null;
    this.state = null;
  }

  handle(message: CarMessage): void {
    if (message.state.paused || message.state.replay) return;
    const gates = gatesOf(message.map, message.track);
    if (!gates) {
      this.leave();
      return;
    }
    const step = this.watch.next(message);
    if (!step) return;
    if (step === 'broken' || step.isReset || this.isParked(step.to)) {
      this.end();
      return;
    }
    this.pedals.take(message);
    const crossing = gates.crossed(step.from, step.to);
    if (crossing) {
      const place = placeWithin(step, crossing.share);
      this.lengthen({ to: place, metres: step.metres * crossing.share }, true);
      this.cross(crossing.gate, crossing.key, place, message);
      this.lengthen({ to: step.to, metres: step.metres * (1 - crossing.share) });
    } else {
      this.lengthen(step);
    }
    this.compare(step.to);
  }

  private isParked({ speed, time }: CarPlace): boolean {
    if (speed >= STILL) {
      this.stillSince = null;
      return false;
    }
    this.stillSince ??= time;
    return time - this.stillSince > STOPPED_SECONDS;
  }

  private lengthen({ to, metres }: Pick<CarStep, 'to' | 'metres'>, isLast = false): void {
    if (!this.crossings.length) return;
    this.metres += metres;
    if (this.run) this.run.len += metres;
    const last = this.trail[this.trail.length - 1];
    if (last && !isLast && distance(to.x, to.y, last[0], last[1]) < STEP_METRES) return;
    this.trail.push(this.pedals.point(tenths(to.x), tenths(to.y), to.time, Math.round(to.speed * 3.6)));
    if (this.trail.length > MOST_POINTS) this.dropBefore(1);
  }

  /** Forgets what was driven before a crossing. */
  private dropBefore(at: number): void {
    const kept = this.crossings.slice(at);
    if (!kept.length) {
      this.end();
      return;
    }
    const { index } = kept[0];
    this.trail = this.trail.slice(index);
    this.crossings = kept.map((crossing) => ({ ...crossing, index: crossing.index - index }));
    if (this.run && kept[0].place.time > this.run.t0) this.quitLap();
  }

  private cross(gate: string, key: string, place: CarPlace, message: CarMessage): void {
    const previous = this.crossings[this.crossings.length - 1];
    // turned round and came back: the way there was no part of a loop
    if (previous?.gate === gate && previous.key !== key) this.end();
    if (!this.trail.length) this.trail.push(this.pedals.point(tenths(place.x), tenths(place.y), place.time, Math.round(place.speed * 3.6)));
    this.crossings.push({ gate, key, place, metres: this.metres, index: this.trail.length - 1 });
    const before = this.crossings.slice(0, -1).map((crossing) => crossing.key).lastIndexOf(key);
    if (before < 0) return;
    const length = this.metres - this.crossings[before].metres;
    if (length < SHORTEST_METRES) {
      this.dropBefore(this.crossings.length - 1);
      return;
    }
    this.close(before, length, message);
  }

  /** The loop from an earlier crossing to the last one is closed. */
  private close(before: number, length: number, message: CarMessage): void {
    const last = this.crossings.length - 1;
    const round = this.crossings.slice(before, last);
    const loop = this.loopFor(round, before, length, message);
    const isAtLine = shortFor(this.crossings[last].key) === loop.line;
    if (isAtLine) {
      // the one lap a loop is found with began before anyone was told
      const wasTold = this.run?.routeKey === loop.routeKey;
      this.run = null;
      const lap = this.runFrom(loop, before, message);
      lap.len = length;
      if (!wasTold) this.book.tell({ phase: 'abandon' });
      this.book.finish(lap, this.crossings[last].place.time - lap.t0);
    }
    this.quitLap();
    const line = isAtLine ? last : before + round.findIndex((crossing) => shortFor(crossing.key) === loop.line);
    const run = this.runFrom(loop, line, message);
    run.len = this.metres - this.crossings[line].metres;
    this.dropBefore(line);
    this.run = run;
    if (isAtLine) this.book.tell({ phase: 'start', race: run.race });
  }

  private loopFor(round: readonly Crossing[], before: number, length: number, message: CarMessage): Loop {
    const start = `loop:${loopOf(round.map(({ key }) => key))}:`;
    const { refs } = this.book.store;
    const known = refs.find((record) => record.rkey?.startsWith(start));
    if (known?.rkey && known.race) return { routeKey: known.rkey, race: known.race, line: known.rkey.slice(start.length) };
    const line = shortFor(round[0].key);
    const routeKey = start + line;
    const city = CITY_NAMES[String(message.map)] ?? 'Free roam';
    const name = `${message.place || city} loop ${(length / 1000).toFixed(1)} km, ${this.isClockwise(this.crossings[before].index) ? 'clockwise' : 'counterclockwise'}`;
    const isTaken = (race: string): boolean => refs.some((record) => record.race === race);
    let race = `${name}|f`;
    for (let number = 2; isTaken(race); number++) race = `${name} (${number})|f`;
    return { routeKey, race, line };
  }

  /** Which way round, seen on the map: by the area the loop closes round. */
  private isClockwise(from: number): boolean {
    let area = 0;
    for (let at = from + 1; at < this.trail.length; at++) {
      const [[x0, y0], [x1, y1]] = [this.trail[at - 1], this.trail[at]];
      area += x0 * y1 - x1 * y0;
    }
    const [[x0, y0], [x1, y1]] = [this.trail[this.trail.length - 1], this.trail[from]];
    return area + x0 * y1 - x1 * y0 < 0;
  }

  /** The drive from one of the crossings to here. */
  private runFrom({ routeKey, race }: Loop, at: number, message: CarMessage): DeltaRun {
    const { place, index } = this.crossings[at];
    const points = this.trail.slice(index).map((point): DeltaPoint => {
      const [x, y, time, ...driver] = point;
      return [x, y, hundredths(time - place.time), ...driver] as DeltaPoint;
    });
    const ahead = points.find(([x, y]) => distance(x, y, place.x, place.y) > STEP_METRES);
    const away = ahead ? distance(ahead[0], ahead[1], place.x, place.y) : 1;
    return {
      car: place.car,
      model: message.carModel,
      race,
      raceKind: 'loop',
      routeKey,
      t0: place.time,
      x0: place.x,
      y0: place.y,
      dir: ahead ? [(ahead[0] - place.x) / away, (ahead[1] - place.y) / away] : null,
      uid: this.book.store.newId(),
      len: 0,
      pts: points,
      ref: null,
      index: 0,
      index0: 0,
      rolling: true,
    };
  }

  private compare({ x, y, time, speed }: CarPlace): void {
    if (!this.run) return;
    this.state = this.book.compare(this.run, x, y, time - this.run.t0, speed);
    // off its way it is no lap any more, but maybe the beginning of another loop
    if (this.state.status === 'off') this.quitLap();
  }

  /** null while no lap is under way. */
  read(): DeltaState | null {
    return this.state;
  }
}
