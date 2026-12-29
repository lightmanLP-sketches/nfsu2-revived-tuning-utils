// Fallback recording library for the standalone analyzer when no shared store is
// given (and for saved reports, where storage is blocked and nothing is written).
import type { Run, StoredRun } from '../model';
import { record } from '../parse';
import type { RecordStore } from '@nfsu2/common/storage/RecordStore';
import { INDEXED_DB_NAME, INDEXED_DB_VERSION } from '@nfsu2/common/storage/IndexedDbBackend';

export class IndexedDbRunStore implements RecordStore<StoredRun> {
  private dbp: Promise<IDBDatabase> | null = null;
  private reported = false;

  constructor(
    private readonly off: () => boolean,
    private readonly onError: (message: string) => void,
  ) {}

  // A blocked or disabled database (private mode, a file:// page, a stuck onblocked)
  // used to leave the request pending forever, which hung the boot behind the busy
  // line. Fail within a few seconds instead, and report it once.
  private db(): Promise<IDBDatabase> {
    return (
      this.dbp ||
      (this.dbp = new Promise((ok, no) => {
        const fail = (why: string) => {
          if (!this.reported) {
            this.reported = true;
            this.onError(
              'This browser would not save the recordings, so they will be gone after a reload. Use Save backup on Export & share. (' +
                why +
                ')',
            );
          }
          no(new Error('storage unavailable: ' + why));
        };
        let q: IDBOpenDBRequest;
        try {
          q = indexedDB.open(INDEXED_DB_NAME, INDEXED_DB_VERSION);
        } catch (e) {
          return fail((e && (e as Error).message) || 'open failed');
        }
        const timer = setTimeout(() => fail('timed out'), 4000);
        q.onupgradeneeded = () => {
          const db = q.result;
          if (!db.objectStoreNames.contains('kv')) db.createObjectStore('kv');
          if (!db.objectStoreNames.contains('runs')) db.createObjectStore('runs', { keyPath: 'id' });
        };
        q.onsuccess = () => {
          clearTimeout(timer);
          ok(q.result);
        };
        q.onerror = () => {
          clearTimeout(timer);
          fail((q.error && q.error.message) || 'open error');
        };
        q.onblocked = () => {
          clearTimeout(timer);
          fail('blocked');
        };
      }))
    );
  }

  private async direct<T>(mode: IDBTransactionMode, run: (store: IDBObjectStore) => IDBRequest<T> | void): Promise<T | undefined> {
    if (this.off()) return undefined;
    try {
      const db = await this.db();
      return await new Promise<T | undefined>((resolve, reject) => {
        const transaction = db.transaction('runs', mode);
        const request = run(transaction.objectStore('runs'));
        transaction.oncomplete = () => resolve(request && request.result);
        transaction.onerror = transaction.onabort = () => reject(transaction.error);
      });
    } catch {
      // db() already reported the reason once; a failure here is not fatal, the
      // library just lives in memory for this session.
      return undefined;
    }
  }

  async list(): Promise<StoredRun[]> {
    return (await this.direct<StoredRun[]>('readonly', (store) => store.getAll())) ?? [];
  }

  async save(run: StoredRun): Promise<void> {
    await this.direct('readwrite', (store) => store.put(run));
  }

  saveRun(run: Run): Promise<void> {
    // A live View take has no CSV text; keeping an empty record would lose it on reload.
    if (run.sourceTake && !run.text) return Promise.resolve();
    return this.save(record(run));
  }

  async remove(id: string): Promise<void> {
    await this.direct('readwrite', (store) => store.delete(id));
  }

  async clear(): Promise<void> {
    await this.direct('readwrite', (store) => store.clear());
  }
}
