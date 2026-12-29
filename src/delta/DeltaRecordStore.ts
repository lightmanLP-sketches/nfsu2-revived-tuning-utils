// Current delta-lap persistence: one JSON lap record per shared-storage key,
// through the same SettingsStorage backend every build uses (chrome.storage or
// IndexedDB). Serialization is sliced cooperatively so a finish never blocks.
import { settingsStorage } from '@nfsu2/common/storage/SettingsStorage';
import { profiler } from '@nfsu2/common/diag/Profiler';
import { drivingGate } from '@nfsu2/common/async/DrivingGate';
import { CooperativeWork } from '@nfsu2/common/async/CooperativeWork';
import { jsonInSlices } from '@nfsu2/common/async/jsonInSlices';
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
    const work = new CooperativeWork();
    for (const raw of Object.values(stored)) {
      await work.checkpoint();
      try {
        const parsed: unknown = JSON.parse(raw);
        if (lapOk(parsed)) records.push(parsed);
      } catch (_) {
        // A damaged record is skipped; the rest of the list still loads.
      }
      await work.checkpoint();
    }
    return records;
  }

  async write(record: LapRecord, cancelled?: () => boolean): Promise<void> {
    const copy = Object.assign({}, record);
    delete copy.warming;
    // leaving the page: there is no other slice
    if (drivingGate.isLeaving) return settingsStorage.writeRecord(recordKey(record.id), JSON.stringify(copy));
    const serialize = (): Promise<string> => jsonInSlices(copy, new CooperativeWork());
    const text = await (__PROFILE__ ? profiler.timeAsync('delta.write.serialize.lap', serialize) : serialize());
    if (cancelled?.()) return;
    if (__PROFILE__) profiler.count('delta.write.bytes.lap', text.length);
    return settingsStorage.writeRecord(recordKey(record.id), text);
  }

  removeMany(ids: string[]): Promise<void> {
    return Promise.all(ids.map((id) => settingsStorage.removeRecord(recordKey(id)))).then(() => undefined);
  }

  clear(): Promise<void> {
    return settingsStorage.clearRecords(DELTA_LAP_RECORD_PREFIX);
  }
}
