// Compat for delta laps saved before extension storage: a JSON array of
// LapRecord objects under the shared settings key nfsu2-blackbox-best. This
// v1 format stays readable and writable by the extension-less/local fallback;
// the repository migrates records into the current b:<id> storage on load.
import { settingsStorage } from '../../common/storage/SettingsStorage';
import { lapOk } from '../../blackbox/recorder/LapRecordGuard';
import { BEST_KEY } from '../../common/storage/keys';

export const DELTA_BEST_RECORDS_COMPAT = {
  id: 'delta-best-records',
  version: 1,
} as const;

export class DeltaBestRecordsCompatV1 {
  readonly version = DELTA_BEST_RECORDS_COMPAT.version;

  read(): LapRecord[] {
    try {
      const stored: unknown = JSON.parse(settingsStorage.getItem(BEST_KEY)!);
      return Array.isArray(stored) ? stored.filter((record) => lapOk(record)) : [];
    } catch (_) {
      return [];
    }
  }

  write(records: LapRecord[]): void {
    try { settingsStorage.setItem(BEST_KEY, JSON.stringify(records)); } catch (_) { /* Session only. */ }
  }

  clear(): void {
    try { settingsStorage.removeItem(BEST_KEY); } catch (_) { /* Fine. */ }
  }
}
