// Owns saved delta references: in-memory hot laps, hydrated storage-only laps,
// extension/page persistence, target selection and list maintenance. Storage
// mechanics live in DeltaRepository, ranking in DeltaRanking and backup in DeltaBackup.
import { DeltaRepository, type DeltaRepositoryHost } from './DeltaRepository';
import { DeltaRanking } from './DeltaRanking';
import { DeltaBackup } from './DeltaBackup';
import type { DeltaLapSource, DeltaListItem, DeltaRouteQuery, DeltaTarget } from './DeltaTypes';

export type { DeltaTarget, DeltaListItem };

const SHORT_LAP_RATIO = 0.85;
const LOCAL_LAPS = 10;

export class DeltaLapStore implements DeltaRepositoryHost {
  refs: LapRecord[] = [];
  saving = true;
  target: DeltaTarget = { mode: 'best', pick: '' };
  onReferenceInvalidated?: (record: LapRecord | null, force?: boolean) => void;
  readonly ranking = new DeltaRanking();
  readonly repository: DeltaRepository;
  private readonly backupStore: DeltaBackup;
  private idSequence = 0;

  constructor() {
    this.repository = new DeltaRepository(this);
    this.backupStore = new DeltaBackup(this);
    if (this.saving) this.load();
  }

  get extension() {
    return this.repository.extension;
  }

  newId(): string {
    return Date.now().toString(36) + (this.idSequence++).toString(36);
  }

  hot(record: LapRecord): boolean {
    return this.ranking.hot(record);
  }

  estimate(record: LapRecord): number {
    return this.ranking.estimate(record);
  }

  lenOf(record: LapRecord): number {
    return this.ranking.lenOf(record);
  }

  sizeOf(record: LapRecord): number {
    return this.ranking.sizeOf(record);
  }

  sameKind(a: LapRecord, b: LapRecord): boolean {
    return this.ranking.sameKind(a, b);
  }

  sameRoute(record: LapRecord, source: unknown): boolean {
    return this.ranking.sameRoute(record, source as DeltaRouteQuery);
  }

  startsHere(record: LapRecord, source: { x0: number; y0: number }): boolean {
    return this.ranking.startsHere(record, source);
  }

  private routeKeyOf(source: DeltaRouteQuery): string {
    return this.ranking.routeKeyOf(source);
  }

  /** Same race group: the canonical key when both have it, the localized name for older laps. */
  private sameRaceIdentity(a: LapRecord, b: LapRecord): boolean {
    const keyA = this.routeKeyOf(a);
    const keyB = this.routeKeyOf(b);
    return keyA && keyB ? keyA === keyB : a.race === b.race;
  }

  put(record: LapRecord): void {
    this.repository.put(record);
  }

  drop(ids: string[], always = false): void {
    this.repository.drop(ids, always);
  }

  keepLocal(): void {
    this.repository.keepLocal(this.refs);
  }

  cool(record: LapRecord): void {
    this.repository.cool(record);
  }

  warm(record: LapRecord, then?: (record: LapRecord) => void): void {
    this.repository.warm(record, then);
  }

  coolOld(): void {
    this.repository.coolOld();
  }

  readStoredPoints(records: LapRecord[], then: (points: DeltaPoint[][]) => void): void {
    this.repository.readStoredPoints(records, then);
  }

  load(then?: () => void): void {
    this.repository.load(then);
  }

  makeRecord(source: DeltaLapSource, time: number, kind?: 'lap'): LapRecord {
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
      pts: this.ranking.copyOf(source.pts),
    }, kind ? { kind } : {}, source.rolling === false ? { ss: true } : {},
      this.routeKeyOf(source) ? { rkey: this.routeKeyOf(source) } : {},
      source.invalid ? { inv: true } : {});
    record.bytes = this.estimate(record);
    return record;
  }

  keepBest(source: DeltaLapSource, time: number): boolean | 'replaced' {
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

  keepLap(source: DeltaLapSource, time: number): void {
    if (!source.race || source.pts.length < 30) return;
    const record = this.makeRecord(source, time, 'lap');
    this.refs = [...this.refs, record];
    this.put(record);
    // Only the newest clean lap stays in memory: an unclean one is never raced.
    const sameCarAndRace = this.refs
      .filter((candidate) => candidate.kind === 'lap' && candidate.car === record.car && this.sameRaceIdentity(candidate, record))
      .reverse();
    const newestClean = sameCarAndRace.find((candidate) => !candidate.inv);
    sameCarAndRace.forEach((candidate) => {
      if (candidate !== newestClean) this.cool(candidate);
    });
    if (!this.extension) {
      const mine = this.refs
        .filter((candidate) => candidate.kind === 'lap' && candidate.car === record.car && this.sameRaceIdentity(candidate, record))
        .sort((a, b) => (b.when || 0) - (a.when || 0));
      const gone = mine.slice(LOCAL_LAPS).filter((candidate) => candidate.id !== this.target.pick && !candidate.title);
      this.refs = this.refs.filter((candidate) => !gone.includes(candidate));
    }
    this.keepLocal();
  }

  typical(record: DeltaRouteQuery): number {
    return this.ranking.typical(this.refs, record);
  }

  findBestFor(car: string, race: string | undefined, standing: boolean, runId?: string, routeKey?: string): LapRecord | undefined {
    return this.ranking.findBestFor(this.refs, car, race, standing, runId, routeKey);
  }

  findBestForRun(run: { car: string; race: string | null; rolling: boolean }): LapRecord | undefined {
    return this.ranking.findBestForRun(this.refs, run);
  }

  findLapForRecord(record: LapRecord): LapRecord | null {
    return this.ranking.findLapForRecord(this.refs, record);
  }

  dropBest(record: LapRecord): void {
    this.refs = this.refs.filter((candidate) => candidate !== record);
    this.drop([record.id], true);
    this.onReferenceInvalidated?.(record);
    const next = this.refs
      .filter((candidate) => candidate.kind === 'lap' && !candidate.inv && candidate.car === record.car
        && this.sameRaceIdentity(candidate, record) && !candidate.name && candidate.time !== null && candidate.time > 0
        && this.sameKind(candidate, record))
      .sort((a, b) => (a.time || 0) - (b.time || 0))[0];
    if (!next) return;
    this.warm(next, (lap) => {
      if (!this.refs.includes(lap)
        || this.refs.some((candidate) => candidate.kind !== 'lap' && candidate.car === record.car
          && this.sameRaceIdentity(candidate, record) && !candidate.name && this.sameKind(candidate, record))) return;
      const replacement = Object.assign({}, lap, { id: this.newId() });
      delete replacement.kind;
      delete replacement.warming;
      this.refs = [replacement, ...this.refs];
      this.put(replacement);
      this.keepLocal();
    });
  }

  list(): DeltaListItem[] {
    return this.ranking.list(this.refs);
  }

  get(id: string): { id: string; name: string; named: boolean; car: string; model: string; time: number | null } | null {
    return this.ranking.get(this.refs, id);
  }

  setTarget(mode: string, pick: string): void {
    const allowed: readonly DeltaTarget['mode'][] = ['best', 'newest', 'pick', 'ideal'];
    const nextMode = allowed.find((candidate) => candidate === mode) || 'best';
    this.target = { mode: nextMode, pick: pick || '' };
    this.onReferenceInvalidated?.(null, true);
    const record = this.target.pick && this.refs.find((candidate) => candidate.id === this.target.pick);
    if (record) this.warm(record);
  }

  getTarget(): DeltaTarget {
    return Object.assign({}, this.target);
  }

  setSave(on: boolean): void {
    on = Boolean(on);
    this.repository.saveSaving(on);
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
      this.repository.updateStoredTitle(candidate, candidate.title);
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
    const result = this.ranking.keepFastest(this.refs, count, keepIds);
    this.refs = result.kept;
    result.gone.forEach((record) => this.onReferenceInvalidated?.(record));
    this.drop(result.gone.map((record) => record.id), true);
    this.keepLocal();
    return result.gone.length;
  }

  bytes(): Promise<number> {
    return this.repository.bytes(this.refs, (record) => this.sizeOf(record));
  }

  backup(): Promise<LapRecord[]> {
    return this.backupStore.backup();
  }

  restore(list: unknown[]): Promise<{ added: number; skipped: number; bad: number }> {
    return this.backupStore.restore(list);
  }

  clear(): void {
    this.drop(this.refs.map((record) => record.id));
    this.repository.clearStorage();
    this.refs = [];
    this.keepLocal();
    this.onReferenceInvalidated?.(null, true);
  }
}

