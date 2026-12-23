// The live overlay's settings live in the recorder's shared storage, under the
// same keys every release used. The overlay reaches this store through the page
// bridge, so there is only one copy of every setting.
import { LIVE_KEYS } from '../../common/storage/keys';
import { settingsStorage } from '../../common/storage/SettingsStorage';

export function liveSettings(): Record<string, string> {
  const result: Record<string, string> = {};
  for (const key of LIVE_KEYS) {
    const value = settingsStorage.getItem(key);
    if (value !== null) result[key] = value;
  }
  return result;
}

export function setLiveSetting(key: string, value: string | null): void {
  if (value === null) settingsStorage.removeItem(key);
  else settingsStorage.setItem(key, value);
}

export const isLiveKey = (key: string): boolean => (LIVE_KEYS as readonly string[]).includes(key);
