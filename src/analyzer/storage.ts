// The recording library lives in the host's shared storage when there is one
// (the extension's chrome.storage, the userscript recorder's GM storage, or the
// standalone page's IndexedDB kv store); otherwise it falls back to the local
// IndexedDB object store. A report or a sandboxed widget keeps the library off
// with SLPTuningUtils_NFSU2_NO_STORE so viewing a take never rewrites it.
import type { Run, StoredRun } from './model';
import { record } from './parse';
import type { SettingsStorage } from '@nfsu2/common/storage/SettingsStorage';
import { RecordStore, RUN_RECORD_PREFIX, SettingsRecordStore } from '@nfsu2/common/storage/RecordStore';

/** IndexedDB-backed library of recorded takes. */
export class AnalyzerStorage implements RecordStore<StoredRun> {
  private dbp: Promise<IDBDatabase> | null = null;
  private reported = false;
  private readonly sharedStore: SettingsRecordStore<StoredRun> | null;

  constructor(
    private readonly off: () => boolean,
    private readonly onError: (message: string) => void,
    shared: SettingsStorage | null = null,
  ) {
    this.sharedStore = shared ? new SettingsRecordStore<StoredRun>(shared, RUN_RECORD_PREFIX) : null;
  }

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
    if (this.sharedStore) return this.sharedStore.list();
    return (await this.direct<StoredRun[]>('readonly', (store) => store.getAll())) ?? [];
  }

  async save(run: StoredRun): Promise<void> {
    if (this.sharedStore) return this.sharedStore.save(run);
    await this.direct('readwrite', (store) => store.put(run));
  }

  saveRun(run: Run): Promise<void> {
    // A live View take has no CSV text; keeping an empty record would lose it on reload.
    if (run.sourceTake && !run.text) return Promise.resolve();
    return this.save(record(run));
  }

  async remove(id: string): Promise<void> {
    if (this.sharedStore) return this.sharedStore.remove(id);
    await this.direct('readwrite', (store) => store.delete(id));
  }

  async clear(): Promise<void> {
    if (this.sharedStore) return this.sharedStore.clear();
    await this.direct('readwrite', (store) => store.clear());
  }
}
