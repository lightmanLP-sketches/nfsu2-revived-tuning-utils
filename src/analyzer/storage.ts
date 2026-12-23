// The recording library lives in the host's shared storage when there is one
// (the extension's chrome.storage, the userscript recorder's GM storage, or the
// standalone page's IndexedDB kv store); otherwise it falls back to the local
// IndexedDB object store. A report or a sandboxed widget keeps the library off
// with SLPTuningUtils_NFSU2_NO_STORE so viewing a take never rewrites it.
import type { Run } from './model';
import { record } from './parse';
import type { SettingsStorage } from '../common/storage/SettingsStorage';

interface RequestBox<T> {
  result?: T;
}

export interface RecordingStorage {
  store<T>(mode: IDBTransactionMode, fn: (store: IDBObjectStore) => IDBRequest<T> | void): Promise<T | undefined>;
  saveRun(run: Run): Promise<unknown>;
}

/** IndexedDB-backed library of recorded takes. */
export class AnalyzerStorage implements RecordingStorage {
  private dbp: Promise<IDBDatabase> | null = null;
  private reported = false;

  constructor(
    private readonly off: () => boolean,
    private readonly onError: (message: string) => void,
    private readonly shared: SettingsStorage | null = null,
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

  private readonly sharedPrefix = 'record:run:';

  private async sharedStore<T>(mode: IDBTransactionMode, fn: (s: IDBObjectStore) => IDBRequest<T> | void): Promise<T | undefined> {
    const shared = this.shared;
    if (!shared) return Promise.resolve(undefined);
    const operations: Array<() => Promise<void>> = [];
    let lastRequest: { result?: unknown } | undefined;
    const request = <R>(): RequestBox<R> => {
      const req: RequestBox<R> = {};
      lastRequest = req;
      return req;
    };
    const area = {
      getAll: () => {
        const req = request<unknown[]>();
        operations.push(async () => {
          const stored = await shared.readRecords(this.sharedPrefix);
          const runs: unknown[] = [];
          for (const text of Object.values(stored)) {
            try { runs.push(JSON.parse(text)); } catch { /* damaged record is skipped */ }
          }
          req.result = runs;
        });
        return req as unknown as IDBRequest<unknown[]>;
      },
      put: (value: { id?: unknown }) => {
        const req = request();
        operations.push(async () => {
          if (!value || typeof value.id !== 'string') return;
          await shared.writeRecord(this.sharedPrefix + encodeURIComponent(value.id), JSON.stringify(value));
        });
        return req as unknown as IDBRequest<undefined>;
      },
      delete: (id: unknown) => {
        const req = request();
        operations.push(async () => {
          if (typeof id !== 'string') return;
          await shared.removeRecord(this.sharedPrefix + encodeURIComponent(id));
        });
        return req as unknown as IDBRequest<undefined>;
      },
      clear: () => {
        const req = request();
        operations.push(() => shared.clearRecords(this.sharedPrefix));
        return req as unknown as IDBRequest<undefined>;
      },
    };
    try {
      fn(area as unknown as IDBObjectStore);
    } catch {
      return Promise.resolve(undefined);
    }
    // Keep the order of operations, like one IndexedDB transaction does.
    for (const operation of operations) {
      try {
        await operation();
      } catch {
        return undefined;
      }
    }
    return lastRequest?.result as T | undefined;
  }

  async store<T>(mode: IDBTransactionMode, fn: (s: IDBObjectStore) => IDBRequest<T> | void): Promise<T | undefined> {
    if (this.off()) return;
    if (this.shared) return this.sharedStore(mode, fn);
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
