// Owns the dynamic feed columns, scales and sector latch that turn a car
// message into one CSV row plus its sparse car-info snapshot.
import { cellText, columnsOf, flatten, isKept } from '@nfsu2/lib/csv';
import { profiler } from '@nfsu2/common/diag/Profiler';
import { PlaceTracker } from './PlaceFormatter';
import { SectorLatch } from './TrackData';
import { CAR_FIELDS, recorderColumn, recorderScale } from './RecorderFields';
import { RecorderSnapshots, type CarInfoMessage } from './RecorderSnapshots';
import type { RecorderCarMessage, RecorderState } from './RecorderTypes';
import type { FeedMessage } from '@nfsu2/common/bridge/FeedBridge';

export class RecorderRows {
  readonly snapshots: RecorderSnapshots;
  private knownKeys = new Set<string>();
  private feedColumns: string[] = [];
  private scales: number[] = [];
  private readonly sectors = new SectorLatch();
  private readonly placeTracker: PlaceTracker;

  constructor(private readonly state: RecorderState) {
    this.snapshots = new RecorderSnapshots(state);
    this.placeTracker = new PlaceTracker(state.place);
  }

  reset(): void {
    this.knownKeys = new Set();
    this.feedColumns = [];
    this.scales = [];
    this.sectors.reset();
    this.snapshots.reset();
  }

  handleCarInfo(message: CarInfoMessage | null | undefined): void {
    this.snapshots.handleCarInfo(message);
  }

  handleSector(message: FeedMessage): void {
    if (this.state.recording) this.sectors.update(message);
  }

  private ensureColumns(flat: Record<string, unknown>): void {
    const state = this.state;
    if (!state.columns) {
      this.feedColumns = columnsOf(flat, CAR_FIELDS);
      state.columns = this.feedColumns.map(recorderColumn);
      this.scales = this.feedColumns.map(recorderScale);
      this.knownKeys = new Set(Object.keys(flat));
      for (const name of state.columns) state.rows.addColumn(name);
      return;
    }
    for (const key in flat) {
      if (this.knownKeys.has(key)) continue;
      this.knownKeys.add(key);
      if (isKept(key, CAR_FIELDS)) {
        const name = recorderColumn(key);
        this.feedColumns.push(key);
        state.columns.push(name);
        this.scales.push(recorderScale(key));
        state.rows.addColumn(name);
      }
    }
  }

  append(message: RecorderCarMessage): void {
    const state = this.state;
    const sample = this.sectors.addTo(message);
    const flat = __PROFILE__ ? profiler.time('recorder.flatten', () => flatten(sample)) : flatten(sample);
    this.ensureColumns(flat);
    if (message.carKey !== undefined) state.carKey = message.carKey;
    if (state.route && message.track !== undefined && String(state.route.track) === String(message.track)) {
      state.routeDriven = state.route;
    }
    this.placeTracker.update(message);
    const writeRow = (): void => {
      state.rows.beginRow();
      for (let index = 0; index < this.feedColumns.length; index++) {
        const raw = flat[this.feedColumns[index]];
        state.rows.setValue(index, typeof raw === 'string' ? cellText(raw) : raw, this.scales[index]);
      }
      state.rows.endRow();
    };
    if (__PROFILE__) profiler.time('recorder.rows', writeRow);
    else writeRow();
    const nextSnapshot = (): Record<string, string> | null => this.snapshots.next();
    state.infoSnapshots.push(__PROFILE__ ? profiler.time('recorder.snapshot', nextSnapshot) : nextSnapshot());
  }
}
