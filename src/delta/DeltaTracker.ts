// Compatibility facade over RaceTracker: keeps the delta tracker constructor
// and reference-invalidation wiring used by the store and runtime.
import type { DeltaLapStore } from './DeltaLapStore';
import type { RaceInfo } from './DeltaMessage';
import { RaceTracker } from './RaceTracker';

export class DeltaTracker {
  private readonly race: RaceTracker;

  constructor(store: DeltaLapStore) {
    this.race = new RaceTracker(store);
    store.onReferenceInvalidated = (record, force) => this.race.invalidateReference(record, force);
  }

  handleCarMessage(message: unknown): void {
    this.race.handleCarMessage(message);
  }

  readState(): DeltaState {
    return this.race.readState();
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
