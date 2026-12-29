// Shared async storage for hosts without extension storage: the standalone
// analyzer and userscript builds. Settings and records live in one IndexedDB
// database under the same "kv:" keys as every other host; settings changes
// made in another tab/window are announced through a BroadcastChannel.
import type { Changes, SettingsBackend, Values } from './backends';
import { RUN_RECORD_PREFIX } from './RecordStore';

export const INDEXED_DB_NAME = 'blackbox';
export const INDEXED_DB_VERSION = 2;
export const INDEXED_DB_CHANNEL = 'blackbox-storage';
/** what the standalone analyzer kept its recordings and settings in until 5.9 */
const FORMER_DB_NAME = 'blackbox-analyzer';
/** beside the "kv:" keys, so it is no value of anyone's */
const FORMER_TAKEN_KEY = 'former-database-taken';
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

/** A database that is there already; null instead of making an empty one. */
function openExisting(name: string): Promise<IDBDatabase | null> {
  return new Promise((resolve) => {
    let isNew = false;
    const request = indexedDB.open(name);
    request.onupgradeneeded = () => {
      isNew = true;
      request.transaction?.abort();
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => resolve(null);
    request.onblocked = () => { if (!isNew) resolve(null); };
  });
}

export class IndexedDbBackend implements SettingsBackend {
  private database: Promise<IDBDatabase> | null = null;
  private channel: BroadcastChannel | null = null;
  private readonly watched = new Set<string>();

  constructor(
    private readonly databaseName = INDEXED_DB_NAME,
    private readonly databaseVersion = INDEXED_DB_VERSION,
  ) {}

  private channelFor(): BroadcastChannel | null {
    if (typeof BroadcastChannel === 'undefined') return null;
    if (!this.channel) this.channel = new BroadcastChannel(INDEXED_DB_CHANNEL);
    return this.channel;
  }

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
        request = indexedDB.open(this.databaseName, this.databaseVersion);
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
    // not left to the browser: a page that is being closed does not get that far
    transaction.commit?.();
    await transactionDone(transaction);
    // Broadcast only keys another context is watching: delta records are huge,
    // and cloning them for an unread message would stall the main thread again.
    if (this.watched.has(key)) this.channelFor()?.postMessage({ key, value });
  }

  watch(keys: readonly string[], onChange: (changes: Changes) => void): void {
    for (const key of keys) this.watched.add(key);
    const channel = this.channelFor();
    if (!channel) return;
    const wanted = new Set(keys);
    channel.addEventListener('message', (event) => {
      const message = event.data as { key?: unknown; value?: unknown } | null;
      if (!message || typeof message.key !== 'string' || !wanted.has(message.key)) return;
      const value = message.value;
      let text: string | null;
      if (value === null) text = null;
      else if (typeof value === 'string') text = value;
      else return;
      onChange({ [message.key]: text });
    });
  }

  /**
   * Copies what the standalone analyzer kept in the database of its former name, once. What is here
   * already stays. The former database is left as it is, for going back to an older version.
   */
  async takeOverFormerDatabase(): Promise<void> {
    const db = await this.db();
    if (await requestResult(db.transaction('kv').objectStore('kv').get(FORMER_TAKEN_KEY))) return;
    const former = await openExisting(FORMER_DB_NAME);
    if (former) {
      try {
        for (const name of ['kv', 'runs']) {
          if (!former.objectStoreNames.contains(name)) continue;
          for (const key of await requestResult(former.transaction(name).objectStore(name).getAllKeys())) {
            // one at a time: a library can be larger than what fits in memory twice
            const value: unknown = await requestResult(former.transaction(name).objectStore(name).get(key));
            const write = db.transaction(name, 'readwrite');
            const store = write.objectStore(name);
            if ((await requestResult(store.count(key))) === 0) store.put(value, name === 'kv' ? key : undefined);
            await transactionDone(write);
          }
        }
      } finally {
        former.close();
      }
    }
    const done = db.transaction('kv', 'readwrite');
    done.objectStore('kv').put(true, FORMER_TAKEN_KEY);
    await transactionDone(done);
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
