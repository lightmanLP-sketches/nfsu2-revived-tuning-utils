// The recording library lives in the host's shared storage when there is one
// (the extension's chrome.storage, the userscript recorder's GM storage, or the
// standalone page's IndexedDB kv store); a standalone analyzer without a shared
// store falls back to its local IndexedDB object store. Extension and widget
// builds never carry that fallback.
import type { Run, StoredRun } from './model';
import { record } from './parse';
import type { SettingsStorage } from '@nfsu2/common/storage/SettingsStorage';
import { RecordStore, RUN_RECORD_PREFIX, SettingsRecordStore } from '@nfsu2/common/storage/RecordStore';
import { IndexedDbRunStore } from './storage/IndexedDbRunStore';

export class AnalyzerStorage implements RecordStore<StoredRun> {
  private readonly sharedStore: SettingsRecordStore<StoredRun> | null;
  private readonly fallback: IndexedDbRunStore | null;

  constructor(
    private readonly off: () => boolean,
    onError: (message: string) => void,
    shared: SettingsStorage | null = null,
  ) {
    this.sharedStore = shared ? new SettingsRecordStore<StoredRun>(shared, RUN_RECORD_PREFIX) : null;
    this.fallback = __TARGET__ === 'standalone' && !shared
      ? new IndexedDbRunStore(off, onError)
      : null;
  }

  async list(): Promise<StoredRun[]> {
    if (this.sharedStore) return this.sharedStore.list();
    return this.fallback ? this.fallback.list() : [];
  }

  async save(run: StoredRun): Promise<void> {
    if (this.sharedStore) return this.sharedStore.save(run);
    if (this.fallback) await this.fallback.save(run);
  }

  saveRun(run: Run): Promise<void> {
    // A live View take has no CSV text; keeping an empty record would lose it on reload.
    if (run.sourceTake && !run.text) return Promise.resolve();
    return this.save(record(run));
  }

  async remove(id: string): Promise<void> {
    if (this.sharedStore) return this.sharedStore.remove(id);
    if (this.fallback) await this.fallback.remove(id);
  }

  async clear(): Promise<void> {
    if (this.sharedStore) return this.sharedStore.clear();
    if (this.fallback) await this.fallback.clear();
  }
}
