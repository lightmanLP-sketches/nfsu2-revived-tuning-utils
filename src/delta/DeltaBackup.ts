// Backup export and import for saved delta laps, preserving live records and
// replacing only worse duplicate bests.
import { lapOk } from '@nfsu2/common/records/LapRecordGuard';
import type { DeltaRepository } from './DeltaRepository';

export interface DeltaBackupHost {
  refs: LapRecord[];
  readonly repository: DeltaRepository;
  hot(record: LapRecord): boolean;
  sameRoute(record: LapRecord, source: unknown): boolean;
  sameKind(a: LapRecord, b: LapRecord): boolean;
  lenOf(record: LapRecord): number;
  estimate(record: LapRecord): number;
  coolOld(): void;
  keepLocal(): void;
  drop(ids: string[], always?: boolean): void;
  onReferenceInvalidated?: (record: LapRecord | null, force?: boolean) => void;
}

export class DeltaBackup {
  constructor(private readonly host: DeltaBackupHost) {}

  private plain(record: LapRecord): LapRecord {
    const copy = Object.assign({}, record);
    delete copy.warming;
    delete copy.bytes;
    return copy;
  }

  backup(): Promise<LapRecord[]> {
    return new Promise((resolve) => {
      const inMemory = this.host.refs.filter((record) => record.kind !== 'ideal' && this.host.hot(record));
      this.host.repository.storedRecords((all) => {
        if (!all) {
          resolve(inMemory.map((record) => this.plain(record)));
          return;
        }
        const byId = new Map<string, LapRecord>();
        Object.entries(all).forEach(([key, value]) => {
          if (key.startsWith('b:') && lapOk(value)) byId.set((value as LapRecord).id, value as LapRecord);
        });
        inMemory.forEach((record) => byId.set(record.id, record));
        resolve([...byId.values()].map((record) => this.plain(record)));
      });
    });
  }

  restore(list: unknown[]): Promise<{ added: number; skipped: number; bad: number }> {
    return new Promise((resolve) => {
      const host = this.host;
      const have = new Set(host.refs.map((record) => record.id));
      const take: LapRecord[] = [];
      const gone: string[] = [];
      let skipped = 0;
      let bad = 0;
      (Array.isArray(list) ? list : []).slice(0, 50000).forEach((candidate) => {
        if (!lapOk(candidate) || candidate.kind === 'ideal') {
          bad++;
          return;
        }
        const incoming = candidate as LapRecord;
        if (have.has(incoming.id)) {
          skipped++;
          return;
        }
        const record: LapRecord = Object.assign({}, incoming);
        delete record.warming;
        if (record.kind !== 'lap' && !record.name) {
          const mine = host.refs.find((existing) => existing.kind !== 'lap' && !existing.name
            && host.sameRoute(existing, record) && host.sameKind(existing, record));
          if (mine && !(record.time !== null && (mine.time === null || record.time < mine.time))) {
            skipped++;
            return;
          }
          if (mine) {
            host.refs = host.refs.filter((existing) => existing !== mine);
            gone.push(mine.id);
          }
        }
        host.lenOf(record);
        record.bytes = host.estimate(record);
        take.push(record);
        have.add(record.id);
      });
      host.refs = host.refs.concat(take);
      if (gone.length) host.drop(gone, true);
      const done = (): void => {
        host.coolOld();
        host.keepLocal();
        host.onReferenceInvalidated?.(null, true);
        resolve({ added: take.length, skipped, bad });
      };
      host.repository.writeMany(take, done);
    });
  }
}
