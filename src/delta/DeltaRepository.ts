// Persistence boundary for delta laps: extension storage, legacy local fallback,
// hot/cold point handling and idle writes. Ranking rules stay in DeltaRanking.
import { settingsStorage } from '../common/storage/SettingsStorage';
import { lapOk } from '../blackbox/recorder/LapRecordGuard';
import { DELTA_SAVE_KEY, BEST_KEY } from '../common/storage/keys';
import type { DeltaStorageArea, DeltaTarget } from './DeltaTypes';

const LEGACY_KEY = BEST_KEY;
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
  readonly extension: DeltaStorageArea | null;
  private legacy: LapRecord[] = [];

  constructor(private readonly host: DeltaRepositoryHost) {
    this.extension = typeof chrome !== 'undefined' && chrome.storage && chrome.storage.local
      ? chrome.storage.local as DeltaStorageArea
      : null;
    try { host.saving = settingsStorage.getItem(SAVE_KEY) !== '0'; } catch (_) { host.saving = true; }
    try {
      const stored: unknown = JSON.parse(settingsStorage.getItem(LEGACY_KEY)!);
      this.legacy = Array.isArray(stored) ? stored.filter((record) => lapOk(record)) : [];
    } catch (_) {
      this.legacy = [];
    }
  }

  private idle(callback: () => void): void {
    try {
      if (typeof requestIdleCallback === 'function') {
        requestIdleCallback(callback, { timeout: 2000 });
        return;
      }
    } catch (_) { /* Fall through to timeout. */ }
    setTimeout(callback, 0);
  }

  put(record: LapRecord): void {
    const extension = this.extension;
    if (!extension || !this.host.saving || !this.host.hot(record)) return;
    const points = record.pts;
    this.idle(() => {
      if (!this.host.saving || !this.host.refs.includes(record)) return;
      try {
        extension.set({ ['b:' + record.id]: Object.assign({}, record, { pts: points }) });
      } catch (_) { /* Extension reloaded: keep for this page. */ }
    });
  }

  drop(ids: string[], always = false): void {
    if (!this.extension || !ids.length || (!this.host.saving && !always)) return;
    try { this.extension.remove(ids.map((id) => 'b:' + id)); } catch (_) { /* As above. */ }
  }

  keepLocal(refs: LapRecord[]): void {
    if (this.extension || !this.host.saving) return;
    try { settingsStorage.setItem(LEGACY_KEY, JSON.stringify(refs)); } catch (_) { /* Session only. */ }
  }

  cool(record: LapRecord): void {
    if (!this.extension || !this.host.saving || record.kind !== 'lap' || !this.host.hot(record) || record.id === this.host.target.pick) return;
    this.host.lenOf(record);
    record.bytes = record.bytes || this.host.estimate(record);
    record.pts = null;
  }

  warm(record: LapRecord, then?: (record: LapRecord) => void): void {
    if (this.host.hot(record)) {
      then?.(record);
      return;
    }
    if (!this.extension || record.warming) return;
    record.warming = true;
    try {
      this.extension.get('b:' + record.id, (result: Record<string, unknown>) => {
        record.warming = false;
        const value = result && result['b:' + record.id];
        if (value && lapOk(value)) {
          record.pts = (value as LapRecord).pts;
          then?.(record);
        }
      });
    } catch (_) {
      record.warming = false;
    }
  }

  coolOld(): void {
    const newest = new Map<string, LapRecord>();
    this.host.refs.forEach((record) => {
      if (record.kind !== 'lap' || record.inv) return;
      const key = record.car + '\u0001' + record.race;
      const current = newest.get(key);
      if (!current || (record.when || 0) > (current.when || 0)) newest.set(key, record);
    });
    const keep = new Set(newest.values());
    this.host.refs.forEach((record) => {
      if (record.kind === 'lap' && !keep.has(record)) this.cool(record);
    });
  }

  readStoredPoints(records: LapRecord[], then: (points: DeltaPoint[][]) => void): void {
    if (!this.extension) {
      then([]);
      return;
    }
    try {
      this.extension.get(records.map((record) => 'b:' + record.id), (result: Record<string, unknown>) => {
        const points = records
          .map((record) => result && result['b:' + record.id])
          .filter((value) => value && lapOk(value))
          .map((value) => (value as LapRecord).pts as DeltaPoint[]);
        then(points);
      });
    } catch (_) {
      then([]);
    }
  }

  load(then?: () => void): void {
    if (this.extension) {
      try {
        this.extension.get(null, (all: Record<string, unknown>) => {
          const stored = Object.entries(all || {})
            .filter(([key, value]) => key.startsWith('b:') && lapOk(value))
            .map(([, value]) => value as LapRecord);
          const moved = this.legacy.map((record) => Object.assign({}, record, { id: this.host.newId() }));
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
          this.drop(gone);
          moved.forEach((record) => this.put(record));
          this.host.refs.forEach((record) => {
            this.host.lenOf(record);
            record.bytes = record.bytes || this.host.estimate(record);
          });
          this.coolOld();
          if (this.legacy.length) {
            this.legacy = [];
            try { settingsStorage.removeItem(LEGACY_KEY); } catch (_) { /* Fine. */ }
          }
          then?.();
        });
      } catch (_) {
        this.host.refs = this.host.refs.concat(this.legacy.map((record) => Object.assign({}, record, { id: this.host.newId() })));
        this.legacy = [];
      }
    } else {
      this.host.refs = this.host.refs.concat(this.legacy);
      this.legacy = [];
    }
  }

  saveSaving(on: boolean): void {
    try { settingsStorage.setItem(SAVE_KEY, on ? '1' : '0'); } catch (_) { /* Fine. */ }
  }

  bytes(refs: LapRecord[], sizeOf: (record: LapRecord) => number): Promise<number> {
    return new Promise((resolve) => {
      if (!this.extension || !this.extension.getBytesInUse) {
        resolve(refs.reduce((total, record) => total + sizeOf(record), 0));
        return;
      }
      try {
        this.extension.getBytesInUse(refs.map((record) => 'b:' + record.id), (value: number) => resolve(value || 0));
      } catch (_) {
        resolve(refs.reduce((total, record) => total + sizeOf(record), 0));
      }
    });
  }

  storedRecords(callback: (records: Record<string, unknown> | null) => void): void {
    if (!this.extension) {
      callback(null);
      return;
    }
    try {
      this.extension.get(null, (all: Record<string, unknown>) => callback(all || {}));
    } catch (_) {
      callback(null);
    }
  }

  updateStoredTitle(record: LapRecord, title: string | undefined): void {
    if (!this.extension || !this.host.saving) return;
    try {
      this.extension.get('b:' + record.id, (result: Record<string, unknown>) => {
        const value = result && result['b:' + record.id] as LapRecord | undefined;
        if (!value) return;
        if (title) value.title = title;
        else delete value.title;
        this.extension!.set({ ['b:' + record.id]: value });
      });
    } catch (_) { /* Fine. */ }
  }

  writeMany(records: LapRecord[], done: () => void): void {
    if (!this.extension || !this.host.saving || !records.length) {
      done();
      return;
    }
    const batches: LapRecord[][] = [];
    for (let index = 0; index < records.length; index += 200) batches.push(records.slice(index, index + 200));
    const next = (): void => {
      const batch = batches.shift();
      if (!batch) {
        done();
        return;
      }
      try {
        this.extension!.set(Object.fromEntries(batch.map((record) => ['b:' + record.id, record])), next);
      } catch (_) {
        done();
      }
    };
    next();
  }

  clearStorage(): void {
    if (!this.extension) return;
    try {
      this.extension.get(null, (all: Record<string, unknown>) => {
        const keys = Object.keys(all || {}).filter((key) => key.startsWith('b:'));
        if (keys.length) this.extension!.remove(keys);
      });
    } catch (_) { /* Fine. */ }
  }
}
