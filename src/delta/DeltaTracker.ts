// One delta over two trackers: laps in races (RaceTracker) and stretches of street in free roam
// (RoamTracker). Keeps the constructor and reference-invalidation wiring used by store and runtime.
import type { DeltaLapStore } from './DeltaLapStore';
import { readCarMessage, type RaceInfo } from './DeltaMessage';
import { RaceTracker } from './RaceTracker';
import { RoamStore } from './roam/RoamStore';
import { RoamTracker } from './roam/RoamTracker';

export class DeltaTracker {
  private enabled = true;
  private readonly race: RaceTracker;
  readonly roamStore: RoamStore;
  readonly roam: RoamTracker;

  constructor(store: DeltaLapStore) {
    this.race = new RaceTracker(store);
    this.roamStore = new RoamStore(store.saving);
    this.roam = new RoamTracker(this.roamStore, () => store.target);
    store.onReferenceInvalidated = (record, force) => this.race.invalidateReference(record, force);
  }

  whenIdle(): Promise<void> {
    return Promise.all([this.race.whenIdle(), this.roamStore.whenIdle()]).then(() => undefined);
  }

  setEnabled(on: boolean): void {
    if (this.enabled === on) return;
    this.enabled = on;
    if (!on) {
      this.race.reset();
      this.roam.leave();
    }
  }

  handleCarMessage(message: unknown): void {
    if (!this.enabled) return;
    this.race.handleCarMessage(message);
    if (this.race.inRace(message)) {
      this.roam.leave();
      return;
    }
    const car = readCarMessage(message);
    if (car) this.roam.handle(car);
  }

  readState(): DeltaState {
    const state = this.race.readState();
    return state.status === 'roam' ? Object.assign({}, state, this.roam.read()) : state;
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
