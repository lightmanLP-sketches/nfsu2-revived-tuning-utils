// Old extension storage: one raw LapRecord object per direct chrome.storage.local
// "b:<id>" key. Reads them for the one-time move into the shared record store and
// removes an old key only after the new record has been written.
import { lapOk } from '@nfsu2/common/records/LapRecordGuard';
import type { DeltaStorageArea } from '../DeltaTypes';

export const DELTA_EXTENSION_LAPS_COMPAT = {
  id: 'delta-extension-laps',
  version: 1,
} as const;

export interface CompatExtensionLaps {
  records: LapRecord[];
  ids: string[];
}

export class DeltaExtensionLapsCompatV1 {
  private area(): DeltaStorageArea | null {
    if (__TARGET__ !== 'extension') return null;
    const global = globalThis as {
      chrome?: { storage?: { local?: DeltaStorageArea } };
      browser?: { storage?: { local?: DeltaStorageArea } };
    };
    return global.chrome?.storage?.local ?? global.browser?.storage?.local ?? null;
  }

  readAll(): Promise<CompatExtensionLaps> {
    const area = this.area();
    if (!area) return Promise.resolve({ records: [], ids: [] });
    return new Promise((resolve) => {
      try {
        area.get(null, (all: Record<string, unknown>) => {
          const records: LapRecord[] = [];
          const ids: string[] = [];
          for (const [key, value] of Object.entries(all || {})) {
            if (!key.startsWith('b:') || !lapOk(value)) continue;
            ids.push(key.slice(2));
            records.push(value);
          }
          resolve({ records, ids });
        });
      } catch (_) {
        resolve({ records: [], ids: [] });
      }
    });
  }

  remove(ids: string[]): void {
    const area = this.area();
    if (!area || !ids.length) return;
    try { area.remove(ids.map((id) => 'b:' + id)); } catch (_) { /* Next load retries. */ }
  }

  clearAll(): void {
    const area = this.area();
    if (!area) return;
    try {
      area.get(null, (all: Record<string, unknown>) => {
        const keys = Object.keys(all || {}).filter((key) => key.startsWith('b:'));
        if (keys.length) area.remove(keys);
      });
    } catch (_) { /* Fine. */ }
  }
}
