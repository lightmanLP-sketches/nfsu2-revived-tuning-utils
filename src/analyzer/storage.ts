// The recording library lives in IndexedDB. Hosts that keep their own copy of a
// take (the extension iframe, the userscript's view, a shared report) turn this
// off with SLPTuningUtils_NFSU2_NO_STORE, so opening a take never rewrites the whole library.
import type { Run } from './model';
import { record } from './parse';

export interface RecordingStorage {
  store<T>(mode: IDBTransactionMode, fn: (store: IDBObjectStore) => IDBRequest<T> | void): Promise<T | undefined>;
  saveRun(run: Run): Promise<unknown>;
}

/** IndexedDB-backed library of recorded takes. */
export class AnalyzerStorage implements RecordingStorage {
  private dbp: Promise<IDBDatabase> | null = null;
  private reported = false;

  constructor(private readonly off: () => boolean, private readonly onError: (message: string) => void) {}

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
              'This browser would not save the recordings, so they will be gone after a reload. Use Save backup on the Export tab. (' +
                why +
                ')',
            );
          }
          no(new Error('storage unavailable: ' + why));
        };
        let q: IDBOpenDBRequest;
        try {
          q = indexedDB.open('blackbox-analyzer', 1);
        } catch (e) {
          return fail((e && (e as Error).message) || 'open failed');
        }
        const timer = setTimeout(() => fail('timed out'), 4000);
        q.onupgradeneeded = () => q.result.createObjectStore('runs', { keyPath: 'id' });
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

  async store<T>(mode: IDBTransactionMode, fn: (s: IDBObjectStore) => IDBRequest<T> | void): Promise<T | undefined> {
    if (this.off()) return;
    try {
      const d = await this.db();
      return await new Promise<T | undefined>((ok, no) => {
        const tx = d.transaction('runs', mode);
        const q = fn(tx.objectStore('runs'));
        tx.oncomplete = () => ok(q && q.result);
        tx.onerror = tx.onabort = () => no(tx.error);
      });
    } catch {
      // db() already reported the reason once; a failure here is not fatal, the
      // library just lives in memory for this session
    }
    return undefined;
  }

  saveRun(run: Run): Promise<unknown> {
    return this.store('readwrite', (s) => s.put(record(run)));
  }
}
