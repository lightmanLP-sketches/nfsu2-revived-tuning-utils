// The recorder owns the shared storage; the separately installed live overlay
// reaches the same store through the synchronous page bridge instead of keeping a
// second copy of its settings. When the recorder is absent this backend is not
// selected and the overlay falls back to its host storage.
import { pageBridge } from '../bridge/PageBridge';
import type { Changes, SettingsBackend, Values } from './backends';

export const SHARED_STORAGE_SERVICE = 'shared-storage';
export const SHARED_STORAGE_CHANGED_EVENT = 'SLPTuningUtils_NFSU2SharedStorageChanged';
const MAX_KEY_LENGTH = 128;
const MAX_VALUE_LENGTH = 20 * 1024 * 1024;

function textValues(input: unknown): Values {
  if (!input || typeof input !== 'object' || Array.isArray(input)) return {};
  const result: Values = {};
  for (const [key, value] of Object.entries(input as Record<string, unknown>)) {
    if (typeof value === 'string') result[key] = value;
  }
  return result;
}

export class RecorderStorageBackend implements SettingsBackend {
  async load(keys: readonly string[]): Promise<Values> {
    return textValues(pageBridge.request(SHARED_STORAGE_SERVICE, 'load', { keys }));
  }

  async loadAll(prefix: string): Promise<Values> {
    return textValues(pageBridge.request(SHARED_STORAGE_SERVICE, 'loadAll', { prefix }));
  }

  async write(key: string, value: string | null): Promise<void> {
    if (key.length > MAX_KEY_LENGTH) throw new Error('storage key too long');
    if (value !== null && value.length > MAX_VALUE_LENGTH) throw new Error('storage value too large');
    const accepted = pageBridge.request<boolean>(SHARED_STORAGE_SERVICE, 'write', { key, value });
    if (!accepted) throw new Error('shared storage rejected the write');
  }

  watch(keys: readonly string[], onChange: (changes: Changes) => void): void {
    if (typeof document === 'undefined' || typeof document.addEventListener !== 'function') return;
    const wanted = new Set(keys);
    document.addEventListener(SHARED_STORAGE_CHANGED_EVENT, (event) => {
      const detail = (event as CustomEvent).detail;
      if (typeof detail !== 'string' || detail.length > MAX_VALUE_LENGTH) return;
      let parsed: unknown;
      try { parsed = JSON.parse(detail); } catch { return; }
      if (!parsed || typeof parsed !== 'object') return;
      const { key, value } = parsed as { key?: unknown; value?: unknown };
      if (typeof key !== 'string' || !wanted.has(key)) return;
      if (value !== null && typeof value !== 'string') return;
      onChange({ [key]: value as string | null });
    });
  }
}

/** The recorder's shared store when it is on the page; null otherwise. */
export function recorderBackend(): SettingsBackend | null {
  try {
    const result = pageBridge.request(SHARED_STORAGE_SERVICE, 'load', { keys: [] });
    if (!result || typeof result !== 'object' || Array.isArray(result)) return null;
    return new RecorderStorageBackend();
  } catch {
    return null;
  }
}
