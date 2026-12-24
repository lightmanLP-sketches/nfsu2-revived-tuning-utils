// Owns saved delta references: in-memory hot laps, hydrated storage-only laps,
// extension/page persistence, target selection and list maintenance.
import { settingsStorage } from '../common/storage/SettingsStorage';
import { lapOk } from '../blackbox/recorder/LapRecordGuard';
import { distance } from './DeltaGeometry';
import { lapLabel, routeLabel } from './DeltaGeometry';

const LEGACY_KEY = 'nfsu2-blackbox-best';
const SAVE_KEY = 'nfsu2-blackbox-delta-save';
const MIN_LAP = 400;
const SHORT_LAP_RATIO = 0.85;
const LOCAL_LAPS = 10;

export interface DeltaTarget {
  mode: 'best' | 'newest' | 'pick' | 'ideal';
  pick: string;
}

export interface DeltaListItem {
  id: string;
  name: string;
  route: string;
  race: string | null;
  lap: boolean;
  named: boolean;
  title: string;
  run: string;
  ss: boolean;
  /** not a clean lap, as the game reported it */
  inv: boolean;
  car: string;
  model: string;
  time: number | null;
  when: number | null;
  bytes: number;
}

export class DeltaLapStore {
  refs: LapRecord[] = [];
  readonly extension: any | null;
  saving = true;
  target: DeltaTarget = { mode: 'best', pick: '' };
  onReferenceInvalidated?: (record: LapRecord | null, force?: boolean) => void;
  private legacy: LapRecord[] = [];
  private idSequence = 0;
  private readonly pointCopies = new WeakMap<object, { count: number; pts: DeltaPoint[] }>();
  private readonly sizeCache = new WeakMap<object, number>();

  constructor() {
    this.extension = typeof chrome !== 'undefined' && chrome.storage && chrome.storage.local
      ? chrome.storage.local
      : null;
    try { this.saving = settingsStorage.getItem(SAVE_KEY) !== '0'; } catch (_) { this.saving = true; }
    try {
      const stored = JSON.parse(settingsStorage.getItem(LEGACY_KEY)!);
      this.legacy = Array.isArray(stored) ? stored.filter((record) => lapOk(record)) : [];
    } catch (_) {
      this.legacy = [];
    }
    if (this.saving) this.load();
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

  newId(): string {
    return Date.now().toString(36) + (this.idSequence++).toString(36);
  }

  hot(record: LapRecord): boolean {
    return Array.isArray(record.pts) && record.pts.length > 0;
  }

  estimate(record: LapRecord): number {
    return (this.hot(record) ? record.pts.length * 30 : 0) + 260;
  }

  lenOf(record: LapRecord): number {
    if (typeof record.len === 'number') return record.len;
    const points = record.pts || [];
    let total = 0;
    for (let index = 1; index < points.length; index++) {
      total += distance(points[index][0], points[index][1], points[index - 1][0], points[index - 1][1]);
    }
    record.len = Math.round(total);
    return record.len;
  }

  sizeOf(record: LapRecord): number {
    if (record.bytes) return record.bytes;
    let size = this.sizeCache.get(record);
    if (size === undefined) {
      size = this.estimate(record);
      this.sizeCache.set(record, size);
    }
    return size;
  }

  sameKind(a: LapRecord, b: LapRecord): boolean {
    return Boolean(a.ss) === Boolean(b.ss);
  }

  sameRoute(record: LapRecord, source: any): boolean {
    return !record.name && record.car === source.car && (source.race || record.race
      ? record.race === source.race && (!record.rk || !source.rk || record.rk === source.rk)
        && (!record.rkey || !this.routeKeyOf(source) || record.rkey === this.routeKeyOf(source))
      : distance(record.x0, record.y0, source.x0, source.y0) < 40
        && (!source.dir || record.dir[0] * source.dir[0] + record.dir[1] * source.dir[1] > 0.3));
  }

  /** The game's route key of a stored lap or of the lap being driven. */
  private routeKeyOf(source: { rkey?: unknown; routeKey?: unknown }): string {
    const key = source.rkey ?? source.routeKey;
    return typeof key === 'string' ? key : '';
  }

  startsHere(record: LapRecord, source: any): boolean {
    const points = record.pts || [];
    const count = Math.max(2, Math.ceil(points.length * 0.15));
    for (let index = 0; index < count && index < points.length; index++) {
      if (distance(points[index][0], points[index][1], source.x0, source.y0) < 120) return true;
    }
    return false;
  }

  private put(record: LapRecord): void {
    const extension = this.extension;
    if (!extension || !this.saving || !this.hot(record)) return;
    const points = record.pts;
    this.idle(() => {
      if (!this.saving || !this.refs.includes(record)) return;
      try {
        extension.set({ ['b:' + record.id]: Object.assign({}, record, { pts: points }) });
      } catch (_) { /* Extension reloaded: keep for this page. */ }
    });
  }

  private drop(ids: string[], always = false): void {
    if (!this.extension || !ids.length || (!this.saving && !always)) return;
    try { this.extension.remove(ids.map((id) => 'b:' + id)); } catch (_) { /* As above. */ }
  }

  private keepLocal(): void {
    if (this.extension || !this.saving) return;
    try { settingsStorage.setItem(LEGACY_KEY, JSON.stringify(this.refs)); } catch (_) { /* Session only. */ }
  }

  cool(record: LapRecord): void {
    if (!this.extension || !this.saving || record.kind !== 'lap' || !this.hot(record) || record.id === this.target.pick) return;
    this.lenOf(record);
    record.bytes = record.bytes || this.estimate(record);
    record.pts = null;
  }

  warm(record: LapRecord, then?: (record: LapRecord) => void): void {
    if (this.hot(record)) {
      then?.(record);
      return;
    }
    if (!this.extension || record.warming) return;
    record.warming = true;
    try {
      this.extension.get('b:' + record.id, (result: any) => {
        record.warming = false;
        const value = result && result['b:' + record.id];
        if (value && lapOk(value)) {
          record.pts = value.pts;
          then?.(record);
        }
      });
    } catch (_) {
      record.warming = false;
    }
  }

  coolOld(): void {
    const newest = new Map<string, LapRecord>();
    this.refs.forEach((record) => {
      if (record.kind !== 'lap' || record.inv) return;
      const key = record.car + '\u0001' + record.race;
      const current = newest.get(key);
      if (!current || (record.when || 0) > (current.when || 0)) newest.set(key, record);
    });
    const keep = new Set(newest.values());
    this.refs.forEach((record) => {
      if (record.kind === 'lap' && !keep.has(record)) this.cool(record);
    });
  }

  readStoredPoints(records: LapRecord[], then: (points: DeltaPoint[][]) => void): void {
    if (!this.extension) {
      then([]);
      return;
    }
    try {
      this.extension.get(records.map((record) => 'b:' + record.id), (result: any) => {
        const points = records
          .map((record) => result && result['b:' + record.id])
          .filter((value) => value && lapOk(value))
          .map((value) => value.pts);
        then(points);
      });
    } catch (_) {
      then([]);
    }
  }

  load(then?: () => void): void {
    if (this.extension) {
      try {
        this.extension.get(null, (all: any) => {
          const stored = Object.entries(all || {})
            .filter(([key, value]) => key.startsWith('b:') && lapOk(value))
            .map(([, value]) => value as LapRecord);
          const moved = this.legacy.map((record) => Object.assign({}, record, { id: this.newId() }));
          const fromPage = new Set(moved);
          const have = new Set(this.refs.map((record) => record.id));
          this.refs = [
            ...this.refs,
            ...stored.filter((record) => !have.has(record.id)).sort((a, b) => (b.when || 0) - (a.when || 0)),
            ...moved,
          ];
          const kept: LapRecord[] = [];
          const gone: string[] = [];
          for (const record of this.refs) {
            const twin = record.kind === 'lap' ? null : kept.find((candidate) => candidate.kind !== 'lap'
              && (record.name || candidate.name
                ? record.name && candidate.name && record.name.toLowerCase() === candidate.name.toLowerCase()
                : this.sameRoute(candidate, record) && this.sameKind(candidate, record)));
            if (!twin) {
              kept.push(record);
              continue;
            }
            if (fromPage.has(record)) {
              moved.splice(moved.indexOf(record), 1);
              continue;
            }
            if (record.time !== null && (twin.time === null || record.time < twin.time)) {
              kept[kept.indexOf(twin)] = record;
              gone.push(twin.id);
            } else {
              gone.push(record.id);
            }
          }
          this.refs = kept;
          this.drop(gone);
          moved.forEach((record) => this.put(record));
          this.refs.forEach((record) => {
            this.lenOf(record);
            record.bytes = record.bytes || this.estimate(record);
          });
          this.coolOld();
          if (this.legacy.length) {
            this.legacy = [];
            try { settingsStorage.removeItem(LEGACY_KEY); } catch (_) { /* Fine. */ }
          }
          then?.();
        });
      } catch (_) {
        this.refs = this.refs.concat(this.legacy.map((record) => Object.assign({}, record, { id: this.newId() })));
        this.legacy = [];
      }
    } else {
      this.refs = this.refs.concat(this.legacy);
      this.legacy = [];
    }
  }

  private copyOf(points: DeltaPoint[]): DeltaPoint[] {
    const cached = this.pointCopies.get(points);
    if (cached && cached.count === points.length) return cached.pts;
    const result = points.map((point) => point.slice());
    this.pointCopies.set(points, { count: points.length, pts: result });
    return result;
  }

  makeRecord(source: any, time: number, kind?: 'lap'): LapRecord {
    const record: LapRecord = Object.assign({
      id: this.newId(),
      when: Date.now(),
      car: source.car,
      model: source.model || '',
      race: source.race,
      rk: source.rk || '',
      run: source.uid,
      x0: source.x0,
      y0: source.y0,
      dir: (source.dir || [1, 0]).slice(),
      time,
      len: Math.round(source.len),
      pts: this.copyOf(source.pts),
    }, kind ? { kind } : {}, source.rolling === false ? { ss: true } : {},
      this.routeKeyOf(source) ? { rkey: this.routeKeyOf(source) } : {},
      source.invalid ? { inv: true } : {});
    record.bytes = this.estimate(record);
    return record;
  }

  keepBest(source: any, time: number): boolean | 'replaced' {
    if (!source || source.pts.length < 30) return false;
    const record = this.makeRecord(source, time);
    const same = (candidate: LapRecord): boolean =>
      candidate.kind !== 'lap' && this.sameRoute(candidate, record) && this.sameKind(candidate, record);
    const previous = this.refs.find(same);
    const shortOld = previous && this.lenOf(previous) < this.lenOf(record) * SHORT_LAP_RATIO;
    if (previous && !shortOld && previous.time !== null && previous.time <= time) return false;
    const gone = this.refs.filter(same).map((record) => record.id);
    this.refs = [record, ...this.refs.filter((candidate) => !same(candidate))];
    this.drop(gone);
    this.put(record);
    this.keepLocal();
    return shortOld ? 'replaced' : true;
  }

  keepLap(source: any, time: number): void {
    if (!source.race || source.pts.length < 30) return;
    const record = this.makeRecord(source, time, 'lap');
    this.refs = [...this.refs, record];
    this.put(record);
    // Only the newest clean lap stays in memory: an unclean one is never raced.
    const sameCarAndRace = this.refs
      .filter((candidate) => candidate.kind === 'lap' && candidate.car === record.car && candidate.race === record.race)
      .reverse();
    const newestClean = sameCarAndRace.find((candidate) => !candidate.inv);
    sameCarAndRace.forEach((candidate) => {
      if (candidate !== newestClean) this.cool(candidate);
    });
    if (!this.extension) {
      const mine = this.refs
        .filter((candidate) => candidate.kind === 'lap' && candidate.car === record.car && candidate.race === record.race)
        .sort((a, b) => (b.when || 0) - (a.when || 0));
      const gone = mine.slice(LOCAL_LAPS).filter((candidate) => candidate.id !== this.target.pick && !candidate.title);
      this.refs = this.refs.filter((candidate) => !gone.includes(candidate));
    }
    this.keepLocal();
  }

  typical(record: any): number {
    const lengths = this.refs
      .filter((candidate) => this.sameRoute(candidate, record))
      .map((candidate) => this.lenOf(candidate))
      .filter((length) => length > MIN_LAP / 2)
      .sort((a, b) => a - b);
    return lengths.length ? lengths[Math.floor(lengths.length / 2)] : 0;
  }

  findBestFor(car: string, race: string | undefined, standing: boolean, runId?: string): LapRecord | undefined {
    return this.refs.find((record) => record.kind !== 'lap'
      && record.car === car && record.race === race && !record.name
      && (runId !== undefined ? record.run === runId : Boolean(record.ss) === standing));
  }

  findBestForRun(run: any): LapRecord | undefined {
    return this.refs.find((record) => record.kind !== 'lap'
      && record.car === run.car && record.race === run.race && !record.name
      && Boolean(record.ss) === (run.rolling === false));
  }

  findLapForRecord(record: LapRecord): LapRecord | null {
    return this.refs.find((candidate) => candidate.kind === 'lap'
      && ((record.run && candidate.run === record.run)
        || (!record.run && candidate.time === record.time && Math.abs((candidate.when || 0) - (record.when || 0)) < 5000))) || null;
  }

  dropBest(record: LapRecord): void {
    this.refs = this.refs.filter((candidate) => candidate !== record);
    this.drop([record.id], true);
    this.onReferenceInvalidated?.(record);
    const next = this.refs
      .filter((candidate) => candidate.kind === 'lap' && !candidate.inv && candidate.car === record.car
        && candidate.race === record.race && !candidate.name && candidate.time !== null && candidate.time > 0
        && this.sameKind(candidate, record))
      .sort((a, b) => (a.time || 0) - (b.time || 0))[0];
    if (!next) return;
    this.warm(next, (lap) => {
      if (!this.refs.includes(lap)
        || this.refs.some((candidate) => candidate.kind !== 'lap' && candidate.car === record.car
          && candidate.race === record.race && !candidate.name && this.sameKind(candidate, record))) return;
      const replacement = Object.assign({}, lap, { id: this.newId() });
      delete replacement.kind;
      delete replacement.warming;
      this.refs = [replacement, ...this.refs];
      this.put(replacement);
      this.keepLocal();
    });
  }

  list(): DeltaListItem[] {
    return this.refs.map((record) => ({
      id: record.id,
      name: lapLabel(record),
      route: routeLabel(record),
      race: record.race || null,
      lap: record.kind === 'lap',
      named: Boolean(record.name),
      title: record.title || '',
      run: record.run || '',
      ss: Boolean(record.ss),
      inv: Boolean(record.inv),
      car: record.car,
      model: record.model || '',
      time: record.time,
      when: record.when || null,
      bytes: this.sizeOf(record),
    }));
  }

  get(id: string): { id: string; name: string; named: boolean; car: string; model: string; time: number | null } | null {
    const record = this.refs.find((candidate) => candidate.id === id);
    return record ? {
      id: record.id,
      name: lapLabel(record),
      named: Boolean(record.name),
      car: record.car,
      model: record.model || '',
      time: record.time,
    } : null;
  }

  setTarget(mode: string, pick: string): void {
    const allowed = ['best', 'newest', 'pick', 'ideal'];
    this.target = { mode: (allowed.includes(mode) ? mode : 'best') as DeltaTarget['mode'], pick: pick || '' };
    this.onReferenceInvalidated?.(null, true);
    const record = this.target.pick && this.refs.find((candidate) => candidate.id === this.target.pick);
    if (record) this.warm(record);
  }

  getTarget(): DeltaTarget {
    return Object.assign({}, this.target);
  }

  setSave(on: boolean): void {
    on = Boolean(on);
    try { settingsStorage.setItem(SAVE_KEY, on ? '1' : '0'); } catch (_) { /* Fine. */ }
    if (on === this.saving) return;
    this.saving = on;
    if (on) this.load(() => {
      this.refs.forEach((record) => this.put(record));
      this.keepLocal();
    });
  }

  remove(id: string): boolean {
    const record = this.refs.find((candidate) => candidate.id === id);
    if (!record) return false;
    if (record.kind !== 'lap') {
      if (record.name) {
        this.refs = this.refs.filter((candidate) => candidate !== record);
        this.onReferenceInvalidated?.(record);
        this.drop([id], true);
      } else {
        this.dropBest(record);
      }
      this.keepLocal();
      return true;
    }
    this.refs = this.refs.filter((candidate) => candidate !== record);
    this.onReferenceInvalidated?.(record);
    this.drop([id], true);
    if (record.kind === 'lap' && record.run) {
      const twin = this.refs.find((candidate) => candidate.kind !== 'lap' && candidate.run === record.run);
      if (twin) this.dropBest(twin);
    }
    this.keepLocal();
    return true;
  }

  forget(id: string): boolean {
    const before = this.refs.length;
    const record = this.refs.find((candidate) => candidate.id === id) || null;
    this.refs = this.refs.filter((candidate) => candidate.id !== id);
    this.onReferenceInvalidated?.(record);
    this.drop([id], true);
    this.keepLocal();
    return this.refs.length < before;
  }

  rename(id: string, title: string): boolean {
    const record = this.refs.find((candidate) => candidate.id === id);
    if (!record) return false;
    record.title = String(title || '').replace(/[<>&"]/g, '').trim().slice(0, 40);
    if (!record.title) delete record.title;
    const twins = record.run ? this.refs.filter((candidate) => candidate.run === record.run && candidate !== record) : [];
    twins.forEach((candidate) => {
      if (record.title) candidate.title = record.title;
      else delete candidate.title;
    });
    [record, ...twins].forEach((candidate) => {
      if (this.hot(candidate)) {
        this.put(candidate);
        return;
      }
      if (!this.extension || !this.saving) return;
      try {
        this.extension.get('b:' + candidate.id, (result: any) => {
          const value = result && result['b:' + candidate.id];
          if (!value) return;
          if (candidate.title) value.title = candidate.title;
          else delete value.title;
          this.extension.set({ ['b:' + candidate.id]: value });
        });
      } catch (_) { /* Fine. */ }
    });
    this.keepLocal();
    return true;
  }

  removeRun(runId: string): boolean {
    const mine = this.refs.filter((candidate) => candidate.run === runId);
    if (!mine.length) return false;
    mine.filter((candidate) => candidate.kind === 'lap').forEach((candidate) => {
      this.refs = this.refs.filter((other) => other !== candidate);
      this.onReferenceInvalidated?.(candidate);
      this.drop([candidate.id], true);
    });
    mine.filter((candidate) => candidate.kind !== 'lap').forEach((candidate) => this.dropBest(candidate));
    this.keepLocal();
    return true;
  }

  keepFastest(count: number, keepIds?: string[]): number {
    const groups = new Map<string, LapRecord[]>();
    this.refs.filter((record) => record.kind === 'lap').forEach((record) => {
      const key = record.car + '\u0001' + record.race;
      if (!groups.has(key)) groups.set(key, []);
      groups.get(key)!.push(record);
    });
    const safe = new Set(keepIds || []);
    const gone: LapRecord[] = [];
    // Unclean laps go last: they never push a clean one out of the kept ten.
    groups.forEach((group) => group.sort((a, b) => Number(Boolean(a.inv)) - Number(Boolean(b.inv))
      || (a.time || 0) - (b.time || 0)).slice(count).forEach((record) => {
      if (!safe.has(record.id) && !record.title) gone.push(record);
    }));
    this.refs = this.refs.filter((record) => !gone.includes(record));
    gone.forEach((record) => this.onReferenceInvalidated?.(record));
    this.drop(gone.map((record) => record.id), true);
    this.keepLocal();
    return gone.length;
  }

  bytes(): Promise<number> {
    return new Promise((resolve) => {
      if (!this.extension || !this.extension.getBytesInUse) {
        resolve(this.refs.reduce((total, record) => total + this.sizeOf(record), 0));
        return;
      }
      try {
        this.extension.getBytesInUse(this.refs.map((record) => 'b:' + record.id), (value: number) => resolve(value || 0));
      } catch (_) {
        resolve(this.refs.reduce((total, record) => total + this.sizeOf(record), 0));
      }
    });
  }

  backup(): Promise<LapRecord[]> {
    return new Promise((resolve) => {
      const inMemory = this.refs.filter((record) => record.kind !== 'ideal' && this.hot(record));
      const plain = (record: LapRecord): LapRecord => {
        const copy = Object.assign({}, record);
        delete copy.warming;
        delete copy.bytes;
        return copy;
      };
      if (!this.extension) {
        resolve(inMemory.map(plain));
        return;
      }
      try {
        this.extension.get(null, (all: any) => {
          const byId = new Map<string, LapRecord>();
          Object.entries(all || {}).forEach(([key, value]) => {
            if (key.startsWith('b:') && lapOk(value)) byId.set(value.id, value);
          });
          inMemory.forEach((record) => byId.set(record.id, record));
          resolve([...byId.values()].map(plain));
        });
      } catch (_) {
        resolve(inMemory.map(plain));
      }
    });
  }

  restore(list: any[]): Promise<{ added: number; skipped: number; bad: number }> {
    return new Promise((resolve) => {
      const have = new Set(this.refs.map((record) => record.id));
      const take: LapRecord[] = [];
      const gone: string[] = [];
      let skipped = 0;
      let bad = 0;
      (Array.isArray(list) ? list : []).slice(0, 50000).forEach((candidate) => {
        if (!lapOk(candidate) || candidate.kind === 'ideal') {
          bad++;
          return;
        }
        if (have.has(candidate.id)) {
          skipped++;
          return;
        }
        const record: LapRecord = Object.assign({}, candidate);
        delete record.warming;
        if (record.kind !== 'lap' && !record.name) {
          const mine = this.refs.find((existing) => existing.kind !== 'lap' && !existing.name
            && this.sameRoute(existing, record) && this.sameKind(existing, record));
          if (mine && !(record.time !== null && (mine.time === null || record.time < mine.time))) {
            skipped++;
            return;
          }
          if (mine) {
            this.refs = this.refs.filter((existing) => existing !== mine);
            gone.push(mine.id);
          }
        }
        this.lenOf(record);
        record.bytes = this.estimate(record);
        take.push(record);
        have.add(record.id);
      });
      this.refs = this.refs.concat(take);
      if (gone.length) this.drop(gone, true);
      const done = (): void => {
        this.coolOld();
        this.keepLocal();
        this.onReferenceInvalidated?.(null, true);
        resolve({ added: take.length, skipped, bad });
      };
      if (!this.extension || !this.saving || !take.length) {
        done();
        return;
      }
      const batches: LapRecord[][] = [];
      for (let index = 0; index < take.length; index += 200) batches.push(take.slice(index, index + 200));
      const next = (): void => {
        const batch = batches.shift();
        if (!batch) {
          done();
          return;
        }
        try {
          this.extension.set(Object.fromEntries(batch.map((record) => ['b:' + record.id, record])), next);
        } catch (_) {
          done();
        }
      };
      next();
    });
  }

  clear(): void {
    this.drop(this.refs.map((record) => record.id));
    if (this.extension) {
      try {
        this.extension.get(null, (all: any) => {
          const keys = Object.keys(all || {}).filter((key) => key.startsWith('b:'));
          if (keys.length) this.extension.remove(keys);
        });
      } catch (_) { /* Fine. */ }
    }
    this.refs = [];
    this.keepLocal();
    this.onReferenceInvalidated?.(null, true);
  }
}
