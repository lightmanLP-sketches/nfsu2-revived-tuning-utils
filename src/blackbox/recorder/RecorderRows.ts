// Owns the dynamic feed columns, scales and sector latch that turn a car
// message into one CSV row plus its sparse car-info snapshot.
import { cellText, columnsOf, flatten, isKept } from '../../lib/csv';
import { PlaceTracker } from './PlaceFormatter';
import { SectorLatch } from './TrackData';
import { CAR_FIELDS, recorderColumn, recorderScale } from './RecorderFields';
import { RecorderSnapshots, type CarInfoMessage } from './RecorderSnapshots';
import type { RecorderCarMessage, RecorderState } from './RecorderTypes';
import type { FeedMessage } from '../../common/bridge/FeedBridge';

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

  private recordCells(flat: Record<string, unknown>): string[] {
    return this.feedColumns.map((key, index) => {
      const raw = flat[key];
      const scale = this.scales[index];
      if (scale !== 1 && typeof raw === 'number') return String(raw * scale);
      return cellText(raw);
    });
  }

  private ensureColumns(flat: Record<string, unknown>): void {
    const state = this.state;
    if (!state.columns) {
      this.feedColumns = columnsOf(flat, CAR_FIELDS);
      state.columns = this.feedColumns.map(recorderColumn);
      this.scales = this.feedColumns.map(recorderScale);
      this.knownKeys = new Set(Object.keys(flat));
      return;
    }
    let added = 0;
    for (const key in flat) {
      if (this.knownKeys.has(key)) continue;
      this.knownKeys.add(key);
      if (isKept(key, CAR_FIELDS)) {
        this.feedColumns.push(key);
        state.columns.push(recorderColumn(key));
        this.scales.push(recorderScale(key));
        added++;
      }
    }
    if (added && state.rows.length) {
      const pad = ','.repeat(added);
      for (let index = 0; index < state.rows.length; index++) state.rows[index] += pad;
    }
  }

  append(message: RecorderCarMessage): void {
    const state = this.state;
    const sample = this.sectors.addTo(message);
    const flat = flatten(sample);
    this.ensureColumns(flat);
    if (message.carKey !== undefined) state.carKey = message.carKey;
    if (state.route && message.track !== undefined && String(state.route.track) === String(message.track)) {
      state.routeDriven = state.route;
    }
    this.placeTracker.update(message);
    state.rows.push(this.recordCells(flat).join(','));
    state.infoSnapshots.push(this.snapshots.next());
  }
}
