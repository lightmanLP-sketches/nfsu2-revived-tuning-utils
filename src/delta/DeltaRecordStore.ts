// Current delta-lap persistence: one JSON lap record per shared-storage key,
// through the same SettingsStorage backend every build uses (chrome.storage,
// GM_*, or the standalone IndexedDB backend).
import { settingsStorage } from '@nfsu2/common/storage/SettingsStorage';
import { lapOk } from '@nfsu2/common/records/LapRecordGuard';

export const DELTA_LAP_RECORD_PREFIX = 'record:delta:lap:';

const recordKey = (id: string): string => DELTA_LAP_RECORD_PREFIX + encodeURIComponent(id);

export class DeltaLapRecordStore {
  async read(id: string, needPoints = true): Promise<LapRecord | null> {
    const raw = await settingsStorage.readRecord(recordKey(id));
    if (!raw) return null;
    try {
      const parsed: unknown = JSON.parse(raw);
      return lapOk(parsed, needPoints) ? parsed : null;
    } catch (_) {
      return null;
    }
  }

  async readAll(): Promise<LapRecord[]> {
    const stored = await settingsStorage.readRecords(DELTA_LAP_RECORD_PREFIX);
    const records: LapRecord[] = [];
    for (const raw of Object.values(stored)) {
      try {
        const parsed: unknown = JSON.parse(raw);
        if (lapOk(parsed)) records.push(parsed);
      } catch (_) {
        // A damaged record is skipped; the rest of the list still loads.
      }
    }
    return records;
  }

  write(record: LapRecord): Promise<void> {
    const copy = Object.assign({}, record);
    delete copy.warming;
    return settingsStorage.writeRecord(recordKey(record.id), JSON.stringify(copy));
  }

  removeMany(ids: string[]): Promise<void> {
    return Promise.all(ids.map((id) => settingsStorage.removeRecord(recordKey(id)))).then(() => undefined);
  }

  clear(): Promise<void> {
    return settingsStorage.clearRecords(DELTA_LAP_RECORD_PREFIX);
  }
}
