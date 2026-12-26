import { deltaApi } from '@nfsu2/common/page-api';
import type { CarMessage, DeltaSnapshot } from '../types';

export type DeltaReader = () => DeltaSnapshot;

/** Reads the delta service once per car message and delta-settings version. */
export class DeltaSnapshotCache {
  private lastMessage: CarMessage | null = null;
  private lastVersion = -1;
  private lastValue: DeltaSnapshot | null = null;

  constructor(
    private readonly readDelta: DeltaReader = () => deltaApi().read() as unknown as DeltaSnapshot,
  ) {}

  read(message: CarMessage | null, version: number): DeltaSnapshot {
    if (this.lastValue && this.lastMessage === message && this.lastVersion === version) return this.lastValue;
    this.lastMessage = message;
    this.lastVersion = version;
    this.lastValue = this.readDelta();
    return this.lastValue;
  }
}
