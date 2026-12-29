// One delta over all that is timed: laps in races (RaceTracker) and in free roam stretches of street
// (RoamTracker), loops driven as laps (RoamLaps) and canyons from end to end (RoamSprints). Keeps the constructor and reference-invalidation wiring used by store and runtime.
import type { DeltaLapStore } from './DeltaLapStore';
import { readCarMessage, type RaceInfo } from './DeltaMessage';
import { RaceTracker } from './RaceTracker';
import { LapBook } from './LapBook';
import { RoamLaps } from './roam/RoamLaps';
import { RoamSprints } from './roam/RoamSprints';
import { RoamStore } from './roam/RoamStore';
import { RoamTracker } from './roam/RoamTracker';

export class DeltaTracker {
  private enabled = true;
  private readonly book: LapBook;
  private readonly race: RaceTracker;
  private readonly laps: RoamLaps;
  private readonly sprints: RoamSprints;
  private hasLaps = true;
  readonly roamStore: RoamStore;
  readonly roam: RoamTracker;

  constructor(store: DeltaLapStore) {
    this.book = new LapBook(store);
    this.race = new RaceTracker(this.book);
    this.laps = new RoamLaps(this.book);
    this.sprints = new RoamSprints(this.book);
    this.roamStore = new RoamStore(store.saving);
    this.roam = new RoamTracker(this.roamStore, () => store.target);
    store.onReferenceInvalidated = (record, force = false) => {
      this.race.invalidateReference(record, force);
      this.laps.invalidateReference(record, force);
      this.sprints.invalidateReference(record, force);
    };
  }

  whenIdle(): Promise<void> {
    return Promise.all([this.book.whenIdle(), this.roamStore.whenIdle()]).then(() => undefined);
  }

  setEnabled(on: boolean): void {
    if (this.enabled === on) return;
    this.enabled = on;
    if (!on) {
      this.race.reset();
      this.leaveRoam();
    }
  }

  /** Whether loops and canyons are timed as well. */
  setRoamLaps(on: boolean): void {
    if (this.hasLaps === on) return;
    this.hasLaps = on;
    this.laps.leave();
    this.sprints.leave();
  }

  private leaveRoam(): void {
    this.roam.leave();
    this.laps.leave();
    this.sprints.leave();
  }

  handleCarMessage(message: unknown): void {
    if (!this.enabled) return;
    this.race.handleCarMessage(message);
    if (this.race.inRace(message)) {
      this.leaveRoam();
      return;
    }
    const car = readCarMessage(message);
    if (!car) return;
    this.roam.handle(car);
    if (this.hasLaps && !this.sprints.handle(car)) this.laps.handle(car);
  }

  readState(): DeltaState {
    const state = this.race.readState();
    if (state.status !== 'roam') return state;
    return { ...state, ...(this.sprints.read() ?? this.laps.read() ?? this.roam.read()) };
  }

  inRace(message: unknown): boolean {
    return this.race.inRace(message);
  }

  raceKey(message: { race?: RaceInfo }): string | null {
    return this.race.raceKey(message);
  }

  raceKind(message: { race?: RaceInfo }): string {
    return this.race.raceKind(message);
  }
}
