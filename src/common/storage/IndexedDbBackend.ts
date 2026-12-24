// Shared storage for a plain analyzer page that has neither extension storage nor
// a userscript manager. It uses the analyzer's own IndexedDB database, so the
// settings and the saved recordings live in the same database with the same
// "kv:" keys as every other host. The old recordings object store is migrated once.
import type { Changes, SettingsBackend, Values } from './backends';
import { RUN_RECORD_PREFIX } from './RecordStore';

const DATABASE = 'blackbox-analyzer';
const DATABASE_VERSION = 2;
const PREFIX = 'kv:';
const OPEN_TIMEOUT_MS = 4000;

function requestResult<T>(request: IDBRequest<T>): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error || new Error('IndexedDB request failed'));
  });
}

function transactionDone(transaction: IDBTransaction): Promise<void> {
  return new Promise<void>((resolve, reject) => {
    transaction.oncomplete = () => resolve();
    transaction.onerror = transaction.onabort = () => reject(transaction.error || new Error('IndexedDB transaction failed'));
  });
}

export class IndexedDbBackend implements SettingsBackend {
  private database: Promise<IDBDatabase> | null = null;

  private db(): Promise<IDBDatabase> {
    if (this.database) return this.database;
    this.database = new Promise<IDBDatabase>((resolve, reject) => {
      let finished = false;
      const fail = (error: unknown): void => {
        if (finished) return;
        finished = true;
        clearTimeout(timer);
        reject(error instanceof Error ? error : new Error(String(error)));
      };
      const timer = setTimeout(() => fail(new Error('IndexedDB open timed out')), OPEN_TIMEOUT_MS);
      let request: IDBOpenDBRequest;
      try {
        request = indexedDB.open(DATABASE, DATABASE_VERSION);
      } catch (error) {
        fail(error);
        return;
      }
      request.onupgradeneeded = () => {
        const db = request.result;
        if (!db.objectStoreNames.contains('kv')) db.createObjectStore('kv');
        if (!db.objectStoreNames.contains('runs')) db.createObjectStore('runs', { keyPath: 'id' });
      };
      request.onsuccess = () => {
        if (finished) return;
        finished = true;
        clearTimeout(timer);
        resolve(request.result);
      };
      request.onerror = () => fail(request.error || new Error('IndexedDB open failed'));
      request.onblocked = () => fail(new Error('IndexedDB open blocked'));
    });
    return this.database;
  }

  async load(keys: readonly string[]): Promise<Values> {
    const db = await this.db();
    const transaction = db.transaction('kv', 'readonly');
    const store = transaction.objectStore('kv');
    const values: Values = {};
    for (const key of keys) {
      const value = await requestResult(store.get(PREFIX + key));
      if (typeof value === 'string') values[key] = value;
    }
    return values;
  }

  async loadAll(prefix: string): Promise<Values> {
    const db = await this.db();
    const transaction = db.transaction('kv', 'readonly');
    const store = transaction.objectStore('kv');
    const values: Values = {};
    const range = IDBKeyRange.bound(PREFIX + prefix, PREFIX + prefix + '\uffff');
    await new Promise<void>((resolve, reject) => {
      const request = store.openCursor(range);
      request.onsuccess = () => {
        const cursor = request.result;
        if (!cursor) {
          resolve();
          return;
        }
        if (typeof cursor.key === 'string' && typeof cursor.value === 'string') {
          values[cursor.key.slice(PREFIX.length)] = cursor.value;
        }
        cursor.continue();
      };
      request.onerror = () => reject(request.error || new Error('IndexedDB cursor failed'));
    });
    return values;
  }

  async write(key: string, value: string | null): Promise<void> {
    const db = await this.db();
    const transaction = db.transaction('kv', 'readwrite');
    const store = transaction.objectStore('kv');
    if (value === null) store.delete(PREFIX + key);
    else store.put(value, PREFIX + key);
    await transactionDone(transaction);
  }

  watch(_keys: readonly string[], _onChange: (changes: Changes) => void): void {
    // A standalone page has no extension-wide change feed; another tab reloads it.
  }

  /** Moves takes from the old object store into the shared kv store, once. */
  async migrateCompatRuns(): Promise<void> {
    const db = await this.db();
    const read = db.transaction(['kv', 'runs'], 'readonly');
    const existing = await requestResult(read.objectStore('kv').count(IDBKeyRange.bound(RUN_RECORD_PREFIX, RUN_RECORD_PREFIX + '\uffff')));
    if (existing > 0) return;
    const runs = await requestResult(read.objectStore('runs').getAll());
    if (!runs.length) return;
    const write = db.transaction(['kv', 'runs'], 'readwrite');
    const kv = write.objectStore('kv');
    for (const run of runs) {
      if (!run || typeof (run as { id?: unknown }).id !== 'string') continue;
      kv.put(JSON.stringify(run), RUN_RECORD_PREFIX + encodeURIComponent((run as { id: string }).id));
    }
    write.objectStore('runs').clear();
    await transactionDone(write);
  }
}
