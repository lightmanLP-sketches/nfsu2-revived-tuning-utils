// Explicit record-storage boundary for saved recordings. SettingsStorage keeps
// raw strings; tools work with typed records and one named prefix in the shared store.
import type { SettingsStorage } from './SettingsStorage';

export interface IdentifiedRecord {
  id: string;
}

export interface RecordStore<T extends IdentifiedRecord> {
  list(): Promise<T[]>;
  save(record: T): Promise<void>;
  remove(id: string): Promise<void>;
  clear(): Promise<void>;
}

export const RUN_RECORD_PREFIX = 'record:run:';

/** Typed record view over the shared SettingsStorage string store. */
export class SettingsRecordStore<T extends IdentifiedRecord> implements RecordStore<T> {
  constructor(
    private readonly storage: SettingsStorage,
    private readonly prefix: string,
  ) {}

  async list(): Promise<T[]> {
    const stored = await this.storage.readRecords(this.prefix);
    const records: T[] = [];
    for (const text of Object.values(stored)) {
      try {
        const parsed: unknown = JSON.parse(text);
        if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) records.push(parsed as T);
      } catch {
        // A damaged record is skipped, like the old IndexedDB reader did.
      }
    }
    return records;
  }

  save(record: T): Promise<void> {
    return this.storage.writeRecord(this.prefix + encodeURIComponent(record.id), JSON.stringify(record));
  }

  remove(id: string): Promise<void> {
    return this.storage.removeRecord(this.prefix + encodeURIComponent(id));
  }

  clear(): Promise<void> {
    return this.storage.clearRecords(this.prefix);
  }
}
