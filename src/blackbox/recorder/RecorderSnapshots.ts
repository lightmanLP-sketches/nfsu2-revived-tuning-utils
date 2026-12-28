// Tracks optional car-info messages and emits sparse snapshots only when the
// active car's facts change.
import { columnsOf, rowFrom } from '@nfsu2/lib/csv';
import { infoColumnName } from '@nfsu2/common/telemetry/compat/format/blackbox/InfoColumns';
import { CAR_INFO_FIELDS } from './RecorderFields';
import type { RecorderInfoMessage, RecorderState } from './RecorderTypes';

export type CarInfoMessage = RecorderInfoMessage;

export class RecorderSnapshots {
  private lastSnapshotKey = '';
  private cachedInfo: CarInfoMessage | null = null;
  private cachedFacts: Record<string, string> | null = null;
  private cachedFactsKey = '';

  constructor(private readonly state: RecorderState) {}

  reset(): void {
    this.lastSnapshotKey = '';
    this.cachedInfo = null;
    this.cachedFacts = null;
    this.cachedFactsKey = '';
  }

  handleCarInfo(message: CarInfoMessage | null | undefined): void {
    if (!message) return;
    this.state.carInfo.set(message.carKey, message);
    this.state.lastCarInfo = message;
  }

  private active(): CarInfoMessage | null {
    const state = this.state;
    const key = state.carKey;
    const mapped = key !== null && key !== undefined ? state.carInfo.get(key) : undefined;
    if (mapped) return mapped;
    const last = state.lastCarInfo;
    if (last && (last.carKey === undefined || last.carKey === key)) return last;
    return null;
  }

  private snapshotOf(info: CarInfoMessage): Record<string, string> {
    const names = columnsOf(info, CAR_INFO_FIELDS);
    const values = rowFrom(info, names);
    const facts: Record<string, string> = {};
    names.forEach((name, index) => { facts[infoColumnName(name)] = values[index]; });
    return facts;
  }

  private keyOf(carKey: unknown, snapshot: Record<string, string>): string {
    return JSON.stringify([carKey, Object.keys(snapshot).sort().map((key) => [key, snapshot[key]])]);
  }

  /** Snapshot for the current row, or null when the active car's facts did not change. */
  next(): Record<string, string> | null {
    const info = this.active();
    if (!info) return null;
    if (info !== this.cachedInfo || !this.cachedFacts) {
      this.cachedInfo = info;
      this.cachedFacts = this.snapshotOf(info);
      this.cachedFactsKey = this.keyOf(undefined, this.cachedFacts);
    }
    // The facts only change when car-info changes, so serializing them again
    // for every car frame was the recorder feed's hottest cost.
    const key = String(this.state.carKey) + '\u0000' + this.cachedFactsKey;
    if (key === this.lastSnapshotKey) return null;
    this.lastSnapshotKey = key;
    return this.cachedFacts;
  }
}
