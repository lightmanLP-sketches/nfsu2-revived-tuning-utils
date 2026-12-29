// Times each race lap from the live car feed and compares it with the lap chosen
// in the DeltaLapStore (best, newest, picked or the ideal built by DeltaIdealBuilder).
// Races only: free roam is RoamTracker's. The lap boundary is detected from lap counters,
// the finish flag, or crossing the starting point after a full lap.
import { distance, nearestPoint, shareAlong } from './DeltaGeometry';
import { DeltaIdealBuilder } from './DeltaIdealBuilder';
import { DeltaLapStore } from './DeltaLapStore';
import { readCarMessage, type CarMessage, type RaceInfo } from './DeltaMessage';
import { DeltaReferenceResolver } from './DeltaReferenceResolver';
import { DeltaFinishHandler } from './DeltaFinishHandler';
import type { DeltaRun, FinishDetail, PedalTotals, PreviousSample } from './DeltaRaceTypes';

const STEP_METRES = 3;
const MIN_LAP_METRES = 400;
const MAX_ROUTE_KEY = 40;

const isRecord = (value: unknown): value is Record<string, unknown> =>
  Boolean(value) && typeof value === 'object' && !Array.isArray(value);

export class RaceTracker {
  private run: DeltaRun | null = null;
  private previous: PreviousSample | null = null;
  private lastRun: DeltaRun | null = null;
  private output: DeltaState = { status: 'idle' };
  private flash: DeltaFlash | null = null;
  private roaming = false;
  private shownStatus = '';
  private readonly pedals: PedalTotals = { throttle: 100, brake: 0, handbrake: 0, nitrous: 0 };
  private readonly ideals: DeltaIdealBuilder;
  private readonly references = new DeltaReferenceResolver();
  private readonly finishHandler: DeltaFinishHandler;

  constructor(private readonly store: DeltaLapStore) {
    this.ideals = new DeltaIdealBuilder(store);
    this.finishHandler = new DeltaFinishHandler({
      store,
      setFlash: (flash) => { this.flash = flash; },
      tell: (detail) => this.tell(detail),
      setLastRun: (run) => { this.lastRun = run; },
    });
  }

  whenIdle(): Promise<void> {
    return Promise.all([this.store.whenIdle(), this.ideals.whenIdle()]).then(() => undefined);
  }

  invalidateReference(record: LapRecord | null, force = false): void {
    if (!this.run) return;
    if (force || (record && this.run.ref === record)) {
      this.run.ref = null;
      this.run.looked = undefined;
    }
  }

  private tell(detail: FinishDetail): void {
    try {
      window.dispatchEvent(new CustomEvent('nfsu2-blackbox-lap', { detail }));
    } catch (_) { /* No listener. */ }
  }

  private percent(value: unknown): number {
    return Math.round(Math.max(0, Math.min(1, Number(value) || 0)) * 100);
  }

  private makePoint(x: number, y: number, time: number, speedKmh: number): DeltaPoint {
    const brakeOn = this.pedals.brake > 20 || this.pedals.handbrake > 20 ? 1 : 0;
    const point: DeltaPoint = [
      x, y, time, brakeOn, speedKmh,
      this.pedals.throttle, this.pedals.brake, this.pedals.handbrake, this.pedals.nitrous,
    ];
    this.pedals.throttle = 100;
    this.pedals.brake = 0;
    this.pedals.handbrake = 0;
    this.pedals.nitrous = 0;
    return point;
  }

  raceKey(message: { race?: RaceInfo }): string | null {
    const race = message.race;
    return race && race.kind && race.kind !== 'none' && race.name
      ? `${race.name.trim()}|${race.reverse ? 'r' : 'f'}`
      : null;
  }

  raceKind(message: { race?: RaceInfo }): string {
    return message.race && message.race.kind && message.race.kind !== 'none'
      ? message.race.kind
      : '';
  }

  private routeKey(message: { race?: RaceInfo }): string {
    const key = message.race?.routeKey;
    return typeof key === 'string' ? key.slice(0, MAX_ROUTE_KEY) : '';
  }

  /** The game's own start of a race's first lap (standing grid or rolling); our guess otherwise. */
  private startsRolling(message: { race?: RaceInfo }, guess: boolean): boolean {
    const race = message.race;
    const isFirstLap = !((race?.lap ?? 0) > 1);
    return isFirstLap && typeof race?.standingStart === 'boolean' ? !race.standingStart : guess;
  }

  inRace(value: unknown): boolean {
    if (!isRecord(value)) return false;
    const race = isRecord(value.race) ? value.race : null;
    const state = isRecord(value.state) ? value.state : {};
    return Boolean(race && race.kind && race.kind !== 'none' && race.kind !== 'roam' && !state.roam);
  }

  private begin(message: CarMessage, x: number, y: number, rolling: boolean): void {
    const run: DeltaRun = {
      car: message.carKey || '',
      model: message.carModel || '',
      race: this.raceKey(message),
      raceKind: this.raceKind(message),
      routeKey: this.routeKey(message),
      raceLap: message.race?.lap,
      t0: message.time,
      x0: x,
      y0: y,
      dir: null,
      uid: this.store.newId(),
      len: 0,
      pts: [this.makePoint(x, y, 0, Math.round((message.speed || 0) * 3.6))],
      ref: null,
      index: 0,
      index0: 0,
      rolling: this.startsRolling(message, rolling),
    };
    this.run = run;
    this.tell({ phase: 'start', race: run.race });
  }

  private findReference(): LapRecord | null {
    return this.references.find(this.store, this.ideals, this.run!);
  }

  private finish(time: number): void {
    this.finishHandler.finish(this.run!, time);
  }

  private finishUnclean(run: DeltaRun, time: number): void {
    this.finishHandler.finishUnclean(run, time);
  }

  reset(): void {
    this.run = null;
    this.previous = null;
    this.lastRun = null;
    this.output = { status: 'idle' };
    this.flash = null;
    this.roaming = false;
    this.shownStatus = '';
  }

  private abandon(): void {
    if (this.run) this.tell({ phase: 'abandon' });
    if (this.run && this.run.len > 100) this.lastRun = this.run;
    this.run = null;
    this.output = { status: 'idle' };
  }

  private compare(x: number, y: number, time: number, speed: number): void {
    const run = this.run!;
    if (!run.ref) {
      if (run.looked !== undefined && time - run.looked >= 0 && time - run.looked < 0.5
        && run.lookedAt === this.store.refs.length) {
        this.output = { status: 'learning', time, mode: this.store.target.mode };
        return;
      }
      run.looked = time;
      run.lookedAt = this.store.refs.length;
      const reference = this.findReference();
      if (!reference) {
        this.output = { status: 'learning', time, mode: this.store.target.mode };
        return;
      }
      run.ref = reference;
      const referencePoints = reference.pts || [];
      const start = nearestPoint(referencePoints, run.x0, run.y0, 0, Math.ceil(referencePoints.length * 0.15));
      run.index0 = start.i;
      run.index = start.i;
    }
    const points = run.ref.pts || [];
    let hit = nearestPoint(points, x, y, run.index - 10, run.index + 60);
    if (hit.d > 40) hit = nearestPoint(points, x, y, run.index, run.index + 600);
    if (hit.d > 45) {
      this.output = { status: 'off', time, best: run.ref.time };
      return;
    }
    run.index = hit.i;
    const a = points[hit.i];
    const b = points[Math.min(points.length - 1, hit.i + 1)];
    const lengthSquared = (b[0] - a[0]) ** 2 + (b[1] - a[1]) ** 2;
    const fraction = shareAlong(a, b, x, y);
    const referenceTime = a[2] + (b[2] - a[2]) * fraction - points[run.index0][2];
    const ideal = this.ideals.current;
    const route = run.ref.id === 'ideal' && ideal && run.ref === ideal.f
      ? `ideal:${ideal.key}:${ideal.sig}`
      : String(run.ref.id);
    const on: DeltaOn = {
      route,
      pts: points,
      i: hit.i,
      f: Math.max(0, fraction),
      step: Math.sqrt(lengthSquared),
      speed,
    };
    this.output = {
      status: 'ok',
      delta: time < 0.3 ? 0 : time - referenceTime,
      time,
      best: run.ref.time,
      on,
      tag: run.tag || 'best',
    };
  }

  handleCarMessage(value: unknown): void {
    const message = readCarMessage(value);
    if (!message) return;
    const position = message.pos;
    const x = position[0];
    const y = position[1];
    const state = message.state;
    const speed = message.speed || 0;
    const before = this.previous;
    const laps = message.events?.lapsCompleted ?? null;
    this.previous = {
      x,
      y,
      t: message.time,
      speed,
      lap: message.race?.lap,
      laps,
      finished: state.finished,
      message,
    };
    this.roaming = !this.inRace(message);
    if (state.paused || state.replay || !before) return;

    const raceKey = this.raceKey(message);
    const jumped = message.time < before.t
      || distance(x, y, before.x, before.y) > 40
      || Boolean(this.run && message.carKey !== this.run.car)
      || Boolean(this.run && raceKey && this.run.race && raceKey !== this.run.race);
    if (jumped) {
      this.abandon();
      return;
    }
    if (this.roaming) {
      if (this.run) this.abandon();
      this.output = { status: 'roam' };
      return;
    }
    // A race quit before the finish: the lap under way is not counted.
    if (message.race?.aborted === true) {
      if (this.run) this.abandon();
      return;
    }
    // The message before this one still belongs to the lap under way.
    if (this.run && before.message.race?.lapValid === false) this.run.invalid = true;
    if (this.output.status === 'roam') this.output = { status: 'idle' };

    if (speed < 1) {
      if (this.run && this.run.len < 30) this.run = null;
      return;
    }
    if (state.countdown) return;
    if (!this.run) {
      const race = message.race;
      const lapUp = (laps !== null && typeof before.laps === 'number' && laps > before.laps)
        || Boolean(race && typeof race.lap === 'number' && typeof before.lap === 'number' && race.lap > before.lap);
      if (before.speed < 1) this.begin(message, before.x, before.y, false);
      else if (lapUp && !state.finished) this.begin(message, x, y, true);
      return;
    }

    const run = this.run;
    const step = distance(x, y, before.x, before.y);
    run.len += step;
    const elapsed = message.time - run.t0;
    if (!run.dir && run.len > 15) {
      const directionDistance = distance(x, y, run.x0, run.y0) || 1;
      run.dir = [(x - run.x0) / directionDistance, (y - run.y0) / directionDistance];
      run.ref = null;
    }
    this.pedals.throttle = Math.min(this.pedals.throttle, this.percent(message.throttle));
    this.pedals.brake = Math.max(this.pedals.brake, this.percent(message.brake));
    this.pedals.handbrake = Math.max(this.pedals.handbrake, this.percent(message.handbrake));
    if (message.nitrousOn) this.pedals.nitrous = 1;
    const tail = run.pts[run.pts.length - 1];
    if (distance(x, y, tail[0], tail[1]) >= STEP_METRES && run.pts.length < 6000) {
      run.pts.push(this.makePoint(
        Math.round(x * 10) / 10,
        Math.round(y * 10) / 10,
        Math.round(elapsed * 100) / 100,
        Math.round(speed * 3.6),
      ));
    }

    const race = message.race;
    const counted = Boolean(race && race.kind && race.kind !== 'none'
      && typeof race.laps === 'number' && race.laps > 1 && typeof race.lap === 'number');
    const officialTime = (time: number): number => (race && typeof race.lastLap === 'number' && race.lastLap > 0
      && Math.abs(race.lastLap - time) < 1.5
      ? race.lastLap
      : time);
    const lapsUp = laps !== null && before.laps !== null && before.laps !== undefined && laps > before.laps;
    if (lapsUp || (counted && typeof before.lap === 'number' && typeof race?.lap === 'number' && race.lap > before.lap)) {
      if (race?.lapValid === false) run.invalid = true;
      this.finish(officialTime(elapsed));
      if (state.finished) {
        this.run = null;
        this.output = { status: 'idle' };
        return;
      }
      this.begin(message, x, y, true);
    } else if (state.finished && !before.finished) {
      if (race?.lapValid === false) run.invalid = true;
      this.finish(elapsed);
      this.run = null;
      this.output = { status: 'idle' };
      return;
    } else if (!counted && run.dir && run.len > MIN_LAP_METRES) {
      const along = (x - run.x0) * run.dir[0] + (y - run.y0) * run.dir[1];
      const was = (before.x - run.x0) * run.dir[0] + (before.y - run.y0) * run.dir[1];
      const side = Math.abs((x - run.x0) * run.dir[1] - (y - run.y0) * run.dir[0]);
      const heading = step
        ? ((x - before.x) * run.dir[0] + (y - before.y) * run.dir[1]) / step
        : 0;
      if (was < 0 && along >= 0 && side < 25 && heading > 0.5) {
        const part = along === was ? 1 : -was / (along - was);
        const at = before.t + (message.time - before.t) * part;
        const direction = run.dir;
        const x0 = run.x0;
        const y0 = run.y0;
        this.finish(at - run.t0);
        this.begin(message, x0, y0, true);
        run.t0 = at;
        run.dir = direction;
        run.pts[0] = this.makePoint(x0, y0, 0, Math.round(speed * 3.6));
      }
    }
    this.compare(x, y, message.time - run.t0, speed);
  }

  readState(): DeltaState {
    if (this.output.status !== this.shownStatus) {
      this.shownStatus = this.output.status;
      try { document.documentElement.setAttribute('data-bx-delta', this.shownStatus); } catch (_) { /* Fine. */ }
    }
    const flash = this.flash && performance.now() - (this.flash.at || 0) < 5000 ? this.flash : null;
    return Object.assign({ flash, saved: this.store.refs.length, roam: this.roaming }, this.output);
  }
}
