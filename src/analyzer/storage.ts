// The recording library lives in IndexedDB. Hosts that keep their own copy of a
// take (the extension iframe, the userscript's view, a shared report) turn this
// off with NFSU2_NO_STORE, so opening a take never rewrites the whole library.
import { record } from './parse';

export function createStorage({ off, onError }: { off: () => boolean; onError: (message: string) => void }) {
  let dbp: Promise<IDBDatabase> | null = null;

  const db = () =>
    dbp ||
    (dbp = new Promise((ok, no) => {
      const q = indexedDB.open('blackbox-analyzer', 1);
      q.onupgradeneeded = () => q.result.createObjectStore('runs', { keyPath: 'id' });
      q.onsuccess = () => ok(q.result);
      q.onerror = () => no(q.error);
    }));

  async function store(mode: IDBTransactionMode, fn: (s: IDBObjectStore) => IDBRequest | void) {
    if (off()) return;
    try {
      const d = await db();
      return await new Promise((ok, no) => {
        const tx = d.transaction('runs', mode),
          q = fn(tx.objectStore('runs'));
        tx.oncomplete = () => ok(q && q.result);
        tx.onerror = tx.onabort = () => no(tx.error);
      });
    } catch (e) {
      onError(
        'This browser would not save the recordings, so they will be gone after a reload. Use Save backup on the Export tab.',
      );
    }
  }

  const saveRun = (r) => store('readwrite', (s) => s.put(record(r)));

  return { db, store, saveRun };
}
