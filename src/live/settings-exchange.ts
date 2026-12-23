// The overlay is a tool of its own with its own storage, but one settings file carries both:
// the recorder reads and writes the overlay's settings through the page bridge.
import { publishService, takeHeldLiveSettings } from '../common/page-api';
import { LIVE_KEYS } from '../common/storage/keys';
import { settingsStorage } from '../common/storage/SettingsStorage';

function readAll(): Record<string, string> {
  const values: Record<string, string> = {};
  for (const key of LIVE_KEYS) {
    const value = settingsStorage.getItem(key);
    if (value !== null) values[key] = value;
  }
  return values;
}

function writeSome(values: Record<string, unknown>): void {
  for (const key of LIVE_KEYS) {
    const value = values[key];
    if (typeof value === 'string') settingsStorage.setItem(key, value);
    else if (value === null) settingsStorage.removeItem(key);
  }
}

/** Before the overlay reads its settings: takes over those the recorder holds, and offers its own. */
export function installLiveSettings(): void {
  // held ones are from before the overlay had a storage; its own are newer
  const held = Object.entries(takeHeldLiveSettings()).filter(([key]) => settingsStorage.getItem(key) === null);
  writeSome(Object.fromEntries(held));
  publishService('live-settings', {
    read: readAll,
    write: (payload) => {
      writeSome(payload.values && typeof payload.values === 'object' ? payload.values as Record<string, unknown> : {});
      return true;
    },
  });
}
