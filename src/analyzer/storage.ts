// The recording library lives in IndexedDB. Hosts that keep their own copy of a
// take (the extension iframe, the userscript's view, a shared report) turn this
// off with NFSU2_NO_STORE, so opening a take never rewrites the whole library.
import { record } from './parse';

export function createStorage({ off, onError }: { off: () => boolean; onError: (message: string) => void }) {
  let dbp: Promise<IDBDatabase> | null = null;

  // A blocked or disabled database (private mode, a file:// page, a stuck onblocked)
  // used to leave the request pending forever, which hung the boot behind the busy
  // line. Fail within a few seconds instead, and report it once.
  let reported = false;
  const db = () =>
    dbp ||
    (dbp = new Promise((ok, no) => {
      const fail = (why) => {
        if (!reported) {
          reported = true;
          onError(
            'This browser would not save the recordings, so they will be gone after a reload. Use Save backup on the Export tab. (' +
              why +
              ')',
          );
        }
        no(new Error('storage unavailable: ' + why));
      };
      let q;
      try {
        q = indexedDB.open('blackbox-analyzer', 1);
      } catch (e) {
        return fail((e && e.message) || 'open failed');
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
      // db() already reported the reason once; a failure here is not fatal, the
      // library just lives in memory for this session
    }
  }

  const saveRun = (r) => store('readwrite', (s) => s.put(record(r)));

  return { store, saveRun };
}
