// Persistence boundary for delta laps: one record per lap in the shared
// SettingsStorage layer, hot/cold point handling and idle writes. Ranking rules
// stay in DeltaRanking and old storage shapes are read through compat adapters.
import { drivingGate } from '@nfsu2/common/async/DrivingGate';
import { settingsStorage } from '@nfsu2/common/storage/SettingsStorage';
import { DELTA_SAVE_KEY } from '@nfsu2/common/storage/keys';
import { DeltaBestRecordsCompatV1 } from './compat/DeltaBestRecordsCompatV1';
import { DeltaExtensionLapsCompatV1 } from './compat/DeltaExtensionLapsCompatV1';
import { DeltaLapRecordStore } from './DeltaRecordStore';
import { DeferredRecordWriter } from './DeferredRecordWriter';
import type { DeltaTarget } from './DeltaTypes';

const SAVE_KEY = DELTA_SAVE_KEY;

export interface DeltaRepositoryHost {
  refs: LapRecord[];
  saving: boolean;
  readonly target: DeltaTarget;
  newId(): string;
  hot(record: LapRecord): boolean;
  sameRoute(record: LapRecord, source: unknown): boolean;
  sameKind(a: LapRecord, b: LapRecord): boolean;
  lenOf(record: LapRecord): number;
  estimate(record: LapRecord): number;
}

export class DeltaRepository {
  readonly persistent: boolean;
  private readonly records = new DeltaLapRecordStore();
  private readonly writes = new DeferredRecordWriter();
  private readonly oldExtension = __TARGET__ === 'extension' ? new DeltaExtensionLapsCompatV1() : null;
  private readonly bestRecordsCompat = new DeltaBestRecordsCompatV1();

  constructor(private readonly host: DeltaRepositoryHost) {
    this.persistent = settingsStorage.hasBackend();
    try { host.saving = settingsStorage.getItem(SAVE_KEY) !== '0'; } catch (_) { host.saving = true; }
  }

  whenIdle(): Promise<void> {
    return this.writes.settled();
  }

  put(record: LapRecord): void {
    if (!this.persistent || !this.host.saving || !this.host.hot(record)) return;
    // Capture the points before DeltaLapStore cools the older lap (pts = null).
    const snapshot = Object.assign({}, record, { pts: record.pts });
    this.writes.schedule(record.id, (cancelled) => {
      if (!this.host.saving || !this.host.refs.includes(record)) return;
      return this.records.write(snapshot, () => cancelled() || !this.host.saving || !this.host.refs.includes(record))
        .catch(() => { /* Keep for this page. */ });
    });
  }

  drop(ids: string[], always = false): void {
    if (!this.persistent || !ids.length || (!this.host.saving && !always)) return;
    void this.records.removeMany(ids).catch(() => { /* Next save retries. */ });
  }

  cool(record: LapRecord): void {
    if (!this.persistent || !this.host.saving || record.kind !== 'lap' || !this.host.hot(record) || record.id === this.host.target.pick) return;
    this.host.lenOf(record);
    record.bytes = record.bytes || this.host.estimate(record);
    record.pts = null;
  }

  warm(record: LapRecord, then?: (record: LapRecord) => void): void {
    if (this.host.hot(record)) {
      then?.(record);
      return;
    }
    if (!this.persistent || record.warming) return;
    record.warming = true;
    void this.writes.settled().then(() => this.records.read(record.id)).then((stored) => {
      record.warming = false;
      if (stored) {
        record.pts = stored.pts;
        then?.(record);
      }
    }).catch(() => { record.warming = false; });
  }

  coolOld(): void {
    const newest = new Map<string, LapRecord>();
    this.host.refs.forEach((record) => {
      if (record.kind !== 'lap' || record.inv) return;
      const key = record.car + '\u0001' + (record.rkey || record.race);
      const current = newest.get(key);
      if (!current || (record.when || 0) > (current.when || 0)) newest.set(key, record);
    });
    const keep = new Set(newest.values());
    this.host.refs.forEach((record) => {
      if (record.kind === 'lap' && !keep.has(record)) this.cool(record);
    });
  }

  readStoredPoints(records: LapRecord[], then: (points: DeltaPoint[][]) => void): void {
    if (!this.persistent) {
      then([]);
      return;
    }
    void this.writes.settled()
      .then(() => Promise.all(records.map((record) => this.records.read(record.id))))
      .then((stored) => {
        then(stored
          .filter((record): record is LapRecord => Boolean(record))
          .map((record) => record.pts as DeltaPoint[]));
      })
      .catch(() => then([]));
  }

  load(then?: () => void): void {
    void this.loadNow().then(() => then?.(), () => then?.());
  }

  private async loadNow(): Promise<void> {
    let current: LapRecord[] = [];
    let oldExtension = { records: [] as LapRecord[], ids: [] as string[] };
    if (this.persistent) {
      try { current = await this.records.readAll(); } catch (_) { current = []; }
      if (this.oldExtension) {
        try { oldExtension = await this.oldExtension.readAll(); } catch (_) { oldExtension = { records: [], ids: [] }; }
      }
    }
    const oldBest = this.bestRecordsCompat.read();
    const storedById = new Map<string, LapRecord>();
    for (const record of oldExtension.records) storedById.set(record.id, record);
    // The current shared record wins if the same id was already migrated.
    for (const record of current) storedById.set(record.id, record);
    const stored = [...storedById.values()];
    const moved = oldBest.map((record) => Object.assign({}, record, { id: this.host.newId() }));
    const fromPage = new Set(moved);
    const have = new Set(this.host.refs.map((record) => record.id));
    this.host.refs = [
      ...this.host.refs,
      ...stored.filter((record) => !have.has(record.id)).sort((a, b) => (b.when || 0) - (a.when || 0)),
      ...moved,
    ];
    const kept: LapRecord[] = [];
    const gone: string[] = [];
    for (const record of this.host.refs) {
      const twin = record.kind === 'lap' ? null : kept.find((candidate) => candidate.kind !== 'lap'
        && (record.name || candidate.name
          ? record.name && candidate.name && record.name.toLowerCase() === candidate.name.toLowerCase()
          : this.host.sameRoute(candidate, record) && this.host.sameKind(candidate, record)));
      if (!twin) {
        kept.push(record);
        continue;
      }
      if (fromPage.has(record)) {
        const at = moved.indexOf(record);
        if (at >= 0) moved.splice(at, 1);
        continue;
      }
      if (record.time !== null && (twin.time === null || record.time < twin.time)) {
        kept[kept.indexOf(twin)] = record;
        gone.push(twin.id);
      } else {
        gone.push(record.id);
      }
    }
    this.host.refs = kept;
    if (gone.length) this.drop(gone);
    const currentIds = new Set(current.map((record) => record.id));
    const surviving = new Set(kept.map((record) => record.id));
    const oldToWrite = oldExtension.records.filter((record) => !currentIds.has(record.id) && surviving.has(record.id));
    if (this.persistent && (oldToWrite.length || oldExtension.ids.length || moved.length || oldBest.length)) {
      // the old copies go only when the new ones are stored, so this waits as a whole
      drivingGate.whenAtRest(() => this.writes.schedule('compat-migrate', (cancelled) => {
        if (!this.host.saving) return;
        return this.migrateCompat(oldToWrite, oldExtension.ids, moved.slice(), oldBest.length > 0, cancelled);
      }));
    }
    this.host.refs.forEach((record) => {
      this.host.lenOf(record);
      record.bytes = record.bytes || this.host.estimate(record);
    });
    this.coolOld();
  }

  private async migrateCompat(oldRecords: LapRecord[], oldIds: string[], moved: LapRecord[], hadOldBest: boolean, cancelled: () => boolean): Promise<void> {
    if (!this.persistent || !this.host.saving) return;
    try {
      for (const record of oldRecords) {
        if (cancelled()) return;
        await this.records.write(record, cancelled);
      }
      if (oldIds.length) this.oldExtension?.remove(oldIds);
    } catch (_) { /* Keep the old keys; the next load retries. */ }
    try {
      for (const record of moved) {
        if (cancelled()) return;
        await this.records.write(record, cancelled);
      }
      if (hadOldBest) this.bestRecordsCompat.clear();
    } catch (_) { /* As above. */ }
  }

  saveSaving(on: boolean): void {
    try { settingsStorage.setItem(SAVE_KEY, on ? '1' : '0'); } catch (_) { /* Fine. */ }
  }

  bytes(refs: LapRecord[], sizeOf: (record: LapRecord) => number): Promise<number> {
    return Promise.resolve(refs.reduce((total, record) => total + sizeOf(record), 0));
  }

  storedRecords(callback: (records: LapRecord[] | null) => void): void {
    if (!this.persistent) {
      callback(null);
      return;
    }
    void this.writes.settled()
      .then(() => this.records.readAll())
      .then((records) => callback(records), () => callback(null));
  }

  updateStoredTitle(record: LapRecord, title: string | undefined): void {
    if (!this.persistent || !this.host.saving) return;
    // Let an earlier idle write of this lap land before reading it back.
    this.writes.schedule('title:' + record.id, async (cancelled) => {
      if (!this.host.saving) return;
      const value = await this.records.read(record.id, false);
      if (!value || cancelled()) return;
      if (title) value.title = title;
      else delete value.title;
      await this.records.write(value, cancelled);
    });
  }

  writeMany(records: LapRecord[], done: () => void): void {
    if (!this.persistent || !this.host.saving || !records.length) {
      done();
      return;
    }
    void (async () => {
      try {
        for (const record of records) await this.records.write(record);
      } catch (_) { /* Restore keeps what did not reach storage in memory. */ }
      done();
    })();
  }

  clearStorage(): void {
    if (!this.persistent) return;
    this.writes.clear();
    void this.records.clear();
    this.oldExtension?.clearAll();
    this.bestRecordsCompat.clear();
  }
}
